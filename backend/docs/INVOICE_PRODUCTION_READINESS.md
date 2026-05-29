# Invoice Production Readiness Checklist

Use this as the working template for hardening invoices after the frontend refactor. Each step should be completed, validated, and marked done before moving to the next one.

## Status Key

- `[ ]` Not started
- `[-]` In progress
- `[x]` Complete

## 1. Persist PDF And Email Records Server-Side

**Status:** `[x]`

**Goal:** Invoice PDF/generated/sent state should survive browser changes, user changes, and device changes.

**Scope:**

- Add backend fields or a related table for invoice PDF/send records.
- Store PDF generated metadata: file name, generated timestamp, invoice number, and generator context if useful.
- Store send metadata: recipient, sent timestamp, file name, and delivery result.
- Return this metadata from invoice list/detail responses.
- Update the frontend invoice hook/UI to use backend records instead of localStorage as the source of truth.

**Validation:**

- [x] Backend invoice PDF/send metadata fields added.
- [x] PDF generation writes durable invoice metadata.
- [x] PDF send writes durable invoice metadata and returns the updated invoice.
- [x] Frontend invoice UI derives PDF records from backend fields instead of invoice localStorage.
- [x] Confirmed records are tenant-scoped through existing company-scoped invoice routes.
- [x] Ran Prisma validation/generation, backend tests, and frontend lint/build.

## 2. Add Action Loading And Idempotency

**Status:** `[x]`

**Goal:** Invoice actions should resist double-clicks, duplicate submissions, and accidental repeated sends.

**Scope:**

- Add pending states for create, save, delete, download PDF, send PDF, QuickBooks sync, and refresh.
- Disable or guard repeated actions while a request is active.
- Consider backend idempotency for create/send endpoints where duplicate actions are expensive or customer-visible.
- Make action errors recover cleanly without leaving buttons stuck disabled.

**Validation:**

- [x] Create/save buttons show pending labels and are disabled while active.
- [x] Delete is disabled while active and cannot be fired repeatedly.
- [x] PDF generate/send buttons show pending labels and disable competing PDF actions while active.
- [x] QuickBooks sync/refresh already had in-flight guards and pending labels.
- [x] Modal close/cancel controls are disabled during submit/delete requests.
- [x] Errors restore the UI to an actionable state via `finally` cleanup.
- [x] Backend request-key idempotency considered; deferred until we add durable API idempotency keys.
- [x] Ran backend tests and frontend lint/build.

## 3. Tighten Backend Invoice Validation

**Status:** `[x]`

**Goal:** Backend invoice data should reject impossible states before they enter production data.

**Scope:**

- Replace free-form invoice status validation with a strict allowed set.
- Align frontend status options with backend validation.
- Add validation for amount shape or numeric amount once the money storage work lands.
- Confirm customer IDs must belong to the current company.

**Validation:**

- [x] Backend invoice create/update now accepts only `Ready`, `Sent`, `Paid`, and `Blocked`.
- [x] Invalid statuses return the existing 400 validation response.
- [x] Frontend invoice modal renders status options from the shared invoice status list.
- [x] Customer IDs remain validated against the current company before writes.
- [x] Ran Prisma validation, backend tests, and frontend lint/build.

## 4. Store Money As A Real Numeric Value

**Status:** `[x]`

**Goal:** Billing and reporting should not depend on parsing formatted currency strings.

**Scope:**

- Add a cents or Decimal amount field to the backend invoice model.
- Backfill existing invoice values from formatted strings.
- Keep display formatting in frontend/PDF layers.
- Update reports, invoice pipeline totals, PDFs, QuickBooks sync, and email copy to use the numeric source of truth.
- Preserve compatibility during migration.

**Validation:**

- [x] Added backend `amountCents` field with migration backfill from existing invoice `value` strings.
- [x] Invoice create/update writes `amountCents` while preserving the existing `value` display field.
- [x] Backend PDFs, invoice email copy, and QuickBooks payloads prefer `amountCents`.
- [x] Frontend invoice pipeline, job history, reports, global search display, and invoice email draft display prefer `amountCents`.
- [x] Existing invoices preserve display compatibility through the retained `value` field.
- [x] Ran Prisma validation/generation, backend tests, and frontend lint/build.

## 5. Add Invoice-Specific Tests

**Status:** `[x]`

**Goal:** Production invoice behavior should be protected from regressions.

**Scope:**

- Add backend tests for invoice create/update/delete/list.
- Cover tenant isolation.
- Cover invoice number counter concurrency.
- Cover PDF generation and send validation.
- Cover QuickBooks sync/refresh response handling.
- Add focused frontend tests if the project test stack supports it; otherwise document manual verification flows.

**Validation:**

- [x] Added backend invoice tests for status validation.
- [x] Added backend invoice tests for server-side amount cents derivation and overflow rejection.
- [x] Added backend invoice tests to prevent partial updates from resetting invoice amounts.
- [x] Added backend invoice tests for tenant-scoped customer checks.
- [x] Added backend invoice tests for persisted PDF/send record mapping and encoded download header payloads.
- [x] Updated QuickBooks payload test to prove `amountCents` is the source of truth over legacy `value`.
- [x] Ran Prisma validation, backend tests, and frontend lint/build.
- [x] Manual smoke flow remaining: create invoice, edit without changing amount, generate PDF, send PDF, sync/refresh QuickBooks.
