ALTER TABLE "UserInvite" ADD COLUMN "revokedAt" TIMESTAMP(3);

CREATE INDEX "UserInvite_revokedAt_idx" ON "UserInvite"("revokedAt");
