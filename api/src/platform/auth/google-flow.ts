import { Injectable, ServiceUnavailableException } from "@nestjs/common";
import { createHash, timingSafeEqual } from "node:crypto";
import { z } from "zod";
import { configuration } from "../config.js";
import {
  cookieSettings,
  oauthLifetime,
  opaque,
  readCookie,
  SessionSecrets,
} from "./session-security.js";
import { IdentityRejected } from "./firebase-identity.js";

const pendingSchema = z.object({
  state: z.string(),
  verifier: z.string(),
  nonce: z.string(),
  expires: z.number(),
});
const bytesEqual = (a: string, b: string) => {
  const left = Buffer.from(a),
    right = Buffer.from(b);
  return left.length === right.length && timingSafeEqual(left, right);
};

@Injectable()
export class GoogleFlow {
  constructor(private readonly secrets: SessionSecrets) {}
  private settings() {
    const client = process.env.GOOGLE_CLIENT_ID,
      secret = process.env.GOOGLE_CLIENT_SECRET;
    if (!client || !secret)
      throw new ServiceUnavailableException(
        "O acesso com Google está indisponível.",
      );
    return {
      client,
      secret,
      callback: configuration().appOrigin + "/api/auth/google/callback",
    };
  }
  start() {
    const { client, callback } = this.settings();
    const state = opaque(),
      verifier = opaque(),
      nonce = opaque();
    const url = new URL("https://accounts.google.com/o/oauth2/v2/auth");
    url.search = new URLSearchParams({
      client_id: client,
      redirect_uri: callback,
      response_type: "code",
      scope: "openid email profile",
      prompt: "select_account",
      state,
      nonce,
      code_challenge_method: "S256",
      code_challenge: createHash("sha256").update(verifier).digest("base64url"),
    }).toString();
    return {
      url: url.href,
      cookie: this.secrets.seal(
        { state, verifier, nonce, expires: Date.now() + oauthLifetime },
        "google-authorization",
      ),
    };
  }
  async exchange(headers: { cookie?: string }, state: unknown, code: unknown) {
    if (
      typeof state !== "string" ||
      state.length !== 43 ||
      typeof code !== "string" ||
      !code ||
      code.length > 4096
    )
      throw new IdentityRejected();
    const pending = pendingSchema.parse(
      this.secrets.open(
        readCookie(headers, cookieSettings("oauth").name),
        "google-authorization",
      ),
    );
    if (!bytesEqual(state, pending.state) || pending.expires <= Date.now())
      throw new IdentityRejected();
    const { client, secret, callback } = this.settings();
    const response = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      redirect: "error",
      signal: AbortSignal.timeout(10000),
      body: new URLSearchParams({
        client_id: client,
        client_secret: secret,
        code,
        code_verifier: pending.verifier,
        redirect_uri: callback,
        grant_type: "authorization_code",
      }),
    });
    if (!response.ok) throw new IdentityRejected();
    const { id_token } = await response.json();
    if (typeof id_token !== "string") throw new IdentityRejected();
    // Firebase valida a assinatura do token em signInWithIdp. Vincule-o também a esta solicitação e cliente.
    const parts = id_token.split(".");
    if (parts.length !== 3) throw new IdentityRejected();
    const claims = JSON.parse(
      Buffer.from(parts[1], "base64url").toString("utf8"),
    );
    if (
      claims.aud !== client ||
      claims.nonce !== pending.nonce ||
      !["accounts.google.com", "https://accounts.google.com"].includes(
        claims.iss,
      )
    )
      throw new IdentityRejected();
    return { idToken: id_token, callback };
  }
}
