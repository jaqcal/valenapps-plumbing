DROP INDEX IF EXISTS "QuickBooksConnection_realmId_environment_key";

CREATE UNIQUE INDEX "QuickBooksConnection_connected_realm_environment_key"
ON "QuickBooksConnection"("realmId", "environment")
WHERE "status" = 'CONNECTED';
