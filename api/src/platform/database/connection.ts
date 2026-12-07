export function runtimeDatabaseUrl(env: NodeJS.ProcessEnv = process.env) {
  const connection = env.DATABASE_URL;
  const url = connection && URL.parse(connection);
  if (!connection || !url || !["postgres:", "postgresql:"].includes(url.protocol) || !url.hostname) {
    throw new Error("Configure DATABASE_URL com uma conexão PostgreSQL válida.");
  }

  const production = env.NODE_ENV === "production";
  if (production && (url.username !== "paginarium_runtime" || url.searchParams.has("user"))) {
    throw new Error("Configure DATABASE_URL com a role paginarium_runtime em produção.");
  }
  const local = !production && ["db", "localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
  const modes = url.searchParams.getAll("sslmode");
  if (!local && (modes.length !== 1 || modes[0] !== "verify-full" || env.NODE_TLS_REJECT_UNAUTHORIZED === "0")) {
    throw new Error("Configure DATABASE_URL com sslmode=verify-full para verificar o servidor PostgreSQL.");
  }
  return connection;
}
