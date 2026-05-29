const express = require('express');
const {
  billingStatus,
  constructStripeWebhookEvent,
  createBasicCheckoutSession,
  createBillingPortalSession,
  createProCheckoutSession,
  handleStripeEvent,
} = require('../lib/billing');
const { logger } = require('../lib/logger');

const router = express.Router();
const webhookRouter = express.Router();

function requireAdmin(req, res, next) {
  if (req.user?.role !== 'ADMIN') {
    res.status(403).json({ error: 'Admin access required' });
    return;
  }

  next();
}

router.get('/status', async (req, res, next) => {
  try {
    res.json(await billingStatus(req.user.companyId));
  } catch (err) {
    next(err);
  }
});

router.post('/checkout/pro', requireAdmin, async (req, res, next) => {
  try {
    res.json(await createProCheckoutSession(req.user));
  } catch (err) {
    next(err);
  }
});

router.post('/checkout/basic', requireAdmin, async (req, res, next) => {
  try {
    res.json(await createBasicCheckoutSession(req.user));
  } catch (err) {
    next(err);
  }
});

router.post('/portal', requireAdmin, async (req, res, next) => {
  try {
    res.json(await createBillingPortalSession(req.user));
  } catch (err) {
    next(err);
  }
});

webhookRouter.post('/', async (req, res, next) => {
  try {
    const event = constructStripeWebhookEvent(req.body, req.header('stripe-signature'));
    await handleStripeEvent(event);
    logger.info({ stripeEventId: event.id, type: event.type }, 'Processed Stripe webhook');
    res.json({ received: true });
  } catch (err) {
    if (err?.type === 'StripeSignatureVerificationError') {
      err.status = 400;
    }
    next(err);
  }
});

module.exports = { router, webhookRouter };
