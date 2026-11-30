import { Controller, Get } from "@nestjs/common";
import { Public } from "../auth/firebase.guard.js";

@Controller("health")
export class HealthController {
  @Public() @Get() health() {
    return { status: "ok" };
  }
}
