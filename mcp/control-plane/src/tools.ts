import { MAX_RESULT_CHARS, boundText, type Bound } from "./bound.js";
import { redact, scrub } from "./redact.js";

export const TOKEN_ENV = "DiagnosticsControlPlane__ApiToken";
const BASE = "/api/diagnostics/control-plane";

export type ToolContext = {
  baseUrl: string;
  /** Resolved server-side at call time; never an argument, never printed. */
  token: () => string | undefined;
  fetch: typeof fetch;
};
export type ToolResult = { text: string; isError: boolean };
export type ToolSpec = {
  name: string;
  description: string;
  required: string[];
  bound: Bound;
  run(args: Record<string, unknown>): Promise<ToolResult>;
};

const ok = (text: string): ToolResult => ({ text, isError: false });
const fail = (text: string): ToolResult => ({ text, isError: true });

const projectHint = (tool: string) =>
  `${tool}: required field 'projectId' is missing. Pass the project id string, e.g. {"projectId":"<project-id>"}. Use cp_agents_list or your project list to find it.`;

async function get(ctx: ToolContext, path: string, query: Record<string, string | undefined>): Promise<{ status: number; body: unknown; raw: string } | ToolResult> {
  const token = ctx.token();
  if (!token) return fail(`Control plane access is not configured: set the ${TOKEN_ENV} environment variable for the MCP process. The value is never shown.`);
  const url = new URL(ctx.baseUrl.replace(/\/$/, "") + path);
  for (const [k, v] of Object.entries(query)) if (v) url.searchParams.set(k, v);
  try {
    const res = await ctx.fetch(url.toString(), { method: "GET", headers: { Authorization: `Bearer ${token}`, Accept: "application/json" } });
    const raw = await res.text();
    if (!res.ok) return fail(`Upstream returned HTTP ${res.status} for ${path}. Check projectId, the token's scope, and that the service is up.`);
    let body: unknown = raw;
    try { body = JSON.parse(raw); } catch { /* non-JSON body is returned as scrubbed text */ }
    return { status: res.status, body, raw };
  } catch (e) {
    return fail(redact(`Request to ${path} failed: ${(e as Error).message}`, [token]).slice(0, 300));
  }
}

const isResult = (x: unknown): x is ToolResult => !!x && typeof x === "object" && "isError" in x;

function emit(ctx: ToolContext, value: unknown, bound: Bound): ToolResult {
  const clean = scrub(value, [ctx.token()]);
  const text = typeof clean === "string" ? clean : JSON.stringify(clean);
  return ok(boundText(text, bound.maxChars));
}

const trunc = (note: string): Bound => ({ kind: "truncate", maxChars: MAX_RESULT_CHARS, note });

function projectTool(
  ctx: ToolContext, name: string, description: string, path: string, bound: Bound,
  shape: (body: unknown, projectId: string) => unknown = (b) => b,
  optional: string[] = [],
): ToolSpec {
  return {
    name, description, required: ["projectId"], bound,
    async run(args) {
      const projectId = typeof args.projectId === "string" ? args.projectId.trim() : "";
      if (!projectId) return fail(projectHint(name));
      const query: Record<string, string | undefined> = { projectId };
      for (const o of optional) if (typeof args[o] === "string") query[o] = args[o] as string;
      const r = await get(ctx, `${BASE}/${path}`, query);
      if (isResult(r)) return r;
      return emit(ctx, shape(r.body, projectId), bound);
    },
  };
}

export function buildTools(ctx: ToolContext): ToolSpec[] {
  return [
    projectTool(ctx, "cp_agents_list", "List live agents (presence) for a project. Read-only.", "agents",
      trunc("agent rows, cut at 30,000 characters")),
    projectTool(ctx, "cp_live_metrics", "Fresh live metric samples for a project; optional machineId narrows. Read-only.", "live-metrics",
      trunc("samples, cut at 30,000 characters; use machineId to narrow"), undefined, ["machineId"]),
    projectTool(ctx, "cp_health_probe", "Server health ranking for a project's application. Read-only.", "health",
      trunc("health report, cut at 30,000 characters")),
    projectTool(ctx, "cp_bot_stats", "Compact /stats-style summary for a project: sample and machine counts. Read-only.", "live-metrics",
      { kind: "summary", maxChars: 2_000, note: "fixed-shape counts only" },
      (body, projectId) => {
        const rows = Array.isArray(body) ? body : [];
        const machines = new Set(rows.map((r) => (r as { machineId?: unknown })?.machineId).filter((m) => m != null));
        return { projectId, samples: rows.length, machines: machines.size };
      }),
    {
      name: "cp_ready_probe", description: "API readiness probe. No arguments. Read-only.", required: [],
      bound: { kind: "summary", maxChars: 2_000, note: "status text only" },
      async run() {
        const r = await get(ctx, "/health/ready", {});
        if (isResult(r)) return r;
        return emit(ctx, r.body, { kind: "summary", maxChars: 2_000, note: "" });
      },
    },
  ];
}
