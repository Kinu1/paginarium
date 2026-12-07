CREATE TABLE "AuthSession" (
    "idHash" CHAR(64) PRIMARY KEY,
    "uid" TEXT NOT NULL,
    "emailHash" CHAR(64) NOT NULL,
    "credential" TEXT NOT NULL,
    "authTime" INTEGER NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL
);
CREATE INDEX "AuthSession_emailHash_idx" ON "AuthSession" ("emailHash");
CREATE INDEX "AuthSession_expiresAt_idx" ON "AuthSession" ("expiresAt");
