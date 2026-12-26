/** Hard ceiling on any tool result, in characters. */
export const MAX_RESULT_CHARS = 30_000;

export type Bound = { kind: "truncate" | "summary"; maxChars: number; note: string };

/** Fit text into `maxChars`, appending a marker when cut (the marker counts toward the limit). */
export function boundText(text: string, maxChars: number): string {
  const cap = Math.min(maxChars, MAX_RESULT_CHARS);
  if (text.length <= cap) return text;
  const marker = `\n...[truncated: result exceeded ${cap} characters; narrow with machineId or a smaller project]`;
  return text.slice(0, Math.max(0, cap - marker.length)) + marker;
}
