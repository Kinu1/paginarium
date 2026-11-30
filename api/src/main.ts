import "reflect-metadata";
import { NestFactory } from "@nestjs/core";
import type { NestExpressApplication } from "@nestjs/platform-express";
import helmet from "helmet";
import { AppModule } from "./app.module.js";
import { configuration } from "./platform/config.js";

async function bootstrap() {
  const config = configuration();
  const app = await NestFactory.create<NestExpressApplication>(AppModule);
  app.use(helmet());
  app.useBodyParser("json", { limit: "2mb" });
  app.enableCors({
    origin: config.origins,
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allowedHeaders: ["Authorization", "Content-Type"],
  });
  app.enableShutdownHooks();
  app.setGlobalPrefix("api");
  await app.listen(config.port, "0.0.0.0");
}
await bootstrap();
