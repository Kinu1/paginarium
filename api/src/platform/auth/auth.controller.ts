import {
  BadRequestException,
  Body,
  Controller,
  Get,
  HttpCode,
  Post,
  Query,
  Req,
  Res,
  UnauthorizedException,
} from "@nestjs/common";
import type { Request, Response as Reply } from "express";
import { z } from "zod";
import { configuration } from "../config.js";
import { parse } from "../http/validation.js";
import { AuthSessions } from "./auth-sessions.js";
import { FirebaseIdentity, IdentityRejected } from "./firebase-identity.js";
import { Public } from "./firebase.guard.js";
import { GoogleFlow } from "./google-flow.js";
import {
  AuthLimits,
  cookieSettings,
  oauthLifetime,
  sessionLifetime,
} from "./session-security.js";

const email = z.string().trim().toLowerCase().max(320).pipe(z.email());
const password = z.string().max(4096);
const login = z.strictObject({ email, password: password.min(1) });
const signup = z.strictObject({ email, password: password.min(6) });
const oob = z.string().min(1).max(2048);
const invalidAction = () =>
  new BadRequestException(
    "O link é inválido ou expirou. Solicite um novo link.",
  );
function setSession(res: Reply, cookie: string) {
  const { name, options } = cookieSettings("session");
  res.cookie(name, cookie, { ...options, maxAge: sessionLifetime });
}

@Public()
@Controller("auth")
export class AuthController {
  constructor(
    private readonly sessions: AuthSessions,
    private readonly firebase: FirebaseIdentity,
    private readonly googleFlow: GoogleFlow,
    private readonly limits: AuthLimits,
  ) {}
  private limit(
    req: Request,
    action: string,
    maximum: number,
    email?: string,
    perEmail = 10,
  ) {
    this.limits.take(action + ":ip:" + (req.ip ?? "local"), maximum);
    if (email) this.limits.take(action + ":account:" + email, perEmail);
  }
  @Get("session")
  async session(@Req() req: Request) {
    return { user: (await this.sessions.resolve(req.headers))?.user ?? null };
  }
  @Post("register")
  @HttpCode(200)
  async register(@Req() req: Request, @Body() body: unknown) {
    const input = parse(signup, body);
    this.limit(req, "cadastro", 40, input.email, 5);
    try {
      const token = await this.firebase.create(input.email, input.password);
      // O cadastro e a existência de uma conta produzem a mesma resposta pública.
      // Uma pessoa com credenciais válidas pode reenviar o e-mail pela sessão pendente.
      await this.firebase.verifyMail(token).catch(() => undefined);
    } catch (e) {
      if (!(e instanceof IdentityRejected)) throw e;
    }
    return { user: null };
  }
  @Post("login")
  @HttpCode(200)
  async login(
    @Req() req: Request,
    @Res({ passthrough: true }) res: Reply,
    @Body() body: unknown,
  ) {
    const input = parse(login, body);
    this.limit(req, "login", 120, input.email, 15);
    try {
      const session = await this.sessions.create(
        await this.firebase.password(input.email, input.password),
        req.headers,
      );
      setSession(res, session.cookie);
      return { user: session.user };
    } catch (e) {
      if (!(e instanceof IdentityRejected)) throw e;
      throw new UnauthorizedException(
        "Não foi possível entrar com essas credenciais.",
      );
    }
  }
  @Post("logout")
  @HttpCode(204)
  async logout(@Req() req: Request, @Res({ passthrough: true }) res: Reply) {
    await this.sessions.logout(req.headers);
    const { name, options } = cookieSettings("session");
    res.clearCookie(name, options);
  }
  @Post("verification/resend")
  @HttpCode(204)
  async resend(@Req() req: Request) {
    this.limit(req, "reenviar", 40);
    const session = await this.sessions.required(req.headers);
    if (!session.user.emailVerified) {
      this.limits.take("reenviar:" + session.user.uid, 3, 5 * 60_000);
      try {
        await this.firebase.verifyMail(session.idToken);
      } catch (e) {
        if (e instanceof IdentityRejected) throw invalidAction();
        throw e;
      }
    }
  }
  @Post("verification/confirm")
  @HttpCode(204)
  async confirm(@Req() req: Request, @Body() body: unknown) {
    this.limit(req, "confirmacao", 60);
    const { code } = parse(z.strictObject({ code: oob }), body);
    try {
      await this.firebase.confirm(code);
    } catch (e) {
      if (e instanceof IdentityRejected) throw invalidAction();
      throw e;
    }
  }
  @Post("recovery")
  @HttpCode(204)
  async recover(@Req() req: Request, @Body() body: unknown) {
    const input = parse(z.strictObject({ email }), body);
    this.limit(req, "recuperar", 40, input.email, 5);
    try {
      await this.firebase.recovery(input.email);
    } catch (e) {
      if (!(e instanceof IdentityRejected)) throw e;
    }
  }
  @Post("recovery/confirm")
  @HttpCode(204)
  async reset(@Req() req: Request, @Body() body: unknown) {
    this.limit(req, "nova-senha", 60);
    const input = parse(
      z.strictObject({ code: oob, password: password.min(6) }),
      body,
    );
    try {
      const email = await this.firebase.reset(input.code, input.password);
      await this.sessions.afterReset(email);
    } catch (e) {
      if (e instanceof IdentityRejected) throw invalidAction();
      throw e;
    }
  }
  @Get("google")
  google(@Req() req: Request, @Res() res: Reply) {
    this.limit(req, "google", 60);
    try {
      const auth = this.googleFlow.start(),
        { name, options } = cookieSettings("oauth");
      res.cookie(name, auth.cookie, { ...options, maxAge: oauthLifetime });
      res.redirect(302, auth.url);
    } catch {
      res.redirect(303, configuration().appOrigin + "/app?auth=google-error");
    }
  }
  @Get("google/callback")
  async googleCallback(
    @Req() req: Request,
    @Res() res: Reply,
    @Query("state") state: unknown,
    @Query("code") code: unknown,
  ) {
    const { name, options } = cookieSettings("oauth");
    res.clearCookie(name, options);
    const origin = configuration().appOrigin;
    try {
      this.limit(req, "retorno-google", 120);
      const google = await this.googleFlow.exchange(req.headers, state, code);
      const session = await this.sessions.create(
        await this.firebase.google(google.idToken, google.callback),
        req.headers,
      );
      setSession(res, session.cookie);
      res.redirect(303, origin + "/app");
    } catch {
      res.redirect(303, origin + "/app?auth=google-error");
    }
  }
}
