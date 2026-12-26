/** Field names whose values are never returned, whatever they contain. */
const SECRET_KEY = /token|secret|password|passwd|authorization|apikey|api[-_]?key|credential|connectionstring|cookie|signature/i;
const BEARER = /Bearer\s+[A-Za-z0-9._~+/=-]+/gi;
const JWT = /\beyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]*/g;
export const REDACTED = "[redacted]";

/** Scrub a string: known secret values, bearer headers, JWT-shaped values. */
export function redact(text: string, secrets: readonly (string | undefined)[] = []): string {
  let out = text;
  for (const s of secrets) if (s && s.length >= 4) out = out.split(s).join(REDACTED);
  return out.replace(BEARER, REDACTED).replace(JWT, REDACTED);
}

/** Deep-scrub a parsed JSON value: secret-named keys are dropped to a marker, strings are scrubbed. */
export function scrub(value: unknown, secrets: readonly (string | undefined)[] = []): unknown {
  if (typeof value === "string") return redact(value, secrets);
  if (Array.isArray(value)) return value.map((v) => scrub(v, secrets));
  if (value && typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value)) out[k] = SECRET_KEY.test(k) ? REDACTED : scrub(v, secrets);
    return out;
  }
  return value;
}
