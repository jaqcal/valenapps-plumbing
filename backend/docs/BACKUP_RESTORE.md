# Backup and Restore Runbook

This runbook covers production recovery for Valen Apps Plumbing customer data, uploaded documents, and deployable application code.

## What Must Be Recoverable

| Asset | Source of truth | Recovery mechanism |
| --- | --- | --- |
| Customer/company/app data | Render Postgres | Render point-in-time recovery, plus logical exports |
| Uploaded documents | Supabase/S3-compatible storage bucket | Storage provider backup/versioning or bucket replication/export |
| Backend code | GitHub backend repo | GitHub history and Render redeploy/rollback |
| Frontend code | GitHub frontend repo | GitHub history and Vercel redeploy/rollback |
| Runtime secrets | Render/Vercel/Supabase dashboards | Provider env var managers and password vault records |

## Backup Policy

### Render Postgres

- Production database must be on a paid Render Postgres plan. Free instances do not include recovery.
- Point-in-time recovery (PITR) is the primary recovery method.
- Recovery window:
  - Hobby workspace: past 3 days.
  - Pro or higher workspace: past 7 days.
- Create a logical export before high-risk operations such as migrations, bulk imports, destructive admin actions, or QuickBooks cutovers.
- Download monthly logical exports for longer-term retention if business requirements exceed Render's PITR window.

### Uploaded Documents

Postgres stores document metadata and storage keys, but the file bytes live in the configured S3-compatible storage bucket.

Before production launch:

- Confirm whether the storage provider has bucket versioning, retention, replication, or point-in-time object recovery enabled.
- Document the retention period for deleted/overwritten objects.
- Restrict bucket admin/delete permissions to production operators only.
- Run a restore test for at least one uploaded technician certification document and one backflow event attachment.

If the storage provider cannot provide versioning or retention, add a scheduled bucket export/replication job before relying on document uploads in production.

## Who Can Restore

Only production operators with all of the following access should run a restore:

- Render database admin access.
- Render backend service environment access.
- Vercel frontend deployment access if app URLs or frontend deploys must be changed.
- Storage provider admin access if documents must also be restored.
- Password vault access for production secrets.

At least two people should know this procedure before launch. Restores should be logged in the operations notes with the reason, restore time, operator, verification results, and any follow-up work.

## Restore Procedure: Preferred PITR

Use this when customer data was deleted or corrupted and the target restore point is inside the Render PITR window.

1. Identify the incident time.
   - Pick a restore timestamp just before the destructive event.
   - Remember Render does not allow restoring to a time within roughly the last ten minutes.

2. In Render, open the production Postgres database.

3. Go to **Recovery**.

4. In **Point-in-Time Recovery**, click **Restore Database**.

5. Name the recovery database clearly:

   ```text
   service-prod-restore-YYYYMMDD-HHMM
   ```

6. Select the restore date/time and start recovery.

7. Wait for the new database instance to become available.

8. Validate the recovery database before switching production traffic:

   ```bash
   npx prisma migrate status
   ```

   Then inspect representative data:

   ```sql
   select count(*) from "Company";
   select count(*) from "User";
   select count(*) from "Customer";
   select count(*) from "Job";
   select count(*) from "Invoice";
   select count(*) from "Technician";
   select count(*) from "RefrigerantEvent";
   ```

9. Verify important business records manually.
   - Log in with a production admin account.
   - Confirm customers, jobs, invoices, users, QuickBooks connection status, technicians, refrigerant records, and attachments are present.
   - Download at least one known uploaded document if document loss is part of the incident.

10. Switch the backend to the recovered database.
    - In Render, update the backend `DATABASE_URL` to the recovery database internal connection string.
    - Redeploy or restart the backend service.

11. Verify production after cutover:

    ```bash
    curl https://api-service.example.com/health
    curl https://api-service.example.com/health/ready
    ```

    Confirm:
    - `/health` returns `ok: true` and `db: ok`.
    - `/health/ready` has no critical failures.
    - Login works.
    - Customer/job/invoice screens load.
    - QuickBooks diagnostics load for a connected company.
    - Document download links work.

12. Keep the original database temporarily.
    - Do not delete the old primary until the restored production system has been verified.
    - Once stable, suspend or delete the old database according to the incident plan.

## Restore Procedure: Logical Export

Use this for long-term retained exports or when restoring into a separate test database. For recent production data loss, prefer PITR.

1. Download the `.dir.tar.gz` export from Render's database **Recovery** page.

2. Create a new target database. Do not restore into a database that contains important data in the same schema.

3. Install PostgreSQL client tools matching the target database major version.

4. Extract the export and restore it with `pg_restore` using the target database URL from Render.

5. Run the same validation checks from the PITR procedure before switching any production service to the restored database.

## Application Code Recovery

Code recovery is separate from customer data recovery.

- Backend: redeploy a known-good commit from GitHub through Render.
- Frontend: redeploy a known-good commit from GitHub through Vercel.
- If a bad deploy caused data corruption, restore data first in an isolated recovery database, then deploy fixed code before switching production to the recovered database.

## Restore Test Schedule

Run a non-production restore drill at least quarterly and before launch:

1. Restore the production database to a new temporary database.
2. Point a temporary backend environment at that database.
3. Run `npx prisma migrate status`.
4. Verify counts and sample records.
5. Log in to a temporary frontend or API client.
6. Confirm at least one uploaded document can be downloaded.
7. Delete or suspend temporary restore resources after the drill.

Record:

- Date/time of drill.
- Operator.
- Restore source and target.
- Restore duration.
- Verification results.
- Any missing access, unclear step, or failed check.

## Production Readiness Checklist

- Render Postgres plan is paid and PITR is available.
- Recovery window is documented.
- Logical export process has been tested.
- Storage bucket backup/versioning policy is documented.
- At least one storage-object restore has been tested.
- Two operators can run the restore.
- Quarterly restore drill is on the operations calendar.
