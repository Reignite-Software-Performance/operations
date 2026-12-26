---
name: control-plane-mcp-authoring
description: Author or change a tool in the read-only Control Plane MCP (mcp/control-plane). Use when adding a tool, changing a bound, or touching redaction or auth handling.
---

# Authoring a Control Plane MCP tool

1. **Red first.** Add a case to `mcp/control-plane/test/tools.test.ts` (see `docs/control-plane-mcp-cases.md`) and watch it fail.
2. **Read-only only.** GET requests; no tool may mutate. Mutations wait for approval gates.
3. **Declare the bound.** Every `ToolSpec` has a `bound` (`kind`, `maxChars` <= 30,000, `note`). Output passes through `boundText`.
4. **Required fields.** List them in `required`; when missing, return `isError` with the field name, the word "required", and an example call. Never let a generic schema error replace it.
5. **Secrets.** Auth is resolved in `ToolContext.token()` inside the server process. Never accept credentials as arguments, never log or echo them, never read or print the variable's value while developing. All output goes through `emit` (scrub + bound); errors through `redact`.
6. **Docs.** Describe what a tool returns, not how the underlying commands work.
7. **Verify.** `npm test` and `npm run build` in `mcp/control-plane`, then update README's tool table.
