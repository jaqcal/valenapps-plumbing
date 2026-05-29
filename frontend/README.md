# Valen Apps Plumbing Frontend

React + Vite frontend for Valen Apps Plumbing.

## Environment

Use `.env.example` for local development. Configure production values directly in Vercel or the frontend hosting provider.

Required:

- `VITE_API_BASE_URL`: API origin. Local development should use `http://localhost:4000`; production should use the vertical API origin, such as `https://api-service.example.com`.

Recommended per vertical:

- `VITE_ACCESS_TOKEN_STORAGE_KEY`: unique token storage key, for example `plumbing_access_token`.
- `VITE_INDUSTRY_KEY`: short vertical key, `plumbing` for this app.
- `VITE_APP_NAME`: customer-facing app name.
- `VITE_APP_DESCRIPTION`: short app descriptor.
- `VITE_LOGIN_SUMMARY`: login screen summary copy.
- `VITE_CORE_PLAN_DESCRIPTION`: billing plan description.
- `VITE_ESTIMATE_DEFAULT_NAME`: default estimate name.

Optional modules:

- `VITE_SHOW_QUICKBOOKS_MODULE=false`
- `VITE_SHOW_BACKFLOW_MODULE=true`
- `VITE_SHOW_TECHNICIAN_CERTIFICATION=false`

## Production Preflight

- `VITE_API_BASE_URL` points to the production API for the vertical.
- Backend `CORS_ORIGINS` and `FRONTEND_APP_URL` include the production frontend origin.
- `vercel.json` CSP `connect-src` includes the production API origin and Sentry ingest hosts.
- Google Maps browser key is restricted to the production frontend domain.
- Sentry frontend DSN is set and the Sentry environment is `production`.
- `npm run build` and `npm run lint` pass before deployment.
