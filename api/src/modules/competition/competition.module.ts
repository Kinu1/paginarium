import { Module } from "@nestjs/common";
import { randomInt } from "node:crypto";
import { DatabaseModule } from "../../platform/database/database.module.js";
import { CompetitionController } from "./competition.controller.js";
import { CompetitionService } from "./competition.service.js";
import { PrismaCompetitionStore } from "./persistence/prisma-competition.store.js";

@Module({
  imports: [DatabaseModule],
  controllers: [CompetitionController],
  providers: [
    PrismaCompetitionStore,
    {
      provide: CompetitionService,
      inject: [PrismaCompetitionStore],
      useFactory: (store: PrismaCompetitionStore) =>
        new CompetitionService(store, randomInt),
    },
  ],
})
export class CompetitionModule {}
