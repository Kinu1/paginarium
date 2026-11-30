import { Module } from "@nestjs/common";
import { randomInt } from "node:crypto";
import { DatabaseModule } from "../../platform/database/database.module.js";
import { CommunityController } from "./community.controller.js";
import { CommunityService } from "./community.service.js";
import { PrismaCommunityStore } from "./persistence/prisma-community.store.js";

@Module({
  imports: [DatabaseModule],
  controllers: [CommunityController],
  providers: [
    PrismaCommunityStore,
    {
      provide: CommunityService,
      inject: [PrismaCommunityStore],
      useFactory: (store: PrismaCommunityStore) =>
        new CommunityService(store, randomInt),
    },
  ],
})
export class CommunityModule {}
