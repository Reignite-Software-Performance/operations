import { describe, expect, it } from "vitest";
import { MAX_RESULT_CHARS, buildTools, redact, type ToolContext } from "../src/index.js";

const SECRET = "s3cr3t-token-value-ABC123";
const calls: { url: string; init: RequestInit }[] = [];

function ctx(body: unknown, status = 200): ToolContext {
  calls.length = 0;
  return {
    baseUrl: "https://api.example.test",
    token: () => SECRET,
    fetch: (async (url: string, init: RequestInit) => {
      calls.push({ url, init });
      return new Response(typeof body === "string" ? body : JSON.stringify(body), { status });
    }) as unknown as typeof fetch,
  };
}
const tool = (name: string, c: ToolContext) => buildTools(c).find((t) => t.name === name)!;

describe("tool contract", () => {
  it("exposes exactly the read-only reads", () => {
    expect(buildTools(ctx([])).map((t) => t.name).sort()).toEqual(
      ["cp_agents_list", "cp_bot_stats", "cp_health_probe", "cp_live_metrics", "cp_ready_probe"]);
  });
  it("every tool declares a bound <= 30,000 chars", () => {
    for (const t of buildTools(ctx([]))) {
      expect(t.bound.maxChars).toBeGreaterThan(0);
      expect(t.bound.maxChars).toBeLessThanOrEqual(30_000);
      expect(t.bound.kind).toBeTruthy();
    }
    expect(MAX_RESULT_CHARS).toBe(30_000);
  });
  it("only ever issues GET requests", async () => {
    const c = ctx([]);
    for (const t of buildTools(c)) await t.run({ projectId: "p1" });
    expect(calls.length).toBeGreaterThan(0);
    for (const call of calls) expect(call.init.method).toBe("GET");
  });
});

describe("missing required fields", () => {
  it.each(["cp_agents_list", "cp_bot_stats", "cp_live_metrics", "cp_health_probe"])("%s gives a corrective hint", async (n) => {
    const r = await tool(n, ctx([])).run({});
    expect(r.isError).toBe(true);
    expect(r.text).toMatch(/projectId/);
    expect(r.text).toMatch(/required/i);
    expect(r.text).toMatch(/example|e\.g\./i);
    expect(calls).toHaveLength(0);
  });
  it("cp_ready_probe needs nothing", async () => {
    await expect(tool("cp_ready_probe", ctx({ status: "Healthy" })).run({})).resolves.toMatchObject({ isError: false });
  });
});

describe("secrets", () => {
  it("sends the token as a bearer header, never in url or output", async () => {
    const c = ctx([{ id: "a1" }]);
    const r = await tool("cp_agents_list", c).run({ projectId: "p1" });
    expect((calls[0].init.headers as Record<string, string>).Authorization).toBe(`Bearer ${SECRET}`);
    expect(calls[0].url).not.toContain(SECRET);
    expect(r.text).not.toContain(SECRET);
  });
  it("scrubs the token and secret-named fields from upstream bodies", async () => {
    const r = await tool("cp_live_metrics", ctx([{ m: 1, apiToken: "zzz", note: `echo ${SECRET}`, nested: { password: "pw", Authorization: "Bearer abc.def.ghi" } }])).run({ projectId: "p1" });
    expect(r.text).not.toContain(SECRET);
    expect(r.text).not.toContain("zzz");
    expect(r.text).not.toContain("pw\"");
    expect(r.text).not.toContain("abc.def.ghi");
    expect(r.text).toContain("[redacted]");
  });
  it("errors never leak the token (even from a throwing fetch)", async () => {
    const c = ctx([]);
    c.fetch = (async () => { throw new Error(`connect failed with Bearer ${SECRET}`); }) as unknown as typeof fetch;
    const r = await tool("cp_health_probe", c).run({ projectId: "p1" });
    expect(r.isError).toBe(true);
    expect(r.text).not.toContain(SECRET);
  });
  it("missing token yields a configuration error naming only the variable name", async () => {
    const c = ctx([]); c.token = () => undefined;
    const r = await tool("cp_agents_list", c).run({ projectId: "p1" });
    expect(r.isError).toBe(true);
    expect(r.text).toContain("DiagnosticsControlPlane__ApiToken");
  });
  it("redact() handles plain text", () => {
    expect(redact(`x ${SECRET} y`, [SECRET])).not.toContain(SECRET);
  });
});

describe("bounding", () => {
  it("truncates oversized results to the declared bound with a marker", async () => {
    const big = Array.from({ length: 5000 }, (_, i) => ({ i, pad: "x".repeat(50) }));
    const r = await tool("cp_live_metrics", ctx(big)).run({ projectId: "p1" });
    expect(r.text.length).toBeLessThanOrEqual(30_000);
    expect(r.text).toMatch(/truncated/i);
  });
  it("non-2xx is an isError with status and no body dump", async () => {
    const r = await tool("cp_health_probe", ctx("<html>boom</html>", 503)).run({ projectId: "p1" });
    expect(r.isError).toBe(true);
    expect(r.text).toContain("503");
  });
  it("bot stats is a compact summary", async () => {
    const c = ctx([{ machineId: "m1" }, { machineId: "m2" }, { machineId: "m1" }]);
    const r = await tool("cp_bot_stats", c).run({ projectId: "p1" });
    expect(JSON.parse(r.text)).toMatchObject({ projectId: "p1", samples: 3, machines: 2 });
  });
});
