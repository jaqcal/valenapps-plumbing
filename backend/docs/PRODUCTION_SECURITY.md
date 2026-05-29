# Production Security Posture

This backend is designed for a cross-site deployment where the frontend and API are on separate HTTPS origins, such as Vercel plus Render.

## Required production environment

Set these values explicitly in Render:

```bash
NODE_ENV=production
FRONTEND_APP_URL=https://your-frontend-domain.example
CORS_ORIGINS=https://your-frontend-domain.example
REFRESH_COOKIE_SECURE=true
REFRESH_COOKIE_SAMESITE_NONE=true
JWT_SECRET=...
REDIS_URL=...
```

`FRONTEND_APP_URL` must be included in `CORS_ORIGINS`. In production, startup fails if either value is missing, local, non-HTTPS, or if refresh cookies are not secure cross-site cookies.

## Session model

- Access tokens are short-lived JWTs with a 15 minute TTL.
- Access tokens are held by the frontend in `sessionStorage`, not in persistent local storage.
- Refresh tokens are stored server-side as SHA-256 hashes and sent to the browser as `HttpOnly` cookies scoped to `/api/auth`.
- Refresh tokens rotate on refresh and are revoked on logout.
- `Secure` plus `SameSite=None` is required for production cross-site refresh cookies.

## CSRF posture

Most state-changing API routes require an `Authorization: Bearer ...` header. A cross-site form submit cannot add that header, so those routes are not cookie-authenticated.

The cookie-authenticated refresh and logout endpoints additionally require the custom `x-valen-auth-action` header. Browser form posts cannot send this header, and CORS only allows configured frontend origins to send credentialed requests.

## XSS posture

Because the frontend stores access tokens in `sessionStorage`, XSS prevention is important:

- Keep React output escaped by default; do not use `dangerouslySetInnerHTML` for user data.
- Keep dependency audits clean before production deploys.
- Serve the frontend with a restrictive Content Security Policy.
- Restrict Google Maps browser keys by HTTP referrer in Google Cloud.

## Operational checks before launch

- Confirm Render backend env vars match this document.
- Confirm `docs/PRODUCTION_PREFLIGHT.md` is complete before cutover.
- Confirm Vercel frontend `VITE_API_BASE_URL` points to the production API origin.
- Confirm `CORS_ORIGINS` contains only intended frontend origins.
- Confirm Redis is connected and rate-limit errors are absent from logs.
- Confirm logs redact auth headers, cookies, tokens, passwords, and provider secrets.
- Confirm `npm audit --omit=dev` reports no production vulnerabilities.
