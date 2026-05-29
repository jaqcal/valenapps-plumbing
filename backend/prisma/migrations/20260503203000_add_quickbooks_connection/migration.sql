CREATE TYPE "QuickBooksConnectionStatus" AS ENUM ('CONNECTED', 'DISCONNECTED', 'ERROR');

CREATE TABLE "QuickBooksConnection" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "realmId" TEXT NOT NULL,
    "environment" TEXT NOT NULL DEFAULT 'sandbox',
    "status" "QuickBooksConnectionStatus" NOT NULL DEFAULT 'CONNECTED',
    "encryptedAccessToken" TEXT NOT NULL,
    "encryptedRefreshToken" TEXT NOT NULL,
    "accessTokenExpiresAt" TIMESTAMP(3) NOT NULL,
    "refreshTokenExpiresAt" TIMESTAMP(3),
    "connectedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "disconnectedAt" TIMESTAMP(3),
    "lastRefreshedAt" TIMESTAMP(3),
    "lastError" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "QuickBooksConnection_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "QuickBooksOAuthState" (
    "id" TEXT NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "usedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "QuickBooksOAuthState_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "QuickBooksConnection_companyId_key" ON "QuickBooksConnection"("companyId");
CREATE INDEX "QuickBooksConnection_realmId_idx" ON "QuickBooksConnection"("realmId");
CREATE INDEX "QuickBooksConnection_status_idx" ON "QuickBooksConnection"("status");
CREATE UNIQUE INDEX "QuickBooksOAuthState_tokenHash_key" ON "QuickBooksOAuthState"("tokenHash");
CREATE INDEX "QuickBooksOAuthState_companyId_idx" ON "QuickBooksOAuthState"("companyId");
CREATE INDEX "QuickBooksOAuthState_userId_idx" ON "QuickBooksOAuthState"("userId");
CREATE INDEX "QuickBooksOAuthState_expiresAt_idx" ON "QuickBooksOAuthState"("expiresAt");

ALTER TABLE "QuickBooksConnection" ADD CONSTRAINT "QuickBooksConnection_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "QuickBooksOAuthState" ADD CONSTRAINT "QuickBooksOAuthState_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "QuickBooksOAuthState" ADD CONSTRAINT "QuickBooksOAuthState_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
