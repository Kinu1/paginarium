import "reflect-metadata";
import { access } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { NestFactory } from "@nestjs/core";
import type { NestExpressApplication } from "@nestjs/platform-express";
import type { Express } from "express";
import helmet from "helmet";
import { AppModule } from "./app.module.js";
import { configuration } from "./platform/config.js";

const safeMethods = new Set(["GET", "HEAD", "OPTIONS"]);

async function bootstrap() {
  const config = configuration();
  const app = await NestFactory.create<NestExpressApplication>(AppModule);
  const server: Express = app.getHttpAdapter().getInstance();
  app.use(helmet({
    crossOriginOpenerPolicy: { policy: "same-origin-allow-popups" },
    contentSecurityPolicy: {
      directives: {
        connectSrc: ["'self'"],
        imgSrc: ["'self'", "data:", "blob:", "https:"],
        upgradeInsecureRequests: config.production ? [] : null,
      },
    },
    strictTransportSecurity: config.production,
  }));
  server.use("/api", (request, response, next) => {
    response.set("Cache-Control", "no-store");
    if (!safeMethods.has(request.method) && request.get("origin") !== config.appOrigin) {
      response.status(403).json({ statusCode: 403, message: "Origem da requisição inválida." });
      return;
    }
    next();
  });
  app.useBodyParser("json", { limit: "2mb" });
  if (process.env.SERVE_WEB === "true") {
    const webRoot = fileURLToPath(new URL("../public/", import.meta.url));
    const landing = join(webRoot, "index.html");
    const diary = join(webRoot, "app", "index.html");
    await Promise.all([access(landing), access(diary)]);
    server.get(["/", "/sobre"], (_request, response) => {
      response.set("Cache-Control", "no-store").sendFile(landing);
    });
    server.get(["/app", "/conta/acao"], (_request, response) => {
      response.set("Cache-Control", "no-store").sendFile(diary);
    });
    app.useStaticAssets(webRoot, { index: false, redirect: false, dotfiles: "deny" });
  }
  app.enableShutdownHooks();
  app.setGlobalPrefix("api");
  await app.listen(config.port, "0.0.0.0");
}
await bootstrap();
