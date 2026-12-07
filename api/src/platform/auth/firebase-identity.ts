import { Injectable, ServiceUnavailableException } from "@nestjs/common";
import { getApps, initializeApp } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { z } from "zod";

export class IdentityRejected extends Error {}
const unavailable = () =>
  new ServiceUnavailableException(
    "O serviço de contas está indisponível. Tente novamente.",
  );
export const credentialSchema = z.object({
  idToken: z.string().min(1),
  refreshToken: z.string().min(1),
  expiresAt: z.number(),
});
export type Credential = z.infer<typeof credentialSchema>;
type ProviderResponse = Record<string, unknown>;
const invalidSession = [
  "USER_DISABLED",
  "USER_NOT_FOUND",
  "TOKEN_EXPIRED",
  "INVALID_ID_TOKEN",
];
const invalidAction = [
  "USER_DISABLED",
  "USER_NOT_FOUND",
  "INVALID_OOB_CODE",
  "EXPIRED_OOB_CODE",
];
const invalidPassword = [
  "WEAK_PASSWORD",
  "PASSWORD_DOES_NOT_MEET_REQUIREMENTS",
];
const rejectedCodes = {
  signUp: ["EMAIL_EXISTS", "INVALID_EMAIL", ...invalidPassword],
  signInWithPassword: [
    "EMAIL_NOT_FOUND",
    "INVALID_EMAIL",
    "INVALID_PASSWORD",
    "INVALID_LOGIN_CREDENTIALS",
    "USER_DISABLED",
  ],
  signInWithIdp: [
    "INVALID_IDP_RESPONSE",
    "INVALID_PENDING_TOKEN",
    "EMAIL_EXISTS",
    "FEDERATED_USER_ID_ALREADY_LINKED",
    "USER_DISABLED",
  ],
  lookup: invalidSession,
  refresh: [...invalidSession, "INVALID_REFRESH_TOKEN", "INVALID_GRANT"],
  sendOobCode: [
    ...invalidSession,
    "INVALID_EMAIL",
    "EMAIL_NOT_FOUND",
    "RESET_PASSWORD_EXCEED_LIMIT",
  ],
  update: invalidAction,
  resetPassword: [...invalidAction, ...invalidPassword],
} satisfies Record<string, string[]>;
type Operation = keyof typeof rejectedCodes;
const identity = z.object({
  localId: z.string().min(1),
  email: z.string().optional(),
  displayName: z.string().optional(),
  emailVerified: z.boolean().optional(),
  disabled: z.boolean().optional(),
  validSince: z.string().regex(/^\d+$/).optional(),
  providerUserInfo: z.array(z.object({ providerId: z.string() })).optional(),
});
const profile = (u: z.infer<typeof identity>) => ({
  uid: u.localId,
  email: u.email ?? null,
  displayName: u.displayName ?? null,
  emailVerified: u.emailVerified === true && Boolean(u.email),
  methods: (u.providerUserInfo ?? []).map((p) => p.providerId),
});
export type SessionUser = ReturnType<typeof profile>;

@Injectable()
export class FirebaseIdentity {
  private readonly key = process.env.FIREBASE_WEB_API_KEY;
  constructor() {
    if (!this.key)
      throw new Error("Configure FIREBASE_WEB_API_KEY no servidor.");
  }
  private async post(
    operation: Operation,
    body: unknown,
  ): Promise<ProviderResponse> {
    const refresh = operation === "refresh";
    const host = refresh
      ? "securetoken.googleapis.com"
      : "identitytoolkit.googleapis.com";
    const path = refresh ? "/v1/token" : "/v1/accounts:" + operation;
    const emulator = process.env.FIREBASE_AUTH_EMULATOR_HOST;
    const base = emulator
      ? "http://" + emulator + "/" + host
      : "https://" + host;
    let res: Response;
    try {
      res = await fetch(base + path + "?key=" + encodeURIComponent(this.key!), {
        method: "POST",
        redirect: "error",
        signal: AbortSignal.timeout(10000),
        headers: {
          "Content-Type":
            body instanceof URLSearchParams
              ? "application/x-www-form-urlencoded"
              : "application/json",
          "X-Firebase-Locale": "pt-BR",
        },
        body: body instanceof URLSearchParams ? body : JSON.stringify(body),
      });
    } catch {
      throw unavailable();
    }
    if (!res.ok && res.status !== 400 && res.status !== 401)
      throw unavailable();
    let result;
    try {
      result = await res.json();
    } catch {
      throw unavailable();
    }
    if (!res.ok) {
      const raw = result?.error?.message;
      const code = typeof raw === "string" ? raw.split(/[ :]/)[0] : "";
      if (rejectedCodes[operation].includes(code)) throw new IdentityRejected();
      throw unavailable();
    }
    if (!result || typeof result !== "object" || Array.isArray(result))
      throw unavailable();
    return result;
  }
  async create(email: string, password: string) {
    const result = await this.post("signUp", {
      email,
      password,
      returnSecureToken: true,
    });
    if (typeof result.idToken !== "string") throw unavailable();
    return result.idToken;
  }
  async password(email: string, password: string) {
    return this.credentials(
      await this.post("signInWithPassword", {
        email,
        password,
        returnSecureToken: true,
      }),
    );
  }
  async google(idToken: string, callback: string) {
    return this.credentials(
      await this.post("signInWithIdp", {
        requestUri: callback,
        postBody: new URLSearchParams({
          providerId: "google.com",
          id_token: idToken,
        }).toString(),
        returnSecureToken: true,
        returnIdpCredential: false,
      }),
    );
  }
  private credentials(data: ProviderResponse): Credential {
    if (
      data.needConfirmation === true ||
      typeof data.mfaPendingCredential === "string"
    )
      throw new IdentityRejected();
    const idToken = data.idToken ?? data.id_token;
    const refreshToken = data.refreshToken ?? data.refresh_token;
    const seconds = Number(data.expiresIn ?? data.expires_in);
    if (
      typeof idToken !== "string" ||
      typeof refreshToken !== "string" ||
      !Number.isFinite(seconds) ||
      seconds <= 0
    )
      throw unavailable();
    return {
      idToken,
      refreshToken,
      expiresAt: Date.now() + Math.min(seconds, 3600) * 1000,
    };
  }
  async refresh(token: string) {
    return this.credentials(
      await this.post(
        "refresh",
        new URLSearchParams({
          grant_type: "refresh_token",
          refresh_token: token,
        }),
      ),
    );
  }
  async proof(idToken: string) {
    const app =
      getApps().find((app) => app.name === "paginarium") ??
      initializeApp(
        { projectId: process.env.FIREBASE_PROJECT_ID },
        "paginarium",
      );
    try {
      const token = await getAuth(app).verifyIdToken(idToken);
      if (!Number.isInteger(token.auth_time) || !token.uid)
        throw new IdentityRejected();
      return { uid: token.uid, authTime: token.auth_time };
    } catch (err) {
      const code = (err as { code?: string })?.code;
      if (
        err instanceof IdentityRejected ||
        code === "auth/id-token-expired" ||
        code === "auth/id-token-revoked" ||
        code === "auth/user-disabled"
      )
        throw new IdentityRejected();
      // A SDK também usa auth/argument-error quando falha a leitura das chaves públicas.
      // O token veio da própria integração: rejeite a solicitação sem encerrar a sessão.
      throw unavailable();
    }
  }
  async lookup(
    idToken: string,
    uid: string,
    authTime: number,
  ): Promise<SessionUser> {
    const result = await this.post("lookup", { idToken });
    if (Array.isArray(result.users) && result.users.length === 0)
      throw new IdentityRejected();
    const parsed = identity.safeParse(
      Array.isArray(result.users) ? result.users[0] : null,
    );
    if (!parsed.success) throw unavailable();
    if (
      parsed.data.disabled ||
      parsed.data.localId !== uid ||
      Number(parsed.data.validSince ?? 0) > authTime
    )
      throw new IdentityRejected();
    return profile(parsed.data);
  }
  async verifyMail(idToken: string) {
    await this.post("sendOobCode", { requestType: "VERIFY_EMAIL", idToken });
  }
  async recovery(email: string) {
    await this.post("sendOobCode", { requestType: "PASSWORD_RESET", email });
  }
  async confirm(code: string) {
    await this.post("update", { oobCode: code });
  }
  async reset(code: string, password: string) {
    const result = await this.post("resetPassword", {
      oobCode: code,
      newPassword: password,
    });
    if (typeof result.email !== "string") throw unavailable();
    return result.email;
  }
}
