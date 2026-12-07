import { Module } from "@nestjs/common";
import { APP_FILTER, APP_GUARD } from "@nestjs/core";
import { CatalogModule } from "./modules/catalog/catalog.module.js";
import { CommunityModule } from "./modules/community/community.module.js";
import { clearChallengeBook } from "./modules/community/persistence/book-link.js";
import { CompetitionModule } from "./modules/competition/competition.module.js";
import { clearCompetitionBook } from "./modules/competition/persistence/book-link.js";
import { BooksController } from "./modules/library/books.controller.js";
import { YearsController } from "./modules/library/years.controller.js";
import { LibraryService } from "./modules/library/library.service.js";
import { PrismaLibraryRepository } from "./modules/library/persistence/prisma-library.repository.js";
import { clearYearBook } from "./modules/library/persistence/year-book-link.js";
import { Database } from "./platform/database/database.js";
import { DatabaseModule } from "./platform/database/database.module.js";
import { FirebaseGuard } from "./platform/auth/firebase.guard.js";
import { AuthModule } from "./platform/auth/auth.module.js";
import { DraftsModule } from "./modules/drafts/drafts.module.js";
import { DomainErrorFilter } from "./platform/http/domain-error.filter.js";
import { HealthController } from "./platform/http/health.controller.js";

export function createLibraryService(db: Database) {
  return new LibraryService(
    new PrismaLibraryRepository(db, [
      clearYearBook,
      clearCompetitionBook,
      clearChallengeBook,
    ]),
  );
}

@Module({
  imports: [DatabaseModule, CatalogModule, CompetitionModule, CommunityModule, AuthModule, DraftsModule],
  controllers: [BooksController, YearsController, HealthController],
  providers: [
    {
      provide: LibraryService,
      inject: [Database],
      useFactory: createLibraryService,
    },
    { provide: APP_GUARD, useClass: FirebaseGuard },
    { provide: APP_FILTER, useClass: DomainErrorFilter },
  ],
})
export class AppModule {}
