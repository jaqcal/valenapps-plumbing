# Stripe Billing

Stripe subscriptions are the billing source of truth.

- Basic Plan: required before a newly registered company can be approved. This is the $49/month base subscription.
- Pro Plan: unlocks every premium module for an approved company.

Company admins can start checkout or open the billing portal, but paid state and premium entitlements are activated only by Stripe subscription webhooks.

## Production Setup

1. In Stripe, create products named `Valen Service Basic` and `Valen Service Pro`.
2. Add one recurring monthly price for each plan.
3. Copy both live price ids, which start with `price_`.
4. In Render, set:
   - `STRIPE_SECRET_KEY`: the live Stripe secret key, starting with `sk_live_`.
   - `STRIPE_BASIC_PRICE_ID`: the Basic Plan price id.
   - `STRIPE_PRO_PRICE_ID`: the Pro Plan price id.
   - `STRIPE_SUCCESS_URL`: `https://service.example.com/settings?billing=success`.
   - `STRIPE_CANCEL_URL`: `https://service.example.com/settings?billing=canceled`.
   - `STRIPE_BILLING_PORTAL_RETURN_URL`: `https://service.example.com/settings`.
5. Deploy the backend.
6. In Stripe, create a webhook endpoint:
   - URL: `https://api-service.example.com/api/billing/webhook`
   - Events: `checkout.session.completed`, `customer.subscription.created`, `customer.subscription.updated`, `customer.subscription.deleted`
7. Copy the webhook signing secret, which starts with `whsec_`, and set `STRIPE_WEBHOOK_SECRET` in Render.
8. Deploy again after adding the webhook secret.
9. Run production migrations:

```bash
npm run prisma:deploy
```

10. Confirm `/health/ready` reports billing as configured.

## Company Approval

When a new company admin registers, the user stays `PENDING`. The backend creates a Basic Plan Checkout session when billing is configured. Stripe sends subscription webhooks after payment, and the backend marks the company billing state as:

- `stripePlan=basic`
- `stripeSubscriptionStatus=active`

The super-admin approval endpoint refuses approval until the company has an active Basic or Pro subscription.

## Pro Access

When an admin completes Pro checkout, Stripe creates a subscription with the company id in metadata. The webhook receives the subscription event and upserts every premium feature entitlement as:

- `status=ACTIVE`
- `source=stripe`
- `plan=pro`

If the Pro subscription becomes past due, canceled, or otherwise inactive, those premium entitlements are paused or canceled. The app then hides or blocks the corresponding feature routes through the existing feature checks.

## Testing

Use Stripe test mode in a staging environment first. Set the staging Render service to test keys plus test `STRIPE_BASIC_PRICE_ID` and `STRIPE_PRO_PRICE_ID`, then complete checkout with Stripe test card `4242 4242 4242 4242`.

For production, use one real low-risk Basic transaction to confirm the company can be approved, then one Pro transaction to confirm Settings shows `Pro active`.

## Operating Notes

- Do not use Stripe Payment Links for app entitlement unlocking. The app relies on Checkout sessions with company metadata.
- Do not manually edit premium entitlements in the database unless recovering from a confirmed webhook incident.
- If approval or access does not unlock, check Stripe webhook delivery logs first, then backend Render logs, then the company row's `stripePlan` and `stripeSubscriptionStatus`.
