/**
 * Bearer token validation with timing-safe comparison.
 */

function timingSafeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let res = 0;
  for (let i = 0; i < a.length; i++) {
    res |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return res === 0;
}

export interface ExtractedToken {
  present: boolean;
  valid: boolean;
  token: string;
}

export function extractAndValidateToken(
  authHeader: string | undefined,
  alternativeHeader: string | undefined,
  expected: string
): ExtractedToken {
  const authValue = authHeader ?? "";
  const token = authValue.startsWith("Bearer ")
    ? authValue.slice(7)
    : alternativeHeader ?? "";

  if (!token) return { present: false, valid: false, token: "" };
  return { present: true, valid: timingSafeEqual(token, expected), token };
}
