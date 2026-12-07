export function configuration(env: NodeJS.ProcessEnv = process.env) {
  const projectId = env.FIREBASE_PROJECT_ID?.trim();
  if (!projectId || !env.DATABASE_URL)
    throw new Error("Configure FIREBASE_PROJECT_ID e DATABASE_URL.");
  const production = env.NODE_ENV === "production";
  const emulator = env.FIREBASE_AUTH_EMULATOR_HOST;
  const composeEmulator = emulator === "auth:9099" && env.NODE_ENV === "development";
  if (
    emulator &&
    (production || !projectId.startsWith("demo-") ||
      (!composeEmulator &&
        !/^(127\.0\.0\.1|localhost|\[::1\]):\d+$/.test(emulator)))
  ) {
    throw new Error(
      "O emulador de autenticação só pode ser usado localmente, fora de produção.",
    );
  }
  const appOrigin = env.APP_ORIGIN?.trim() || (production ? "" : "http://localhost:5173");
  const origin = URL.parse(appOrigin);
  if (
    !origin || origin.origin !== appOrigin ||
    (origin.protocol !== "https:" && (production || origin.protocol !== "http:"))
  ) {
    throw new Error("Configure APP_ORIGIN com a origem exata do Paginarium.");
  }
  const port = Number(env.PORT || 3000);
  if (!Number.isInteger(port) || port < 1 || port > 65535)
    throw new Error("PORT inválida.");
  return { projectId, appOrigin, production, port };
}
