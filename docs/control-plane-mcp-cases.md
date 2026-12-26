# Control Plane MCP — cases

Each case is covered in `mcp/control-plane/test/tools.test.ts`.

| # | Case | Expected |
|---|---|---|
| 1 | Tool inventory | Exactly the five read-only tools |
| 2 | Bound declared | Every tool: `maxChars` > 0 and <= 30,000 |
| 3 | Read-only | Every upstream request is a GET |
| 4 | Missing `projectId` | `isError`; names the field, says required, gives an example; no upstream call |
| 5 | `cp_ready_probe` without args | Succeeds |
| 6 | Auth | Bearer header sent; token absent from URL and output |
| 7 | Secret-named fields and bearer/JWT strings in upstream body | Replaced with `[redacted]` |
| 8 | Fetch throws with the token in its message | Error text contains no token |
| 9 | Token not configured | Error names the variable only |
| 10 | Oversized upstream result | Truncated to <= 30,000 chars with a marker |
| 11 | Non-2xx upstream | `isError` with status, no body dump |
| 12 | `cp_bot_stats` | Fixed-shape counts (`samples`, `machines`) |
