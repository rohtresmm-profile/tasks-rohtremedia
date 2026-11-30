import "server-only";

// One-time invite codes for /signup. Only the SHA-256 hash is stored
// (public.login_allowlist.invite_code_hash); the code itself is shown once.
import { createHash, randomInt, timingSafeEqual } from "node:crypto";

// No 0/O, 1/I/L: easy to read out loud or type from a chat message.
const ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
export const INVITE_DAYS = 7;
export const MAX_ATTEMPTS = 5;

/** 12 characters from 31 symbols (about 59 bits), shown as XXXX-XXXX-XXXX. */
export function newInviteCode(): string {
  let raw = "";
  for (let i = 0; i < 12; i++) raw += ALPHABET[randomInt(ALPHABET.length)];
  return `${raw.slice(0, 4)}-${raw.slice(4, 8)}-${raw.slice(8)}`;
}

/** Upper-case, drop spaces and dashes, so "abcd efgh-jkmn" still matches. */
export function normalizeCode(code: string): string {
  return code.toUpperCase().replace(/[\s-]/g, "");
}

export function hashCode(code: string): string {
  return createHash("sha256").update(normalizeCode(code)).digest("hex");
}

export function sameHash(a: string, b: string): boolean {
  const x = Buffer.from(a, "hex");
  const y = Buffer.from(b, "hex");
  return x.length === y.length && x.length > 0 && timingSafeEqual(x, y);
}
