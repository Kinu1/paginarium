import { Controller, Get, Res } from "@nestjs/common";
import type { Response } from "express";
import { Public } from "../auth/firebase.guard.js";

@Controller("health")
export class HealthController {
  @Public()
  @Get()
  health(@Res({ passthrough: true }) response: Response) {
    const revision = process.env.RENDER_GIT_COMMIT;
    if (revision && /^[a-f0-9]{40}$/.test(revision)) {
      response.set("X-Paginarium-Revision", revision);
    }
    return { status: "ok" };
  }
}
