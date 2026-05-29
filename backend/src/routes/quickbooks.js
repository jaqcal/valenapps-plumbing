const crypto = require('crypto');
const express = require('express');
const { prisma } = require('../lib/prisma');
const { config } = require('../lib/config');
const { logger } = require('../lib/logger');
const { captureException } = require('../../instrument');
const { deleteCacheByPrefix } = require('../lib/cache');
const {
  hashStateToken,
  createStateToken,
  authorizationUrl,
  exchangeAuthorizationCode,
  publicConnection,
  findConnection,
  saveMockConnection,
  mockConnectUrl,
  saveConnectionFromTokenResponse,
  disconnectConnection,
  previewQuickBooksCustomerImport,
  importQuickBooksCustomers,
  previewQuickBooksInvoiceImport,
  importQuickBooksInvoices,
  syncInvoiceToQuickBooks,
  refreshInvoiceFromQuickBooks,
  enqueueQuickBooksWebhookEvent,
  processQuickBooksWebhookEvent,
} = require('../lib/quickbooks');

const router = express.Router();
const callbackRouter = express.Router();
const webhookRouter = express.Router();

function requireAdmin(req, res, next) {
  if (req.user.role !== 'ADMIN') {
    res.status(403).json({ error: 'Admin access required' });
    return;
  }

  next();
}

function summarizeQuickBooksWebhookPayload(payload) {
  const notifications = Array.isArray(payload?.eventNotifications)
    ? payload.eventNotifications
    : [];
  const entities = notifications.flatMap((notification) => (
    Array.isArray(notification?.dataChangeEvent?.entities)
      ? notification.dataChangeEvent.entities
      : []
  ));

  return {
    notificationCount: notifications.length,
    entityCount: entities.length,
    entities: entities.slice(0, 6).map((entity) => ({
      name: entity?.name || 'Unknown',
      id: entity?.id || null,
      operation: entity?.operation || 'Unknown',
      lastUpdated: entity?.lastUpdated || null,
    })),
  };
}

function publicWebhookEvent(event) {
  return {
    id: event.id,
    transactionId: event.transactionId,
    status: event.status,
    attempts: event.attempts,
    receivedAt: event.receivedAt,
    processingAt: event.processingAt,
    processedAt: event.processedAt,
    lastError: event.lastError,
    summary: summarizeQuickBooksWebhookPayload(event.payload),
    result: event.result
      ? {
          notifications: event.result.notifications || 0,
          handled: event.result.handled || 0,
          skipped: event.result.skipped || 0,
          events: Array.isArray(event.result.results)
            ? event.result.results.flatMap((result) => result.events || []).slice(0, 8)
            : [],
        }
      : null,
  };
}

function verifyQuickBooksWebhookSignature(req) {
  if (!config.QUICKBOOKS_WEBHOOK_VERIFIER_TOKEN) {
    const error = new Error('QuickBooks webhook verifier token is not configured');
    error.status = 501;
    throw error;
  }

  const signature = String(req.header('intuit-signature') || '');
  if (!signature) return false;

  const payload = req.rawBody || Buffer.from(JSON.stringify(req.body || {}), 'utf8');
  const expected = crypto
    .createHmac('sha256', config.QUICKBOOKS_WEBHOOK_VERIFIER_TOKEN)
    .update(payload)
    .digest('base64');
  const left = Buffer.from(signature, 'base64');
  const right = Buffer.from(expected, 'base64');

  return left.length === right.length && crypto.timingSafeEqual(left, right);
}

function quickBooksCallbackMessage(err) {
  const message = String(err?.message || '');
  const description = String(err?.quickBooksDescription || '');
  const code = String(err?.quickBooksCode || '');
  const lower = `${message} ${description} ${code}`.toLowerCase();

  if (message === 'SMTP settings encryption key is not configured') {
    return 'QuickBooks connection could not be saved because the backend encryption key is missing.';
  }

  if (message === 'This QuickBooks company is already connected to another Valen company') {
    return 'This QuickBooks company is already connected to another Valen company.';
  }

  if (lower.includes('redirect_uri') || lower.includes('redirect uri')) {
    return 'QuickBooks rejected the callback URL. Check that the Intuit redirect URI exactly matches the backend QUICKBOOKS_REDIRECT_URI.';
  }

  if (
    lower.includes('invalid_client') ||
    lower.includes('unauthorized_client') ||
    lower.includes('client authentication') ||
    lower.includes('client credentials')
  ) {
    return 'QuickBooks rejected the app credentials. Check the backend QuickBooks client ID and client secret.';
  }

  if (lower.includes('invalid_grant') || lower.includes('authorization code')) {
    return 'The QuickBooks authorization code expired or was already used. Start the QuickBooks connection again.';
  }

  if (err?.status === 502) {
    return 'QuickBooks authorization failed. Check the app credentials and redirect URI.';
  }

  return message || 'QuickBooks connection failed';
}

router.get('/status', async (req, res, next) => {
  try {
    res.json(publicConnection(await findConnection(req.user.companyId)));
  } catch (err) {
    next(err);
  }
});

router.get('/diagnostics', requireAdmin, async (req, res, next) => {
  try {
    const connection = await findConnection(req.user.companyId);
    const connectionStatus = publicConnection(connection);
    const invoiceWhere = {
      companyId: req.user.companyId,
      quickBooksInvoiceId: { not: null },
    };
    const [
      syncedInvoiceCount,
      errorInvoiceCount,
      latestSyncedInvoice,
      paymentLinkCount,
      activePaymentLinkCount,
      recentPaymentLink,
      webhookStatusCounts,
      recentWebhookEvents,
    ] = await Promise.all([
      prisma.invoice.count({ where: invoiceWhere }),
      prisma.invoice.count({
        where: {
          ...invoiceWhere,
          quickBooksSyncStatus: 'ERROR',
        },
      }),
      prisma.invoice.findFirst({
        where: {
          ...invoiceWhere,
          quickBooksLastSyncedAt: { not: null },
        },
        orderBy: { quickBooksLastSyncedAt: 'desc' },
        select: {
          publicId: true,
          customerName: true,
          quickBooksLastSyncedAt: true,
          quickBooksSyncStatus: true,
          paymentStatus: true,
        },
      }),
      prisma.quickBooksPaymentInvoiceLink.count({
        where: { companyId: req.user.companyId },
      }),
      prisma.quickBooksPaymentInvoiceLink.count({
        where: {
          companyId: req.user.companyId,
          deletedAt: null,
        },
      }),
      prisma.quickBooksPaymentInvoiceLink.findFirst({
        where: { companyId: req.user.companyId },
        orderBy: { updatedAt: 'desc' },
        select: {
          quickBooksPaymentId: true,
          quickBooksInvoiceId: true,
          operation: true,
          deletedAt: true,
          updatedAt: true,
        },
      }),
      connection?.realmId
        ? prisma.quickBooksWebhookEvent.groupBy({
            by: ['status'],
            where: { realmIds: { has: connection.realmId } },
            _count: { status: true },
          })
        : Promise.resolve([]),
      connection?.realmId
        ? prisma.quickBooksWebhookEvent.findMany({
            where: { realmIds: { has: connection.realmId } },
            orderBy: { receivedAt: 'desc' },
            take: 10,
            select: {
              id: true,
              transactionId: true,
              status: true,
              attempts: true,
              receivedAt: true,
              processingAt: true,
              processedAt: true,
              lastError: true,
              payload: true,
              result: true,
            },
          })
        : Promise.resolve([]),
    ]);

    res.json({
      connection: connectionStatus,
      invoices: {
        syncedCount: syncedInvoiceCount,
        errorCount: errorInvoiceCount,
        latestSynced: latestSyncedInvoice,
      },
      paymentLinks: {
        totalCount: paymentLinkCount,
        activeCount: activePaymentLinkCount,
        latest: recentPaymentLink,
      },
      webhooks: {
        counts: Object.fromEntries(
          webhookStatusCounts.map((item) => [item.status, item._count.status]),
        ),
        recent: recentWebhookEvents.map(publicWebhookEvent),
      },
    });
  } catch (err) {
    next(err);
  }
});

router.post('/webhook-events/:eventId/replay', requireAdmin, async (req, res, next) => {
  try {
    const connection = await findConnection(req.user.companyId);
    if (!connection?.realmId) {
      res.status(400).json({ error: 'QuickBooks is not connected' });
      return;
    }

    const event = await prisma.quickBooksWebhookEvent.findFirst({
      where: {
        id: req.params.eventId,
        realmIds: { has: connection.realmId },
      },
      select: {
        id: true,
        status: true,
      },
    });

    if (!event) {
      res.status(404).json({ error: 'QuickBooks webhook event not found' });
      return;
    }

    if (event.status !== 'FAILED') {
      res.status(409).json({ error: 'Only failed QuickBooks webhook events can be replayed' });
      return;
    }

    await prisma.quickBooksWebhookEvent.update({
      where: { id: event.id },
      data: {
        status: 'PENDING',
        attempts: 0,
        processingAt: null,
        processedAt: null,
        lastError: null,
      },
    });

    const processed = await processQuickBooksWebhookEvent(event.id);
    const replayed = processed || await prisma.quickBooksWebhookEvent.findUnique({
      where: { id: event.id },
    });

    logger.info({
      eventId: event.id,
      status: replayed?.status,
      companyId: req.user.companyId,
    }, 'Admin replayed QuickBooks webhook event');

    res.json({ event: publicWebhookEvent(replayed) });
  } catch (err) {
    next(err);
  }
});

router.get('/connect', requireAdmin, async (req, res, next) => {
  try {
    if (config.QUICKBOOKS_MOCK_MODE) {
      await saveMockConnection(req.user.companyId);
      res.json({
        url: mockConnectUrl(),
        mockMode: true,
      });
      return;
    }

    const state = createStateToken();
    await prisma.quickBooksOAuthState.create({
      data: {
        tokenHash: hashStateToken(state),
        companyId: req.user.companyId,
        userId: req.user.userId,
        expiresAt: new Date(Date.now() + 10 * 60 * 1000),
      },
    });

    res.json({
      url: authorizationUrl(state),
      expiresAt: new Date(Date.now() + 10 * 60 * 1000),
    });
  } catch (err) {
    next(err);
  }
});

router.post('/disconnect', requireAdmin, async (req, res, next) => {
  try {
    res.json(publicConnection(await disconnectConnection(req.user.companyId)));
  } catch (err) {
    next(err);
  }
});

router.get('/customers/import-preview', requireAdmin, async (req, res, next) => {
  try {
    res.json(await previewQuickBooksCustomerImport(req.user.companyId));
  } catch (err) {
    next(err);
  }
});

router.post('/customers/import', requireAdmin, async (req, res, next) => {
  try {
    const options = Array.isArray(req.body?.quickBooksCustomerIds)
      ? {
          quickBooksCustomerIds: req.body.quickBooksCustomerIds
            .map((id) => String(id || '').trim())
            .filter(Boolean),
        }
      : {};
    const result = await importQuickBooksCustomers(req.user.companyId, options);
    await deleteCacheByPrefix('customers:');

    logger.info({
      companyId: req.user.companyId,
      created: result.summary.create,
      updated: result.summary.update,
      possibleDuplicate: result.summary.possibleDuplicate,
      skipped: result.summary.skip,
    }, 'Imported customers from QuickBooks');

    res.json(result);
  } catch (err) {
    next(err);
  }
});

router.get('/invoices/import-preview', requireAdmin, async (req, res, next) => {
  try {
    res.json(await previewQuickBooksInvoiceImport(req.user.companyId));
  } catch (err) {
    next(err);
  }
});

router.post('/invoices/import', requireAdmin, async (req, res, next) => {
  try {
    const options = Array.isArray(req.body?.quickBooksInvoiceIds)
      ? {
          quickBooksInvoiceIds: req.body.quickBooksInvoiceIds
            .map((id) => String(id || '').trim())
            .filter(Boolean),
        }
      : {};
    const result = await importQuickBooksInvoices(req.user.companyId, options);

    logger.info({
      companyId: req.user.companyId,
      created: result.summary.create,
      updated: result.summary.update,
      possibleDuplicate: result.summary.possibleDuplicate,
      skipped: result.summary.skip,
    }, 'Imported invoices from QuickBooks');

    res.json(result);
  } catch (err) {
    next(err);
  }
});

router.post('/invoices/:id/sync', async (req, res, next) => {
  try {
    const result = await syncInvoiceToQuickBooks(req.user.companyId, req.params.id);

    res.json({
      success: true,
      alreadySynced: result.alreadySynced,
      invoice: result.invoice,
      quickBooksInvoiceId: result.quickBooksInvoice?.Id,
      quickBooksSyncToken: result.quickBooksInvoice?.SyncToken,
    });
  } catch (err) {
    next(err);
  }
});

router.post('/invoices/:id/refresh', async (req, res, next) => {
  try {
    const result = await refreshInvoiceFromQuickBooks(req.user.companyId, req.params.id);

    res.json({
      success: true,
      deleted: Boolean(result.deleted),
      invoice: result.invoice,
      quickBooksInvoiceId: result.quickBooksInvoice?.Id || result.invoice.quickBooksInvoiceId,
      quickBooksSyncToken: result.quickBooksInvoice?.SyncToken || result.invoice.quickBooksSyncToken,
    });
  } catch (err) {
    next(err);
  }
});

callbackRouter.get('/', async (req, res) => {
  const redirectUrl = new URL('/', config.FRONTEND_APP_URL);

  try {
    const code = String(req.query.code || '');
    const realmId = String(req.query.realmId || '');
    const state = String(req.query.state || '');
    const error = String(req.query.error || '');

    if (error) {
      redirectUrl.searchParams.set('quickbooks', 'error');
      redirectUrl.searchParams.set('message', error);
      res.redirect(redirectUrl.toString());
      return;
    }

    if (!code || !realmId || !state) {
      redirectUrl.searchParams.set('quickbooks', 'error');
      redirectUrl.searchParams.set('message', 'Missing QuickBooks callback data');
      res.redirect(redirectUrl.toString());
      return;
    }

    const oauthState = await prisma.quickBooksOAuthState.findUnique({
      where: { tokenHash: hashStateToken(state) },
    });

    if (!oauthState || oauthState.usedAt || oauthState.expiresAt <= new Date()) {
      redirectUrl.searchParams.set('quickbooks', 'error');
      redirectUrl.searchParams.set('message', 'QuickBooks connection expired. Try again.');
      res.redirect(redirectUrl.toString());
      return;
    }

    const tokenResponse = await exchangeAuthorizationCode(code);

    await prisma.$transaction(async (tx) => {
      await saveConnectionFromTokenResponse(oauthState.companyId, realmId, tokenResponse, tx);
      await tx.quickBooksOAuthState.update({
        where: { id: oauthState.id },
        data: { usedAt: new Date() },
      });
    });

    redirectUrl.searchParams.set('quickbooks', 'connected');
    res.redirect(redirectUrl.toString());
  } catch (err) {
    captureException(err, {
      route: 'quickbooks.callback',
      realmId: req.query.realmId,
      hasCode: Boolean(req.query.code),
      hasState: Boolean(req.query.state),
    });
    logger.error({
      err,
      realmId: req.query.realmId,
      hasCode: Boolean(req.query.code),
      hasState: Boolean(req.query.state),
    }, 'QuickBooks callback failed');

    redirectUrl.searchParams.set('quickbooks', 'error');
    redirectUrl.searchParams.set('message', quickBooksCallbackMessage(err));
    res.redirect(redirectUrl.toString());
  }
});

webhookRouter.post('/', async (req, res, next) => {
  try {
    if (!verifyQuickBooksWebhookSignature(req)) {
      logger.warn({
        hasSignature: Boolean(req.header('intuit-signature')),
        schemaVersion: req.header('intuit-notification-schema-version'),
      }, 'Rejected QuickBooks webhook signature');
      res.status(401).json({ error: 'Invalid QuickBooks webhook signature' });
      return;
    }

    logger.info({
      notifications: req.body?.eventNotifications?.length || 0,
      transactionId: req.header('intuit-t-id'),
    }, 'Received QuickBooks webhook');
    const event = await enqueueQuickBooksWebhookEvent(
      req.body || {},
      req.header('intuit-t-id') || null,
    );

    res.status(202).json({ success: true, eventId: event.id });

    setImmediate(async () => {
      try {
        const processed = await processQuickBooksWebhookEvent(event.id);
        logger.info({
          eventId: event.id,
          status: processed?.status,
          result: processed?.result,
        }, 'Processed QuickBooks webhook event');
      } catch (error) {
        captureException(error, {
          route: 'quickbooks.webhook.background',
          eventId: event.id,
        });
        logger.error({ err: error, eventId: event.id }, 'QuickBooks webhook background processing failed');
      }
    });
  } catch (err) {
    next(err);
  }
});

module.exports = { router, callbackRouter, webhookRouter };
