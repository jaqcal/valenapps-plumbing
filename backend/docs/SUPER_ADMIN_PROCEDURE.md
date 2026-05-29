# Super Admin Procedure

Use this runbook to create or reset the first production super admin safely.

## Safety Rules

- Do not leave `SUPER_ADMIN_RESET_PASSWORD=true` in production.
- Do not leave `SUPER_ADMIN_PASSWORD` set after the super admin account has been created or reset.
- Store the temporary password in the password vault only long enough for the operator to log in and change it.
- Enable two-factor authentication for every `SUPER_ADMIN` account immediately after first login.
- Do not run demo data seeding in production unless you intentionally set `SEED_DEMO_DATA=true`.

## First Production Super Admin

Use this when no production super admin exists yet.

1. Generate a strong temporary password in the password vault.

2. In Render, open the backend service environment variables.

3. Set:

   ```text
   SUPER_ADMIN_EMAIL=owner@example.com
   SUPER_ADMIN_PASSWORD=<temporary-password>
   SUPER_ADMIN_RESET_PASSWORD=false
   SUPER_ADMIN_FIRST_NAME=Valen
   SUPER_ADMIN_LAST_NAME=Admin
   SEED_DEMO_DATA=false
   ```

4. Open a Render backend shell.

5. Run:

   ```bash
   npm run seed
   ```

6. Log in as the super admin.

7. Change the password immediately if the UI supports it. If not, treat the generated password as the long-term password and keep it only in the password vault.

8. Enable two-factor authentication.

9. Return to Render environment variables and remove:

   ```text
   SUPER_ADMIN_PASSWORD
   SUPER_ADMIN_RESET_CONFIRM
   ```

10. Confirm:

    ```text
    SUPER_ADMIN_RESET_PASSWORD=false
    ```

11. Redeploy or restart the backend if needed so the cleared environment is active.

## Reset A Super Admin Password

Use this only when a production super admin is locked out.

1. Generate a new strong temporary password in the password vault.

2. In Render backend environment variables, set:

   ```text
   SUPER_ADMIN_EMAIL=owner@example.com
   SUPER_ADMIN_PASSWORD=<temporary-password>
   SUPER_ADMIN_RESET_PASSWORD=true
   SUPER_ADMIN_RESET_CONFIRM=RESET_PRODUCTION_SUPER_ADMIN_PASSWORD
   SEED_DEMO_DATA=false
   ```

3. Open a Render backend shell.

4. Run:

   ```bash
   npm run seed
   ```

5. Verify the affected super admin can log in.

6. Immediately remove:

   ```text
   SUPER_ADMIN_PASSWORD
   SUPER_ADMIN_RESET_CONFIRM
   ```

7. Set:

   ```text
   SUPER_ADMIN_RESET_PASSWORD=false
   ```

8. Redeploy or restart the backend if needed so the cleared environment is active.

9. Log the reset in operations notes:
   - date/time
   - operator
   - reason
   - account email
   - confirmation that reset variables were cleared
   - confirmation that 2FA is enabled

## What The Seed Script Does

When `SUPER_ADMIN_EMAIL` and `SUPER_ADMIN_PASSWORD` are present, `npm run seed`:

- creates or updates the internal company `valen-internal`
- creates the super admin if it does not exist
- ensures the user has `SUPER_ADMIN` role, `ACTIVE` status, and `approvedAt`
- updates the password only when `SUPER_ADMIN_RESET_PASSWORD=true`

In production, password reset also requires:

```text
SUPER_ADMIN_RESET_CONFIRM=RESET_PRODUCTION_SUPER_ADMIN_PASSWORD
```

Demo customer seed data is skipped in production unless:

```text
SEED_DEMO_DATA=true
```

## Verification Query

From a safe database console, verify the super admin exists:

```sql
select email, role, status, "twoFactorEnabledAt", "approvedAt"
from "User"
where role = 'SUPER_ADMIN'
order by email;
```

Expected:

- `role` is `SUPER_ADMIN`
- `status` is `ACTIVE`
- `approvedAt` is not null
- `twoFactorEnabledAt` is not null after 2FA setup
