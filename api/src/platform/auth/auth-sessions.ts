import { Injectable, UnauthorizedException } from "@nestjs/common";
import { Database } from "../database/database.js";
import {
  FirebaseIdentity,
  IdentityRejected,
  credentialSchema,
  type Credential,
  type SessionUser,
} from "./firebase-identity.js";
import {
  cookieSettings,
  opaque,
  readCookie,
  SessionSecrets,
  sessionHash,
  sessionLifetime,
} from "./session-security.js";

type Headers = { cookie?: string };
const loggedOut = () =>
  new UnauthorizedException("Entre na sua conta para continuar.");
const tokenPattern = /^[A-Za-z0-9_-]{43}$/;

@Injectable()
export class AuthSessions {
  constructor(
    private readonly db: Database,
    private readonly identity: FirebaseIdentity,
    private readonly secrets: SessionSecrets,
  ) {}

  private cookieHash(headers: Headers) {
    const cookie = readCookie(headers, cookieSettings("session").name);
    return tokenPattern.test(cookie) ? sessionHash(cookie) : null;
  }
  async create(credential: Credential, headers: Headers) {
    const { uid, authTime } = await this.identity.proof(credential.idToken);
    const user = await this.identity.lookup(credential.idToken, uid, authTime);
    const cookie = opaque(),
      idHash = sessionHash(cookie),
      previous = this.cookieHash(headers);
    await this.db.$transaction(async (tx) => {
      await tx.authSession.deleteMany({
        where: {
          OR: [
            { expiresAt: { lte: new Date() } },
            ...(previous ? [{ idHash: previous }] : []),
          ],
        },
      });
      await tx.authSession.create({
        data: {
          idHash,
          uid,
          authTime,
          emailHash: this.secrets.emailHash(user.email ?? ""),
          credential: this.secrets.seal(credential, "session:" + idHash),
          expiresAt: new Date(Date.now() + sessionLifetime),
        },
      });
    });
    return { cookie, user };
  }
  async resolve(headers: Headers) {
    const idHash = this.cookieHash(headers);
    if (!idHash) return null;
    return this.resolveHash(idHash, true);
  }
  private async resolveHash(
    idHash: string,
    retry: boolean,
  ): Promise<{
    user: SessionUser;
    idToken: string;
  } | null> {
    const row = await this.db.authSession.findFirst({
      where: { idHash, expiresAt: { gt: new Date() } },
    });
    if (!row) return null;
    const purpose = "session:" + idHash;
    let encrypted = row.credential;
    let credential: Credential;
    try {
      credential = credentialSchema.parse(
        this.secrets.open(row.credential, purpose),
      );
    } catch {
      await this.db.authSession.deleteMany({
        where: { idHash, credential: encrypted },
      });
      return null;
    }
    try {
      if (credential.expiresAt <= Date.now() + 60000) {
        credential = await this.identity.refresh(credential.refreshToken);
        const proof = await this.identity.proof(credential.idToken);
        if (proof.uid !== row.uid || proof.authTime < row.authTime)
          throw new IdentityRejected();
        // Não recrie linhas apagadas em um logout concorrente.
        const next = this.secrets.seal(credential, purpose);
        const changed = await this.db.authSession.updateMany({
          where: { idHash, credential: encrypted },
          data: { credential: next },
        });
        if (!changed.count)
          return retry ? this.resolveHash(idHash, false) : null;
        encrypted = next;
      }
      const user = await this.identity.lookup(
        credential.idToken,
        row.uid,
        row.authTime,
      );
      return { user, idToken: credential.idToken };
    } catch (e) {
      if (!(e instanceof IdentityRejected)) throw e;
      const removed = await this.db.authSession.deleteMany({
        where: { idHash, credential: encrypted },
      });
      return !removed.count && retry ? this.resolveHash(idHash, false) : null;
    }
  }
  async required(headers: Headers) {
    const session = await this.resolve(headers);
    if (!session) throw loggedOut();
    return session;
  }
  private async revokeHash(idHash: string) {
    await this.db.authSession.deleteMany({ where: { idHash } });
  }
  async logout(headers: Headers) {
    const idHash = this.cookieHash(headers);
    if (idHash) await this.revokeHash(idHash);
  }
  async afterReset(email: string) {
    await this.db.authSession.deleteMany({
      where: { emailHash: this.secrets.emailHash(email) },
    });
  }
}
