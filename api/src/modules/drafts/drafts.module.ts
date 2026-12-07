import { Module } from "@nestjs/common";
import { DatabaseModule } from "../../platform/database/database.module.js";
import { DraftsController } from "./drafts.controller.js";
import { PrismaDraftsStore } from "./prisma-drafts.store.js";

@Module({ imports: [DatabaseModule], controllers: [DraftsController], providers: [PrismaDraftsStore] })
export class DraftsModule {}
