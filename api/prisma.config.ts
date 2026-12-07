import "dotenv/config";
import { defineConfig } from "prisma/config";

const migrationUrl = process.env.MIGRATION_DATABASE_URL;
if (migrationUrl) {
  const url = URL.parse(migrationUrl);
  if (!url || !["postgres:", "postgresql:"].includes(url.protocol) || !url.hostname) {
    throw new Error("Configure MIGRATION_DATABASE_URL com uma conexão PostgreSQL válida.");
  }
  const local = process.env.NODE_ENV !== "production"
    && ["db", "localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
  if (url.hostname.split(".")[0].endsWith("-pooler")) {
    throw new Error("Use a conexão direta, sem pool, em MIGRATION_DATABASE_URL.");
  }
  if (!local && (
    url.searchParams.getAll("sslmode").join(",") !== "require"
    || url.searchParams.getAll("sslaccept").join(",") !== "strict"
  )) {
    throw new Error("A conexão remota de migração requer sslmode=require e sslaccept=strict.");
  }
}

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: { path: "prisma/migrations" },
  datasource: { url: migrationUrl },
});
