/**
 * Splits an eSIM activation string ("LPA:1$<SM-DP+ address>$<activation code>")
 * into the two values Android's "enter details manually" screen asks for.
 * Display-only: the stored LPA string and QR code are unchanged. Returns null
 * when the string does not have that shape, so the UI falls back to the full
 * string alone.
 */
export function splitLpa(lpa: string): { smdp: string; code: string } | null {
  const parts = lpa.trim().split("$");
  if (parts.length < 3 || parts[0].toUpperCase() !== "LPA:1") return null;
  const smdp = parts[1].trim();
  const code = parts[2].trim();
  if (!smdp || !code || !/^[A-Za-z0-9.-]+(?::\d+)?$/.test(smdp)) return null;
  return { smdp, code };
}
