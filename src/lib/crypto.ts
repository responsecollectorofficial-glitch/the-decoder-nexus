/**
 * Client-side SHA-256 + random salt password hashing using the standard Web Crypto API.
 * Passwords are never stored or transmitted in plaintext.
 */

function toHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

export function generateSaltHex(byteLength = 16): string {
  const bytes = new Uint8Array(byteLength);
  crypto.getRandomValues(bytes);
  return toHex(bytes);
}

export async function hashPasswordWithSalt(
  password: string,
  saltHex: string
): Promise<string> {
  const encoder = new TextEncoder();
  const material = encoder.encode(`${saltHex}:${password}`);
  const digest = await crypto.subtle.digest("SHA-256", material);
  return toHex(new Uint8Array(digest));
}

export function timingSafeEqualHex(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}
