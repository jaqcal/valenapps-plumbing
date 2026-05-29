require('../instrument');
const express = require('express');
const compression = require('compression');
const pinoHttp = require('pino-http');
const { config } = require('./lib/config');
const { industryConfig } = require('./lib/industry');
const { logger } = require('./lib/logger');
const { prisma } = require('./lib/prisma');
const { helmetMiddleware, corsMiddleware, limiter, quickBooksWebhookLimiter, apiKeyAuth } = require('./middleware/security');
const { notFound, errorHandler } = require('./middleware/error-handler');
const customerRoutes = require('./routes/customers');
const jobRoutes = require('./routes/jobs');
const estimatesRouter = require('./routes/estimates');
const jwtAuth = require('./middleware/jwtAuth');
const requireRoles = require('./middleware/requireRoles');
const authRoutes = require('./routes/auth');
const invoiceRoutes = require('./routes/invoices');
const { router: emailSettingsRoutes } = require('./routes/email-settings');
const settingsRoutes = require('./routes/settings');
const userRoutes = require('./routes/users');
const technicianRoutes = require('./routes/technicians');
const dispatchRoutes = require('./routes/dispatch-routes');
const featureRoutes = require('./routes/features');
const billingRoutes = require('./routes/billing');
const quickBooksRoutes = require('./routes/quickbooks');
const refrigerantRoutes = require('./routes/refrigerants');
const superAdminRoutes = require('./routes/super-admin');
const { processPendingQuickBooksWebhookEvents } = require('./lib/quickbooks');
const { readinessReport } = require('./lib/readiness');
const requireFeature = require('./middleware/requireFeature');
const apiUsageTracker = require('./middleware/apiUsage');
const { captureException, setupExpressErrorHandler } = require('../instrument');

const app = express();
app.set('trust proxy', 1);
app.disable('etag');
app.disable('x-powered-by');
app.use(pinoHttp({ logger }));
app.use(helmetMiddleware);
app.use(corsMiddleware);
app.options('/{*splat}', corsMiddleware);
app.use(compression());
app.use('/api', (req, res, next) => {
  res.setHeader('Cache-Control', 'no-store');
  next();
});
app.use('/api/billing/webhook', express.raw({ type: 'application/json' }), billingRoutes.webhookRouter);
app.use(express.json({
  limit: config.REQUEST_BODY_LIMIT,
  verify: (req, res, buffer) => {
    if (String(req.originalUrl || '').startsWith('/api/quickbooks/webhook')) {
      req.rawBody = Buffer.from(buffer);
    }
  },
}));
app.use(limiter);
app.use('/api/auth', authRoutes);
// app.use(apiKeyAuth);

app.get('/health', async (req, res) => {
  try {
    await prisma.$queryRaw`SELECT 1`;
    res.json({ ok: true, db: 'ok', uptime: process.uptime() });
  } catch {
    res.status(503).json({ ok: false, db: 'unavailable' });
  }
});

app.get('/health/ready', async (req, res) => {
  const report = await readinessReport();
  res.status(report.ok ? 200 : 503).json(report);
});

app.use('/api/customers', jwtAuth, apiUsageTracker, requireRoles('ADMIN', 'SERVICE_MANAGER', 'BOOKKEEPER', 'TECHNICIAN'), customerRoutes);
app.use('/api/jobs', jwtAuth, apiUsageTracker, requireRoles('ADMIN', 'SERVICE_MANAGER', 'BOOKKEEPER', 'TECHNICIAN'), jobRoutes);
app.use('/api/dispatch', jwtAuth, apiUsageTracker, requireRoles('ADMIN', 'SERVICE_MANAGER', 'BOOKKEEPER', 'TECHNICIAN'), dispatchRoutes);
app.use('/api/technicians', jwtAuth, apiUsageTracker, requireRoles('ADMIN', 'SERVICE_MANAGER', 'BOOKKEEPER'), technicianRoutes);
app.use('/api/estimates', jwtAuth, apiUsageTracker, requireRoles('ADMIN', 'SERVICE_MANAGER', 'BOOKKEEPER'), estimatesRouter);
app.use('/api/invoices', jwtAuth, apiUsageTracker, requireRoles('ADMIN', 'SERVICE_MANAGER', 'BOOKKEEPER'), invoiceRoutes);
app.use('/api/email-settings', jwtAuth, apiUsageTracker, requireRoles('ADMIN', 'SERVICE_MANAGER', 'BOOKKEEPER'), emailSettingsRoutes);
app.use('/api/settings', jwtAuth, apiUsageTracker, requireRoles('ADMIN', 'SERVICE_MANAGER', 'BOOKKEEPER'), settingsRoutes);
app.use('/api/features', jwtAuth, apiUsageTracker, requireRoles('ADMIN'), featureRoutes);
app.use('/api/billing', jwtAuth, apiUsageTracker, billingRoutes.router);
app.use('/api/quickbooks/callback', quickBooksRoutes.callbackRouter);
app.use('/api/quickbooks/webhook', quickBooksWebhookLimiter, quickBooksRoutes.webhookRouter);
app.use('/api/quickbooks', jwtAuth, apiUsageTracker, requireRoles('ADMIN'), requireFeature('quickbooks'), quickBooksRoutes.router);
app.use('/api/refrigerants', jwtAuth, apiUsageTracker, requireRoles('ADMIN', 'SERVICE_MANAGER', 'TECHNICIAN'), requireFeature('refrigerant_tracking'), refrigerantRoutes);
app.use('/api/users', jwtAuth, apiUsageTracker, requireRoles('ADMIN', 'SERVICE_MANAGER', 'BOOKKEEPER'), userRoutes);
app.use('/api/super-admin', jwtAuth, superAdminRoutes);
setupExpressErrorHandler(app);
app.use(notFound);
app.use(errorHandler);

let quickBooksWebhookWorkerRunning = false;

async function drainQuickBooksWebhookEvents(source) {
  if (quickBooksWebhookWorkerRunning) return;
  quickBooksWebhookWorkerRunning = true;

  try {
    const results = await processPendingQuickBooksWebhookEvents(10);
    const processed = results.filter(Boolean);
    if (processed.length) {
      logger.info({
        source,
        processed: processed.length,
        statuses: processed.map((event) => event.status),
      }, 'Processed queued QuickBooks webhook events');
    }
  } catch (error) {
    captureException(error, { source, job: 'quickbooks-webhook-worker' });
    logger.error({ err: error, source }, 'QuickBooks webhook worker failed');
  } finally {
    quickBooksWebhookWorkerRunning = false;
  }
}

const server = app.listen(config.PORT, () => logger.info(`${industryConfig.appName} API listening on port ${config.PORT}`));
const quickBooksWebhookWorker = setInterval(
  () => drainQuickBooksWebhookEvents('interval'),
  30 * 1000,
);
quickBooksWebhookWorker.unref();
setImmediate(() => drainQuickBooksWebhookEvents('startup'));

async function shutdown(signal) {
  logger.info({ signal }, 'Shutting down API');
  clearInterval(quickBooksWebhookWorker);
  server.close(async () => {
    await prisma.$disconnect();
    process.exit(0);
  });
}
process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));
