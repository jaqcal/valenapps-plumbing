const Stripe = require('stripe');
const { config } = require('./config');
const { featureCatalog, getCompanyFeatureSummary } = require('./features');
const { logger } = require('./logger');
const { prisma } = require('./prisma');

const stripe = config.STRIPE_SECRET_KEY
  ? new Stripe(config.STRIPE_SECRET_KEY)
  : null;

const proFeatureKeys = Object.values(featureCatalog)
  .filter((feature) => feature.premium)
  .map((feature) => feature.key);

function billingConfigured() {
  return Boolean(stripe && config.STRIPE_PRO_PRICE_ID);
}

function basicBillingConfigured() {
  return Boolean(stripe && config.STRIPE_BASIC_PRICE_ID);
}

function billingPlanPriceId(plan) {
  return plan === 'pro' ? config.STRIPE_PRO_PRICE_ID : config.STRIPE_BASIC_PRICE_ID;
}

function billingPlanConfigured(plan) {
  return Boolean(stripe && billingPlanPriceId(plan));
}

function subscriptionIsActive(subscription) {
  return ['active', 'trialing', 'comped'].includes(subscription?.status);
}

function companyBillingIsActive(company) {
  return subscriptionIsActive({ status: company?.stripeSubscriptionStatus });
}

function companyBillingApprovalReady(company) {
  return companyBillingIsActive(company) && ['basic', 'pro'].includes(company?.stripePlan);
}

function dateFromUnixSeconds(value) {
  return value ? new Date(value * 1000) : null;
}

function publicFeatureSummary(features = {}) {
  const items = Array.isArray(features.items)
    ? features.items
    : Array.isArray(features.features)
      ? features.features
      : [];

  return {
    items,
    enabled: features.enabled || Object.fromEntries(items.map((feature) => [feature.key, feature.enabled])),
  };
}

function publicBillingStatus(company, features) {
  return {
    configured: billingConfigured(),
    stripeCustomerId: company?.stripeCustomerId || null,
    stripeSubscriptionId: company?.stripeSubscriptionId || null,
    stripeSubscriptionStatus: company?.stripeSubscriptionStatus || null,
    stripePriceId: company?.stripePriceId || null,
    stripePlan: company?.stripePlan || null,
    stripeCurrentPeriodEnd: company?.stripeCurrentPeriodEnd || null,
    basic: {
      active: companyBillingApprovalReady(company),
      priceId: config.STRIPE_BASIC_PRICE_ID || null,
    },
    pro: {
      active: company?.stripePlan === 'pro' && companyBillingIsActive(company),
      featureKeys: proFeatureKeys,
    },
    features: publicFeatureSummary(features),
  };
}

function requireStripeConfigured() {
  if (!stripe) {
    const error = new Error('Stripe is not configured');
    error.status = 503;
    throw error;
  }
}

function requireBasicBillingConfigured() {
  requireStripeConfigured();

  if (!config.STRIPE_BASIC_PRICE_ID) {
    const error = new Error('Stripe Basic Plan price is not configured');
    error.status = 503;
    throw error;
  }
}

function requireBillingConfigured() {
  requireStripeConfigured();

  if (!config.STRIPE_PRO_PRICE_ID) {
    const error = new Error('Stripe Pro Plan price is not configured');
    error.status = 503;
    throw error;
  }
}

function checkoutSuccessUrl() {
  return config.STRIPE_SUCCESS_URL || `${config.FRONTEND_APP_URL}/settings?billing=success`;
}

function checkoutCancelUrl() {
  return config.STRIPE_CANCEL_URL || `${config.FRONTEND_APP_URL}/settings?billing=canceled`;
}

function portalReturnUrl() {
  return config.STRIPE_BILLING_PORTAL_RETURN_URL || `${config.FRONTEND_APP_URL}/settings`;
}

async function ensureStripeCustomer(companyId, user) {
  requireStripeConfigured();

  const company = await prisma.company.findUnique({
    where: { id: companyId },
    select: {
      id: true,
      name: true,
      stripeCustomerId: true,
    },
  });

  if (!company) {
    const error = new Error('Company not found');
    error.status = 404;
    throw error;
  }

  if (company.stripeCustomerId) return company.stripeCustomerId;

  const customer = await stripe.customers.create({
    name: company.name,
    email: user.email || undefined,
    metadata: {
      companyId,
    },
  });

  await prisma.company.update({
    where: { id: companyId },
    data: { stripeCustomerId: customer.id },
  });

  return customer.id;
}

async function ensureProCheckoutAllowed(companyId) {
  const company = await prisma.company.findUnique({
    where: { id: companyId },
    select: {
      stripeSubscriptionStatus: true,
      stripePlan: true,
    },
  });

  if (company?.stripePlan === 'pro' && companyBillingIsActive(company)) {
    const error = new Error('Company already has an active Pro subscription');
    error.status = 409;
    throw error;
  }
}

async function createCheckoutSession({ user, plan, priceId, successUrl, cancelUrl }) {
  const customerId = await ensureStripeCustomer(user.companyId, user);
  return stripe.checkout.sessions.create({
    mode: 'subscription',
    customer: customerId,
    line_items: [
      {
        price: priceId,
        quantity: 1,
      },
    ],
    success_url: successUrl,
    cancel_url: cancelUrl,
    client_reference_id: user.companyId,
    metadata: {
      companyId: user.companyId,
      plan,
    },
    subscription_data: {
      metadata: {
        companyId: user.companyId,
        plan,
      },
    },
  });
}

async function createBasicCheckoutSession(user) {
  requireBasicBillingConfigured();

  return createPendingCheckoutSession(user, 'basic');
}

async function createPendingCheckoutSession(user, plan = 'basic') {
  const checkoutPlan = plan === 'pro' ? 'pro' : 'basic';
  if (checkoutPlan === 'pro') {
    requireBillingConfigured();
  } else {
    requireBasicBillingConfigured();
  }

  const company = await prisma.company.findUnique({
    where: { id: user.companyId },
    select: {
      stripePlan: true,
      stripeSubscriptionStatus: true,
    },
  });

  if (companyBillingApprovalReady(company)) {
    const error = new Error('Company already has an active subscription');
    error.status = 409;
    throw error;
  }

  const session = await createCheckoutSession({
    user,
    plan: checkoutPlan,
    priceId: billingPlanPriceId(checkoutPlan),
    successUrl: `${config.FRONTEND_APP_URL}/login?billing=success`,
    cancelUrl: `${config.FRONTEND_APP_URL}/login?billing=canceled`,
  });

  return { url: session.url };
}

async function createProCheckoutSession(user) {
  requireBillingConfigured();
  await ensureProCheckoutAllowed(user.companyId);

  const session = await createCheckoutSession({
    user,
    plan: 'pro',
    priceId: config.STRIPE_PRO_PRICE_ID,
    successUrl: checkoutSuccessUrl(),
    cancelUrl: checkoutCancelUrl(),
  });

  return { url: session.url };
}

async function createBillingPortalSession(user) {
  requireStripeConfigured();

  const company = await prisma.company.findUnique({
    where: { id: user.companyId },
    select: { stripeCustomerId: true },
  });

  if (!company?.stripeCustomerId) {
    const error = new Error('Stripe customer has not been created');
    error.status = 400;
    throw error;
  }

  const session = await stripe.billingPortal.sessions.create({
    customer: company.stripeCustomerId,
    return_url: portalReturnUrl(),
  });

  return { url: session.url };
}

function subscriptionPriceId(subscription) {
  return subscription?.items?.data?.[0]?.price?.id || null;
}

function subscriptionCompanyId(subscription) {
  return subscription?.metadata?.companyId || null;
}

function planFromSubscription(subscription) {
  const metadataPlan = String(subscription?.metadata?.plan || '').toLowerCase();
  if (['basic', 'pro'].includes(metadataPlan)) return metadataPlan;

  const priceId = subscriptionPriceId(subscription);
  if (priceId && priceId === config.STRIPE_PRO_PRICE_ID) return 'pro';
  if (priceId && priceId === config.STRIPE_BASIC_PRICE_ID) return 'basic';

  return '';
}

async function syncCompanySubscription(subscription) {
  const companyId = subscriptionCompanyId(subscription);
  if (!companyId) {
    logger.warn({ subscriptionId: subscription?.id }, 'Stripe subscription missing company metadata');
    return null;
  }

  const active = subscriptionIsActive(subscription);
  const priceId = subscriptionPriceId(subscription);
  const plan = planFromSubscription(subscription);
  const currentPeriodEnd = dateFromUnixSeconds(subscription.current_period_end);

  const company = await prisma.company.update({
    where: { id: companyId },
    data: {
      stripeCustomerId: typeof subscription.customer === 'string'
        ? subscription.customer
        : subscription.customer?.id || undefined,
      stripeSubscriptionId: subscription.id,
      stripeSubscriptionStatus: subscription.status,
      stripePriceId: priceId,
      stripePlan: plan || undefined,
      stripeCurrentPeriodEnd: currentPeriodEnd,
    },
  });

  if (plan === 'pro') {
    await syncProEntitlements({
      companyId,
      active,
      subscription,
      priceId,
      currentPeriodEnd,
    });
  }

  return company;
}

async function syncProEntitlements({ companyId, active, subscription, priceId, currentPeriodEnd }) {
  const status = active ? 'ACTIVE' : subscription.status === 'canceled' ? 'CANCELED' : 'PAUSED';
  const metadata = {
    stripeSubscriptionId: subscription.id,
    stripeCustomerId: typeof subscription.customer === 'string'
      ? subscription.customer
      : subscription.customer?.id || null,
    stripePriceId: priceId,
    stripeStatus: subscription.status,
    plan: 'pro',
  };

  await Promise.all(proFeatureKeys.map((featureKey) => prisma.companyEntitlement.upsert({
    where: {
      companyId_featureKey: {
        companyId,
        featureKey,
      },
    },
    create: {
      companyId,
      featureKey,
      status,
      source: 'stripe',
      startsAt: new Date(),
      expiresAt: active ? null : currentPeriodEnd,
      metadata,
    },
    update: {
      status,
      source: 'stripe',
      expiresAt: active ? null : currentPeriodEnd,
      metadata,
    },
  })));
}

async function syncCheckoutSession(session) {
  if (!session.subscription) return null;

  const subscription = await stripe.subscriptions.retrieve(session.subscription);
  return syncCompanySubscription(subscription);
}

async function billingStatus(companyId) {
  const [company, features] = await Promise.all([
    prisma.company.findUnique({
      where: { id: companyId },
      select: {
        stripeCustomerId: true,
        stripeSubscriptionId: true,
        stripeSubscriptionStatus: true,
        stripePriceId: true,
        stripePlan: true,
        stripeCurrentPeriodEnd: true,
      },
    }),
    getCompanyFeatureSummary(companyId),
  ]);

  return publicBillingStatus(company, features);
}

function constructStripeWebhookEvent(rawBody, signature) {
  if (!stripe) {
    const error = new Error('Stripe is not configured');
    error.status = 503;
    throw error;
  }

  if (!config.STRIPE_WEBHOOK_SECRET) {
    const error = new Error('Stripe webhook secret is not configured');
    error.status = 503;
    throw error;
  }

  return stripe.webhooks.constructEvent(rawBody, signature, config.STRIPE_WEBHOOK_SECRET);
}

async function handleStripeEvent(event) {
  switch (event.type) {
    case 'checkout.session.completed':
      return syncCheckoutSession(event.data.object);
    case 'customer.subscription.created':
    case 'customer.subscription.updated':
    case 'customer.subscription.deleted':
      return syncCompanySubscription(event.data.object);
    default:
      return null;
  }
}

module.exports = {
  basicBillingConfigured,
  billingConfigured,
  billingPlanConfigured,
  billingStatus,
  companyBillingApprovalReady,
  constructStripeWebhookEvent,
  createBasicCheckoutSession,
  createBillingPortalSession,
  createPendingCheckoutSession,
  createProCheckoutSession,
  handleStripeEvent,
  proFeatureKeys,
  stripe,
  _test: {
    companyBillingApprovalReady,
    billingPlanConfigured,
    billingPlanPriceId,
    publicBillingStatus,
    publicFeatureSummary,
    ensureProCheckoutAllowed,
    planFromSubscription,
    subscriptionIsActive,
    syncProEntitlements,
  },
};
