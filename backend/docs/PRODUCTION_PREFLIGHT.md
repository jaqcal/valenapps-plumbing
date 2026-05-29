# Production Preflight Checklist

Use this before cutting over from demo/staging to production.

## Backend Render environment

- `NODE_ENV=production`.
- `DATABASE_URL` points to the production Postgres database.
- `REDIS_URL` points to the production Render Key Value internal URL.
- `FRONTEND_APP_URL` is the production frontend origin.
- `CORS_ORIGINS` contains only approved production frontend origins and includes `FRONTEND_APP_URL`.
- `REFRESH_COOKIE_SECURE=true`.
- `REFRESH_COOKIE_SAMESITE_NONE=true`.
- `JWT_SECRET` is unique, strong, and not shared with local/staging.
- `SMTP_SETTINGS_ENCRYPTION_KEY` is set and backed up securely.
- `SENTRY_DSN` points to the backend Sentry project.
- `SENTRY_ENVIRONMENT=production`.
- `SENTRY_TRACES_SAMPLE_RATE` is low, such as `0.01`.
- Stripe billing env vars are set: `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `STRIPE_BASIC_PRICE_ID`, and `STRIPE_PRO_PRICE_ID`.

## Frontend Vercel environment

- `VITE_API_BASE_URL` points to the production API origin, not a demo Render URL.
- `VITE_GOOGLE_MAPS_BROWSER_KEY` is restricted by HTTP referrer to the production frontend domain.
- `VITE_SENTRY_DSN` points to the frontend Sentry project.
- `VITE_SENTRY_ENVIRONMENT=production`.
- `VITE_SENTRY_TRACES_SAMPLE_RATE` is low, such as `0.01`.
- `vercel.json` CSP `connect-src` allows the production API origin and does not allow demo APIs.

## QuickBooks production cutover

- Intuit app has production access enabled.
- `QUICKBOOKS_ENVIRONMENT=production`.
- `QUICKBOOKS_MOCK_MODE=false`.
- `QUICKBOOKS_CLIENT_ID` and `QUICKBOOKS_CLIENT_SECRET` are the Intuit production credentials.
- `QUICKBOOKS_REDIRECT_URI=https://api-service.example.com/api/quickbooks/callback`, adjusted if the production API domain changes.
- Intuit app redirect URI exactly matches `QUICKBOOKS_REDIRECT_URI`.
- Intuit webhook endpoint is `https://api-service.example.com/api/quickbooks/webhook`, adjusted if the production API domain changes.
- `QUICKBOOKS_WEBHOOK_VERIFIER_TOKEN` is the Intuit production verifier token.
- Test with a production QuickBooks company after deploy, then confirm imported/synced customers, invoices, payments, and webhook events.

## Stripe billing cutover

- Stripe products and recurring Basic and Pro Plan prices exist in live mode.
- `STRIPE_BASIC_PRICE_ID` points to the live $49/month Basic price, not a test price.
- `STRIPE_PRO_PRICE_ID` points to the live Pro price, not a test price.
- Stripe webhook endpoint is `https://api-service.example.com/api/billing/webhook`, adjusted if the production API domain changes.
- Webhook events include `checkout.session.completed`, `customer.subscription.created`, `customer.subscription.updated`, and `customer.subscription.deleted`.
- Complete one Basic checkout during registration, confirm Super Admin shows the company as paid, and confirm company approval is allowed.
- Complete one Pro checkout, confirm Settings shows `Pro active`, and confirm premium features unlock.

## Deployment checks

- `npm test` passes in the backend repo.
- `npx prisma migrate status` reports no pending migrations against production.
- `npm run build` and `npm run lint` pass in the frontend repo.
- Backend logs show no Redis, CORS, QuickBooks, or rate-limit store initialization errors after deploy.
- Trigger one controlled backend and frontend test error after deploy, verify both show up in Sentry, then remove or disable the test path/button.
- `/health` returns `ok: true` and `db: ok`.
- `/health/ready` returns `ok: true`; review any `warnings` for intentionally disabled integrations.
- Render backend health check path is set to `/health`.
- External uptime monitors are configured for the API health endpoint, frontend URL, and QuickBooks webhook auth behavior. See `docs/UPTIME_MONITORING.md`.
- Backup and restore ownership, retention, restore steps, and verification are documented and tested. See `docs/BACKUP_RESTORE.md`.
- First super admin creation/reset procedure is documented, reset env vars are cleared, and 2FA is enabled. See `docs/SUPER_ADMIN_PROCEDURE.md`.
- Pro Plan setup and entitlement behavior are documented. See `docs/STRIPE_BILLING.md`.
