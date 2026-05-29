# Valen Apps Plumbing Backend

A production-minded Express + PostgreSQL API for Valen Apps Plumbing.

## Security/Dependability Included

- No plaintext API keys stored in code; API keys are stored as SHA-256 hashes in env vars.
- Helmet security headers.
- CORS allowlist.
- Global rate limiting.
- JSON body size limit.
- Zod request validation.
- Centralized error handling.
- Health check endpoint.
- PostgreSQL via Prisma.
- GET customer caching with Redis if available, in-memory fallback for local dev.
- Cache invalidation after customer create/update.
- Structured logs with Pino.
- Log redaction for auth headers, cookies, tokens, passwords, and integration secrets.
- Sentry error monitoring for API routes, auth catches, and QuickBooks background processing.
- Graceful shutdown.

## Local Setup

1. Install dependencies:

```bash
npm install
```

2. Copy `.env.example` to `.env` and fill in the required local values:

```bash
DATABASE_URL=...
JWT_SECRET=...
ALLOWED_API_KEY_HASHES=...
SMTP_SETTINGS_ENCRYPTION_KEY=...
```

3. Generate a real API key and hash it:

```bash
npm run hash:key -- your-long-random-api-key-here
```

4. Create DB tables:

```bash
npx prisma migrate dev --name init
npm run seed
```

5. Start server:

```bash
npm run dev
```

## Environment Variables

The backend validates its environment at startup in `src/lib/config.js`. Start with `.env.example` for local development, use `.env.production.example` as the production template, and configure production values in Render or the backend hosting provider.

Required in every environment:

- `DATABASE_URL`: PostgreSQL connection string.
- `JWT_SECRET`: at least 32 random characters.
- `ALLOWED_API_KEY_HASHES`: one or more SHA-256 API key hashes. Most routes use JWT auth, but this value is still required by config.
- `CORS_ORIGINS`: comma-delimited allowed frontend origins.
- `FRONTEND_APP_URL`: canonical frontend URL used for OAuth redirects.
- `REFRESH_COOKIE_NAME`: unique refresh cookie name for this vertical.
- `REFRESH_COOKIE_SECURE` and `REFRESH_COOKIE_SAMESITE_NONE`: production should leave both set to `true`; local HTTP testing can set both to `false`.

Recommended per vertical:

- `INDUSTRY_KEY`: short vertical key, for example `plumbing`, `electrical`, or `pest`.
- `APP_NAME`: customer-facing app name.
- `ESTIMATE_DEFAULT_NAME`: default estimate name.
- `SERVICE_ITEM_NAME`: default QuickBooks/service item fallback.

Integration-specific:

- QuickBooks: `QUICKBOOKS_CLIENT_ID`, `QUICKBOOKS_CLIENT_SECRET`, `QUICKBOOKS_REDIRECT_URI`, `QUICKBOOKS_ENVIRONMENT`, `QUICKBOOKS_WEBHOOK_VERIFIER_TOKEN`.
- Stripe billing: `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `STRIPE_BASIC_PRICE_ID`, `STRIPE_PRO_PRICE_ID`, and optional checkout/portal return URLs.
- Dispatch routing: `GOOGLE_ROUTES_API_KEY`, or `GOOGLE_MAPS_API_KEY` as a fallback.
- Document storage: `SUPABASE_STORAGE_BUCKET`, `SUPABASE_STORAGE_REGION`, `SUPABASE_STORAGE_ENDPOINT`, `SUPABASE_STORAGE_ACCESS_KEY_ID`, `SUPABASE_STORAGE_SECRET_ACCESS_KEY`.
- Platform email/SMS notifications: `RESEND_API_KEY` and `RESEND_FROM`, or SMTP variables, plus optional Twilio variables.

For QuickBooks production mode, set `QUICKBOOKS_ENVIRONMENT=production`, `QUICKBOOKS_MOCK_MODE=false`, and use a public HTTPS `QUICKBOOKS_REDIRECT_URI`. Startup will fail if required production QuickBooks settings are missing.

## Production Migrations

For a brand-new database, run:

```bash
npm run prisma:deploy
```

For a database created before migrations were checked in, resolve the baseline migration once before deploying pending migrations.

## Notes Before Production

- Use hosted Postgres with automated backups.
- Use Redis in production for shared caching and multi-instance rate-limit storage.
- Store all secrets in the hosting provider's environment variable manager, not in GitHub.
- Keep tenant scoping, role gates, entitlement checks, auth behavior, storage scoping, and billing protections unchanged when creating a vertical.
