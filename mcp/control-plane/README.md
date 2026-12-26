# Control Plane MCP (read-only)

A separate MCP server, independent of the Reignite MCP, for reading operational state.

## Tools

| Tool | Purpose | Required | Result bound |
|---|---|---|---|
| `cp_agents_list` | Live agent presence for a project | `projectId` | 30,000 chars, truncated with a marker |
| `cp_live_metrics` | Fresh live metric samples | `projectId` (optional `machineId`) | 30,000 chars |
| `cp_health_probe` | Server health ranking | `projectId` | 30,000 chars |
| `cp_bot_stats` | Compact stats summary (counts) | `projectId` | 2,000 chars |
| `cp_ready_probe` | API readiness | none | 2,000 chars |

Every tool is read-only (GET only). Every tool declares its bound in `_meta.bound`; the ceiling is 30,000 characters. A missing required field returns an error that names the field and shows an example call.

## Configuration

The server process reads two environment variables. Neither is ever a tool argument, and the token is never printed, logged or returned.

- `CONTROL_PLANE_BASE_URL` — base URL of the API.
- `DiagnosticsControlPlane__ApiToken` — supplied by the operator's secret store to the MCP process only.

Output is scrubbed: the token value, bearer headers, JWT-shaped values and any field whose name suggests a secret are replaced with `[redacted]`.

Per the shared MCP conventions, run one server entry per environment (for example `control-plane-dev`, `control-plane-prod`) and never send one environment's credential to the other.

## Develop

```
npm install
npm test
npm run build
```

Mutations are out of scope until approval gates exist. See `.claude/skills/control-plane-mcp-authoring/` and `docs/control-plane-mcp-cases.md`.
