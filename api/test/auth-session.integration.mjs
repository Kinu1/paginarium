import "reflect-metadata";
import test from "node:test";
import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";
import { ServiceUnavailableException } from "@nestjs/common";
import { Database } from "../dist/platform/database/database.js";
import { AuthSessions } from "../dist/platform/auth/auth-sessions.js";
import {
  SessionSecrets,
  cookieSettings,
  sessionHash,
} from "../dist/platform/auth/session-security.js";
import { IdentityRejected } from "../dist/platform/auth/firebase-identity.js";

test("a sessão opaca preserva o UID, revalida a confirmação e é revogável por aparelho ou conta", async () => {
  const url = new URL(process.env.DATABASE_URL);
  assert.ok(
    ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname) &&
      url.pathname.endsWith("_test"),
  );
  const db = new Database(),
    uid = randomUUID(),
    email = uid + "@example.test";
  const secrets = new SessionSecrets(randomBytes(32).toString("base64")),
    proof = { uid, authTime: 1 };
  const credential = {
    idToken: "id-de-teste",
    refreshToken: "renovacao-de-teste",
    expiresAt: Date.now() + 3600000,
  };
  let active = true,
    unavailable = false,
    verified = false,
    refreshCount = 0;
  const provider = {
    async proof() {
      return proof;
    },
    async lookup(_token, id, time) {
      assert.equal(id, uid);
      assert.equal(time, 1);
      if (unavailable) throw new ServiceUnavailableException();
      if (!active) throw new IdentityRejected();
      return {
        uid,
        email,
        emailVerified: verified,
        methods: ["password"],
        displayName: null,
      };
    },
    async refresh() {
      refreshCount++;
      return { ...credential, expiresAt: Date.now() + 3600000 };
    },
  };
  const sessions = new AuthSessions(db, provider, secrets);
  const header = (s) => ({
    cookie: cookieSettings("session").name + "=" + s.cookie,
  });
  try {
    const first = await sessions.create(
      { ...credential, expiresAt: Date.now() - 1000 },
      {},
    );
    assert.equal(first.user.emailVerified, false);
    const stored = await db.authSession.findUniqueOrThrow({
      where: { idHash: sessionHash(first.cookie) },
    });
    assert.notEqual(stored.idHash, first.cookie);
    assert.ok(!stored.credential.includes(credential.idToken));
    assert.ok(!stored.credential.includes(credential.refreshToken));
    verified = true;
    assert.equal(
      (await sessions.resolve(header(first))).user.emailVerified,
      true,
    );
    assert.equal(refreshCount, 1);
    const replacement = await sessions.create(credential, header(first)),
      second = await sessions.create(credential, {});
    assert.equal(await sessions.resolve(header(first)), null);
    await sessions.logout(header(replacement));
    assert.equal(await sessions.resolve(header(replacement)), null);
    assert.equal((await sessions.resolve(header(second))).user.uid, uid);
    await sessions.afterReset(email.toUpperCase());
    assert.equal(await sessions.resolve(header(second)), null);
    const expired = await sessions.create(credential, {});
    await db.authSession.update({
      where: { idHash: sessionHash(expired.cookie) },
      data: { expiresAt: new Date(Date.now() - 1000) },
    });
    assert.equal(await sessions.resolve(header(expired)), null);
    const revoked = await sessions.create(credential, {});
    unavailable = true;
    await assert.rejects(
      sessions.resolve(header(revoked)),
      (e) => e.getStatus() === 503,
    );
    assert.equal(
      await db.authSession.count({
        where: { idHash: sessionHash(revoked.cookie) },
      }),
      1,
    );
    unavailable = false;
    assert.equal((await sessions.resolve(header(revoked))).user.uid, uid);
    active = false;
    assert.equal(await sessions.resolve(header(revoked)), null);
    assert.equal(await db.authSession.count({ where: { uid } }), 0);
  } finally {
    await db.authSession.deleteMany({ where: { uid } });
    await db.$disconnect();
  }
});
