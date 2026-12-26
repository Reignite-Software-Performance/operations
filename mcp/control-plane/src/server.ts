import { McpServer } from "@modelcontextprotocol/server";
import { z } from "zod";
import { TOKEN_ENV, buildTools, type ToolContext } from "./tools.js";

export const VERSION = "0.1.0";

/** Auth is read from the process environment here, server-side, and handed only to the HTTP client. */
export function contextFromEnv(env: NodeJS.ProcessEnv = process.env): ToolContext {
  return {
    baseUrl: env.CONTROL_PLANE_BASE_URL ?? "",
    token: () => env[TOKEN_ENV],
    fetch: globalThis.fetch,
  };
}

export function createServer(ctx: ToolContext): McpServer {
  const server = new McpServer({ name: "reignite-control-plane", version: VERSION });
  for (const spec of buildTools(ctx)) {
    server.registerTool(
      spec.name,
      {
        description: spec.description,
        // Loose schema: missing fields reach run() so the corrective hint is ours, not a generic validation error.
        inputSchema: z.object({ projectId: z.string().optional(), machineId: z.string().optional() }),
        _meta: { bound: spec.bound },
      },
      async (args: Record<string, unknown>) => {
        const r = await spec.run(args);
        return { content: [{ type: "text" as const, text: r.text }], ...(r.isError ? { isError: true } : {}) };
      },
    );
  }
  return server;
}
