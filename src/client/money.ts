/** "12.50" -> 1250, "-3" -> -300. Null when the text is empty or not a usable number. */
export function toCents(text: string): number | null {
  if (text.trim() === "") return null;
  const n = Number(text);
  if (!Number.isFinite(n) || Math.abs(n) > 1e9) return null;
  return Math.round(n * 100);
}
