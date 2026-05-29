const assert = require('node:assert/strict');
const { afterEach, describe, test } = require('node:test');

process.env.NODE_ENV = 'test';

const { prisma } = require('../src/lib/prisma');
const { proFeatureKeys, _test } = require('../src/lib/billing');

const originalCompanyEntitlement = prisma.companyEntitlement;
const originalCompany = prisma.company;

afterEach(() => {
  prisma.companyEntitlement = originalCompanyEntitlement;
  prisma.company = originalCompany;
});

describe('Stripe billing entitlement sync', () => {
  test('treats active and trialing subscriptions as entitled', () => {
    assert.equal(_test.subscriptionIsActive({ status: 'active' }), true);
    assert.equal(_test.subscriptionIsActive({ status: 'trialing' }), true);
    assert.equal(_test.subscriptionIsActive({ status: 'comped' }), true);
    assert.equal(_test.subscriptionIsActive({ status: 'past_due' }), false);
    assert.equal(_test.subscriptionIsActive({ status: 'canceled' }), false);
  });

  test('activates every premium feature for the Pro plan', async () => {
    const upserts = [];
    prisma.companyEntitlement = {
      async upsert(args) {
        upserts.push(args);
        return args.create;
      },
    };

    await _test.syncProEntitlements({
      companyId: 'company-1',
      active: true,
      priceId: 'price_pro',
      currentPeriodEnd: new Date('2026-06-01T00:00:00.000Z'),
      subscription: {
        id: 'sub_123',
        status: 'active',
        customer: 'cus_123',
      },
    });

    assert.deepEqual(
      upserts.map((item) => item.where.companyId_featureKey.featureKey).sort(),
      [...proFeatureKeys].sort(),
    );
    assert.ok(upserts.length > 0);
    for (const upsert of upserts) {
      assert.equal(upsert.create.companyId, 'company-1');
      assert.equal(upsert.create.status, 'ACTIVE');
      assert.equal(upsert.create.source, 'stripe');
      assert.equal(upsert.create.expiresAt, null);
      assert.equal(upsert.create.metadata.stripeSubscriptionId, 'sub_123');
      assert.equal(upsert.create.metadata.stripeCustomerId, 'cus_123');
      assert.equal(upsert.create.metadata.stripePriceId, 'price_pro');
      assert.equal(upsert.create.metadata.plan, 'pro');
      assert.equal(upsert.update.status, 'ACTIVE');
      assert.equal(upsert.update.source, 'stripe');
    }
  });

  test('pauses Pro entitlements when subscription payment is not active', async () => {
    const upserts = [];
    const periodEnd = new Date('2026-06-01T00:00:00.000Z');
    prisma.companyEntitlement = {
      async upsert(args) {
        upserts.push(args);
        return args.create;
      },
    };

    await _test.syncProEntitlements({
      companyId: 'company-1',
      active: false,
      priceId: 'price_pro',
      currentPeriodEnd: periodEnd,
      subscription: {
        id: 'sub_123',
        status: 'past_due',
        customer: 'cus_123',
      },
    });

    assert.ok(upserts.length > 0);
    for (const upsert of upserts) {
      assert.equal(upsert.create.status, 'PAUSED');
      assert.equal(upsert.create.source, 'stripe');
      assert.equal(upsert.create.expiresAt, periodEnd);
      assert.equal(upsert.update.status, 'PAUSED');
      assert.equal(upsert.update.expiresAt, periodEnd);
    }
  });

  test('does not create checkout for an already active Pro subscription', async () => {
    prisma.company = {
      async findUnique() {
        return { stripeSubscriptionStatus: 'active', stripePlan: 'pro' };
      },
    };

    await assert.rejects(
      () => _test.ensureProCheckoutAllowed('company-1'),
      (error) => {
        assert.equal(error.status, 409);
        assert.match(error.message, /already has an active Pro subscription/);
        return true;
      },
    );
  });

  test('allows approval for active Basic or Pro subscriptions only', () => {
    assert.equal(_test.companyBillingApprovalReady({
      stripePlan: 'basic',
      stripeSubscriptionStatus: 'active',
    }), true);
    assert.equal(_test.companyBillingApprovalReady({
      stripePlan: 'pro',
      stripeSubscriptionStatus: 'trialing',
    }), true);
    assert.equal(_test.companyBillingApprovalReady({
      stripePlan: 'basic',
      stripeSubscriptionStatus: 'comped',
    }), true);
    assert.equal(_test.companyBillingApprovalReady({
      stripePlan: 'basic',
      stripeSubscriptionStatus: 'past_due',
    }), false);
    assert.equal(_test.companyBillingApprovalReady({
      stripePlan: null,
      stripeSubscriptionStatus: 'active',
    }), false);
  });

  test('derives Basic and Pro plans from subscription metadata or price', () => {
    assert.equal(_test.planFromSubscription({
      metadata: { plan: 'basic' },
      items: { data: [] },
    }), 'basic');
    assert.equal(_test.planFromSubscription({
      metadata: { plan: 'pro' },
      items: { data: [] },
    }), 'pro');
  });
});
