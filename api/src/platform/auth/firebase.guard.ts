import {
  CanActivate,
  createParamDecorator,
  ExecutionContext,
  Injectable,
  SetMetadata,
  ForbiddenException,
  UnauthorizedException,
} from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import { AuthSessions } from "./auth-sessions.js";

export const Public = () => SetMetadata("publicRoute", true);
export const Owner = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext) =>
    ctx.switchToHttp().getRequest().owner as string,
);

@Injectable()
export class FirebaseGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly sessions: AuthSessions,
  ) {}

  async canActivate(ctx: ExecutionContext) {
    if (
      this.reflector.getAllAndOverride<boolean>("publicRoute", [
        ctx.getHandler(),
        ctx.getClass(),
      ])
    )
      return true;
    const req = ctx.switchToHttp().getRequest();
    const { user } = await this.sessions.required(req.headers);
    const expectedAccount = req.headers["x-paginarium-account"];
    if (expectedAccount !== undefined && expectedAccount !== user.uid)
      throw new UnauthorizedException("A sessão mudou. Reabra sua estante.");
    if (!user.emailVerified)
      throw new ForbiddenException(
        "Confirme seu e-mail para acessar o diário.",
      );
    req.owner = user.uid;
    return true;
  }
}
