import { Module } from "@nestjs/common";
import { DatabaseModule } from "../database/database.module.js";
import { AuthController } from "./auth.controller.js";
import { AuthSessions } from "./auth-sessions.js";
import { FirebaseIdentity } from "./firebase-identity.js";
import { GoogleFlow } from "./google-flow.js";
import { AuthLimits, SessionSecrets } from "./session-security.js";

@Module({
  imports: [DatabaseModule],
  controllers: [AuthController],
  exports: [AuthSessions],
  providers: [
    AuthSessions,
    FirebaseIdentity,
    GoogleFlow,
    AuthLimits,
    {
      provide: SessionSecrets,
      useFactory: () => new SessionSecrets(process.env.AUTH_SESSION_KEY ?? ""),
    },
  ],
})
export class AuthModule {}
