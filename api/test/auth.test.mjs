import "reflect-metadata";
import assert from "node:assert/strict";
import { randomBytes, createHash } from "node:crypto";
import test from "node:test";
import { GoogleFlow } from "../dist/platform/auth/google-flow.js";
import {
  SessionSecrets,
  AuthLimits,
  readCookie,
  cookieSettings,
} from "../dist/platform/auth/session-security.js";
import { FirebaseGuard } from "../dist/platform/auth/firebase.guard.js";
import { AuthController } from "../dist/platform/auth/auth.controller.js";
import {
  FirebaseIdentity,
  IdentityRejected,
} from "../dist/platform/auth/firebase-identity.js";

test("os envelopes de login e OAuth ficam vinculados ao propósito e à chave", () => {
  const secret = new SessionSecrets(randomBytes(32).toString("base64"));
  const envelope = secret.seal({ proof: "credencial de teste" }, "session:x");
  assert.deepEqual(secret.open(envelope, "session:x"), {
    proof: "credencial de teste",
  });
  assert.throws(() => secret.open(envelope, "google-authorization"));
  assert.throws(() =>
    new SessionSecrets(randomBytes(32).toString("base64")).open(
      envelope,
      "session:x",
    ),
  );
  assert.throws(() => new SessionSecrets("curta"));
  assert.equal(readCookie({ cookie: "a=1; s=x; s=y" }, "s"), "");
  assert.equal(readCookie({ cookie: "a=1; s=x" }, "s"), "x");
  const limiter = new AuthLimits();
  limiter.take("conta-de-teste", 2);
  limiter.take("conta-de-teste", 2);
  assert.throws(
    () => limiter.take("conta-de-teste", 2),
    (e) => e.getStatus() === 429,
  );
});

test("produção limita os cookies de sessão e OAuth ao host HTTPS", (t) => {
  const current = process.env.NODE_ENV;
  t.after(() => {
    if (current === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = current;
  });
  process.env.NODE_ENV = "production";
  for (const kind of ["session", "oauth"]) {
    assert.deepEqual(cookieSettings(kind), {
      name: "__Host-paginarium-" + kind,
      options: { path: "/", httpOnly: true, secure: true, sameSite: "lax" },
    });
  }
});

test("OAuth vincula a resposta ao navegador e inclui o verificador PKCE na troca", async (t) => {
  const names = [
    "APP_ORIGIN",
    "FIREBASE_PROJECT_ID",
    "DATABASE_URL",
    "GOOGLE_CLIENT_ID",
    "GOOGLE_CLIENT_SECRET",
    "NODE_ENV",
  ];
  const before = Object.fromEntries(names.map((k) => [k, process.env[k]]));
  t.after(() => {
    for (const k of names) {
      if (before[k] === undefined) delete process.env[k];
      else process.env[k] = before[k];
    }
  });
  Object.assign(process.env, {
    APP_ORIGIN: "http://localhost:5173",
    DATABASE_URL: "postgres://local/test",
    FIREBASE_PROJECT_ID: "demo-paginarium",
    GOOGLE_CLIENT_ID: "aplicativo-de-teste",
    GOOGLE_CLIENT_SECRET: "segredo-ficticio",
    NODE_ENV: "test",
  });
  const secrets = new SessionSecrets(randomBytes(32).toString("base64")),
    flow = new GoogleFlow(secrets);
  const { url, cookie } = flow.start(),
    callback = new URL(url).searchParams,
    name = cookieSettings("oauth").name;
  const headers = { cookie: name + "=" + cookie };
  assert.equal(callback.get("code_challenge_method"), "S256");
  assert.equal(
    callback.get("redirect_uri"),
    "http://localhost:5173/api/auth/google/callback",
  );
  const invalid = flow.start();
  await assert.rejects(
    flow.exchange(
      { cookie: name + "=" + invalid.cookie },
      callback.get("state"),
      "codigo",
    ),
  );
  const claims = {
    iss: "https://accounts.google.com",
    aud: process.env.GOOGLE_CLIENT_ID,
    nonce: callback.get("nonce"),
  };
  const token =
    "header." +
    Buffer.from(JSON.stringify(claims)).toString("base64url") +
    ".assinatura-provider";
  const mock = t.mock.method(
    globalThis,
    "fetch",
    async (endpoint, { body }) => {
      assert.equal(endpoint, "https://oauth2.googleapis.com/token");
      assert.equal(
        createHash("sha256")
          .update(body.get("code_verifier"))
          .digest("base64url"),
        callback.get("code_challenge"),
      );
      assert.equal(body.get("redirect_uri"), callback.get("redirect_uri"));
      return Response.json({ id_token: token });
    },
  );
  assert.deepEqual(
    await flow.exchange(headers, callback.get("state"), "codigo"),
    { idToken: token, callback: callback.get("redirect_uri") },
  );
  assert.equal(mock.mock.callCount(), 1);
});

test("o retorno do Google abre a estante, inclusive quando o login falha", async (t) => {
  const env = {
    FIREBASE_PROJECT_ID: "demo-paginarium", DATABASE_URL: "postgres://local/test",
    APP_ORIGIN: "http://localhost:5173", NODE_ENV: "test",
  };
  for (const [name, value] of Object.entries(env)) {
    const previous = process.env[name];
    t.after(() => {
      if (previous === undefined) delete process.env[name];
      else process.env[name] = previous;
    });
    process.env[name] = value;
  }

  const req = { ip: "local", headers: {} };
  const res = { cookie() {}, clearCookie() {}, redirect: t.mock.fn() };
  const controller = new AuthController(
    { create: async () => ({ cookie: "sessao-de-teste" }) },
    { google: async () => ({}) },
    {
      start() { throw new Error("indisponível"); },
      async exchange(_headers, _state, code) {
        if (!code) throw new Error("cancelado");
        return { idToken: "token-de-teste", callback: "callback-de-teste" };
      },
    },
    new AuthLimits(),
  );

  controller.google(req, res);
  await controller.googleCallback(req, res, "estado", undefined);
  await controller.googleCallback(req, res, "estado", "codigo");
  assert.deepEqual(res.redirect.mock.calls.map((call) => call.arguments), [
    [303, env.APP_ORIGIN + "/app?auth=google-error"],
    [303, env.APP_ORIGIN + "/app?auth=google-error"],
    [303, env.APP_ORIGIN + "/app"],
  ]);
});

test("o guard só aceita o UID confirmado obtido na sessão do servidor", async () => {
  let verified = false;
  const guard = new FirebaseGuard(
    { getAllAndOverride: () => false },
    {
      required: async () => ({
        user: { uid: "dona", emailVerified: verified },
      }),
    },
  );
  const req = { headers: {}, owner: undefined },
    ctx = {
      getHandler() {},
      getClass() {},
      switchToHttp: () => ({ getRequest: () => req }),
    };
  await assert.rejects(guard.canActivate(ctx), (e) => e.getStatus() === 403);
  verified = true;
  assert.ok(await guard.canActivate(ctx));
  assert.equal(req.owner, "dona");
});

test("cadastro e recuperação retornam a mesma resposta para endereços novos e já registrados", async () => {
  let duplicate = false;
  const client = {
    async create() {
      if (duplicate) throw new IdentityRejected("EMAIL_EXISTS");
      return "id";
    },
    async verifyMail() {},
    async recovery() {
      if (!duplicate) throw new IdentityRejected("EMAIL_NOT_FOUND");
    },
  };
  const controller = new AuthController({}, client, {}, new AuthLimits());
  const req = { headers: {}, ip: "local" },
    data = { email: "leitora@example.test", password: "ficticia" };
  const created = await controller.register(req, data),
    recovery = await controller.recover(req, { email: data.email });
  duplicate = true;
  assert.deepEqual(await controller.register(req, data), created);
  assert.deepEqual(created, { user: null });
  assert.equal(await controller.recover(req, { email: data.email }), recovery);
});

test("o cliente Firebase distingue falhas do serviço e rejeições da operação solicitada", async (t) => {
  const previous = process.env.FIREBASE_WEB_API_KEY;
  process.env.FIREBASE_WEB_API_KEY = "somente-teste";
  const firebase = new FirebaseIdentity();
  if (previous === undefined) delete process.env.FIREBASE_WEB_API_KEY;
  else process.env.FIREBASE_WEB_API_KEY = previous;

  let body, status;
  const respond = (code, data) => {
    status = code;
    body = data;
  };
  t.mock.method(globalThis, "fetch", async () =>
    Response.json(body, { status }),
  );
  const lookup = () => firebase.lookup("token-ficticio", "uid", 1);
  const unavailable = (error) => error.getStatus?.() === 503;

  respond(403, {
    error: {
      status: "PERMISSION_DENIED",
      message: "Access denied",
      details: [{ reason: "API_KEY_SERVICE_BLOCKED" }],
    },
  });
  await assert.rejects(lookup, unavailable);
  respond(400, { error: { message: "EMAIL_EXISTS" } });
  await assert.rejects(lookup, unavailable);
  await assert.rejects(
    () => firebase.create("nova@example.test", "senha-teste"),
    IdentityRejected,
  );
  respond(400, { error: { message: "EMAIL_NOT_FOUND" } });
  await assert.rejects(
    () => firebase.recovery("ausente@example.test"),
    IdentityRejected,
  );
  respond(400, { error: { message: "INVALID_LOGIN_CREDENTIALS" } });
  await assert.rejects(
    () => firebase.password("conta@example.test", "senha-teste"),
    IdentityRejected,
  );
  respond(400, { error: { message: "USER_DISABLED" } });
  await assert.rejects(lookup, IdentityRejected);
  respond(400, { error: { message: "INVALID_REFRESH_TOKEN" } });
  await assert.rejects(() => firebase.refresh("renovacao"), IdentityRejected);
  respond(200, {});
  await assert.rejects(lookup, unavailable);
  await assert.rejects(() => firebase.refresh("renovacao"), unavailable);
  respond(200, { users: [] });
  await assert.rejects(lookup, IdentityRejected);
});
