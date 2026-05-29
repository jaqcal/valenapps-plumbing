# Valen Apps Plumbing

Plumbing service SaaS built from the Valen Apps framework.

This vertical keeps the production-tested multi-tenant SaaS core intact and customizes the product around plumbing companies, service technicians, dispatch, estimates, invoices, job closeout, QuickBooks, billing, and backflow compliance workflows.

## Repository Layout

- `frontend/`: React + Vite plumbing operations app.
- `backend/`: Express + Prisma + PostgreSQL plumbing API.

## Core Included

- Multi-tenant companies and `companyId` scoping.
- JWT access tokens and refresh-token cookies.
- Super Admin approval flows.
- Role gates and user management.
- Customers, jobs, dispatch, technicians, estimates, invoices, reports, and dashboards.
- Stripe billing and entitlement checks.
- Optional QuickBooks module.
- Backflow compliance module for assemblies, tests, repairs, documents, and reporting.
- S3-compatible storage flows.
- Security middleware, readiness checks, Sentry hooks, and production env validation.

## Vertical Defaults

The app defaults to the plumbing identity:

- `INDUSTRY_KEY=plumbing`
- `APP_NAME=Valen Apps Plumbing`
- `VITE_INDUSTRY_KEY=plumbing`
- `VITE_APP_NAME=Valen Apps Plumbing`
- Backflow compliance is visible by default; QuickBooks and certification can be toggled per deployment.

## Local Setup

1. Configure local `.env` files from `frontend/.env.example` and `backend/.env.example`.
2. Configure domains, CORS origins, cookie names, Sentry projects, Stripe products, storage buckets, and monitoring for production.
4. Run `npm install` and `npm run build` in `frontend/`.
5. Run `npm install`, `npm run prisma:generate`, and `npm test` in `backend/`.
6. Deploy and smoke test registration, Super Admin approval, login/session refresh, customers, jobs, estimates, invoices, PDFs, storage uploads, billing, QuickBooks, and backflow compliance.

Do not weaken tenant scoping, role gates, entitlement checks, auth behavior, storage scoping, or billing-managed protections while creating a vertical.
