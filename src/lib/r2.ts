import "server-only";

// Cloudflare R2 (S3-compatible) signed links, Phase 5. No SDK: R2 accepts
// AWS Signature Version 4 query-string signing, done here with Node crypto.
// Every request (browser upload, viewing, the server's own checks and
// deletes) uses a short-lived signed URL, so the bucket stays private.
//
// Server environment only (never NEXT_PUBLIC_*):
//   R2_ACCOUNT_ID         Cloudflare account id
//   R2_ACCESS_KEY_ID      R2 API token: Access Key ID (Object Read & Write, this bucket only)
//   R2_SECRET_ACCESS_KEY  R2 API token: Secret Access Key
//   R2_BUCKET             bucket name (private)
import { createHash, createHmac } from "node:crypto";

type Method = "GET" | "PUT" | "HEAD" | "DELETE";

function config() {
  const account = process.env.R2_ACCOUNT_ID ?? "";
  const keyId = process.env.R2_ACCESS_KEY_ID ?? "";
  const secret = process.env.R2_SECRET_ACCESS_KEY ?? "";
  const bucket = process.env.R2_BUCKET ?? "";
  if (!account || !keyId || !secret || !bucket) return null;
  return { host: `${account}.r2.cloudflarestorage.com`, keyId, secret, bucket };
}

/** True when the four R2 variables are set. */
export function r2Ready(): boolean {
  return config() !== null;
}

// RFC 3986 encoding, as SigV4 expects.
const enc = (s: string) => encodeURIComponent(s).replace(/[!'()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`);
const encPath = (key: string) => key.split("/").map(enc).join("/");
const hmac = (k: Buffer | string, v: string) => createHmac("sha256", k).update(v, "utf8").digest();
const sha256 = (v: string) => createHash("sha256").update(v, "utf8").digest("hex");
const stamp = (d: Date) => d.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");

/**
 * A signed URL for one object.
 * - `contentType`: for PUT, the exact Content-Type the browser must send (signed).
 * - `params`: extra signed query values, e.g. response-content-disposition.
 * - `at`: the signing time; rounding it keeps the URL identical for a while,
 *   so browsers can cache images between page refreshes.
 */
export function signR2(method: Method, key: string, opts: { expires?: number; contentType?: string; params?: Record<string, string>; at?: Date } = {}): string {
  const c = config();
  if (!c) throw new Error("File storage is not connected (R2 settings missing).");
  const when = opts.at ?? new Date();
  const amzDate = stamp(when);
  const day = amzDate.slice(0, 8);
  const scope = `${day}/auto/s3/aws4_request`;
  const path = `/${enc(c.bucket)}/${encPath(key)}`;
  const signedHeaders = opts.contentType ? "content-type;host" : "host";
  const query: Record<string, string> = {
    ...(opts.params ?? {}),
    "X-Amz-Algorithm": "AWS4-HMAC-SHA256",
    "X-Amz-Credential": `${c.keyId}/${scope}`,
    "X-Amz-Date": amzDate,
    "X-Amz-Expires": String(Math.min(Math.max(opts.expires ?? 600, 1), 604800)),
    "X-Amz-SignedHeaders": signedHeaders,
  };
  const qs = Object.keys(query).sort().map((k) => `${enc(k)}=${enc(query[k])}`).join("&");
  const headers = (opts.contentType ? `content-type:${opts.contentType.trim()}\n` : "") + `host:${c.host}\n`;
  const canonical = [method, path, qs, headers, signedHeaders, "UNSIGNED-PAYLOAD"].join("\n");
  const toSign = ["AWS4-HMAC-SHA256", amzDate, scope, sha256(canonical)].join("\n");
  const kDate = hmac(`AWS4${c.secret}`, day);
  const kSigning = hmac(hmac(hmac(kDate, "auto"), "s3"), "aws4_request");
  const signature = createHmac("sha256", kSigning).update(toSign, "utf8").digest("hex");
  return `https://${c.host}${path}?${qs}&X-Amz-Signature=${signature}`;
}

/** Size and type of a stored object, or null when it is not there. */
export async function headR2(key: string): Promise<{ bytes: number; type: string } | null> {
  const res = await fetch(signR2("HEAD", key, { expires: 60 }), { method: "HEAD", cache: "no-store" });
  if (!res.ok) return null;
  return { bytes: Number(res.headers.get("content-length") ?? 0), type: res.headers.get("content-type") ?? "" };
}

/** Deletes one object. A missing object counts as deleted. */
export async function deleteR2(key: string): Promise<boolean> {
  const res = await fetch(signR2("DELETE", key, { expires: 60 }), { method: "DELETE", cache: "no-store" });
  return res.ok || res.status === 404;
}

const HOUR = 3600 * 1000;
/** Viewing link, stable for the current hour so the browser can cache the file. */
export function viewR2(key: string, fileName: string, download = false): string {
  const at = new Date(Math.floor(Date.now() / HOUR) * HOUR);
  const safe = fileName.replace(/["\\\r\n]/g, "_").slice(0, 150) || "file";
  return signR2("GET", key, {
    at,
    expires: 2 * 3600, // valid until at least the end of the next hour
    params: {
      "response-cache-control": "private, max-age=3600",
      "response-content-disposition": `${download ? "attachment" : "inline"}; filename="${safe.replace(/[^\x20-\x7e]/g, "_")}"; filename*=UTF-8''${enc(safe)}`,
    },
  });
}
