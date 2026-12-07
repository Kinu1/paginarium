import { HttpException, Injectable } from "@nestjs/common";
import {
  createCipheriv,
  createDecipheriv,
  createHash,
  createHmac,
  randomBytes,
} from "node:crypto";

export const sessionLifetime = 7 * 24 * 60 * 60 * 1000;
export const oauthLifetime = 10 * 60 * 1000;
export const opaque = () => randomBytes(32).toString("base64url");
export const sessionHash = (value: string) =>
  createHash("sha256").update(value).digest("hex");

export class SessionSecrets {
  private readonly key: Buffer;
  private readonly indexKey: Buffer;
  constructor(secret: string) {
    const master = Buffer.from(secret, "base64");
    if (master.length !== 32 || master.toString("base64") !== secret)
      throw new Error("Configure AUTH_SESSION_KEY com 32 bytes em base64.");
    this.key = createHmac("sha256", master)
      .update("paginarium:auth:encryption:v1")
      .digest();
    this.indexKey = createHmac("sha256", master)
      .update("paginarium:auth:email-index:v1")
      .digest();
  }
  emailHash(email: string) {
    return createHmac("sha256", this.indexKey)
      .update("email:" + email.toLowerCase().trim())
      .digest("hex");
  }
  seal(value: unknown, purpose: string) {
    const iv = randomBytes(12);
    const cipher = createCipheriv("aes-256-gcm", this.key, iv);
    cipher.setAAD(Buffer.from(purpose));
    const bytes = Buffer.concat([
      cipher.update(JSON.stringify(value), "utf8"),
      cipher.final(),
    ]);
    return Buffer.concat([iv, cipher.getAuthTag(), bytes]).toString(
      "base64url",
    );
  }
  open(value: string, purpose: string): unknown {
    const bytes = Buffer.from(value, "base64url");
    const cipher = createDecipheriv(
      "aes-256-gcm",
      this.key,
      bytes.subarray(0, 12),
    );
    cipher.setAAD(Buffer.from(purpose));
    cipher.setAuthTag(bytes.subarray(12, 28));
    return JSON.parse(
      Buffer.concat([
        cipher.update(bytes.subarray(28)),
        cipher.final(),
      ]).toString("utf8"),
    );
  }
}

export function cookieSettings(kind: "session" | "oauth") {
  const secure = process.env.NODE_ENV === "production";
  return {
    name: (secure ? "__Host-" : "") + "paginarium-" + kind,
    options: { httpOnly: true, secure, sameSite: "lax" as const, path: "/" },
  };
}

export function readCookie(headers: { cookie?: string }, name: string) {
  const prefix = name + "=";
  const matches = (headers.cookie ?? "")
    .split(";")
    .map((v) => v.trim())
    .filter((v) => v.startsWith(prefix));
  return matches.length === 1 ? matches[0].slice(prefix.length) : "";
}

@Injectable()
export class AuthLimits {
  private readonly counts = new Map<string, { until: number; count: number }>();
  private nextCleanup = 0;
  take(key: string, limit: number, windowMs = 15 * 60_000) {
    const now = Date.now();
    if (now >= this.nextCleanup) {
      for (const [k, row] of this.counts)
        if (row.until <= now) this.counts.delete(k);
      this.nextCleanup = now + 60_000;
    }
    const id = sessionHash(key);
    let row = this.counts.get(id);
    if (!row || row.until <= now) {
      if (!row && this.counts.size >= 20000) throw this.blocked();
      row = { until: now + windowMs, count: 0 };
      this.counts.set(id, row);
    }
    if (row.count >= limit) throw this.blocked();
    row.count++;
  }
  private blocked() {
    return new HttpException(
      "Muitas tentativas. Aguarde antes de tentar novamente.",
      429,
    );
  }
}
