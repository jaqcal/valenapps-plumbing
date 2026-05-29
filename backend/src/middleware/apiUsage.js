const { prisma } = require('../lib/prisma');
const { logger } = require('../lib/logger');

const routeFeatureKeys = [
  { prefix: '/api/quickbooks', featureKey: 'quickbooks' },
  { prefix: '/api/email-settings', featureKey: 'email' },
  { prefix: '/api/invoices', featureKey: 'invoices' },
  { prefix: '/api/estimates', featureKey: 'estimates' },
  { prefix: '/api/jobs', featureKey: 'jobs' },
  { prefix: '/api/technicians', featureKey: 'technicians' },
  { prefix: '/api/customers', featureKey: 'customers' },
  { prefix: '/api/users', featureKey: 'users' },
  { prefix: '/api/settings', featureKey: 'settings' },
  { prefix: '/api/features', featureKey: 'features' },
];

function dayBucket(date = new Date()) {
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
}

function normalizeRoute(req) {
  const path = String(req.originalUrl || req.baseUrl || req.path || '').split('?')[0];
  return path.replace(
    /\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}(?=\/|$)/gi,
    '/:id',
  );
}

function featureKeyForRoute(route) {
  return routeFeatureKeys.find((item) => route.startsWith(item.prefix))?.featureKey || null;
}

function apiUsageTracker(req, res, next) {
  res.on('finish', () => {
    const user = req.user;
    const route = normalizeRoute(req);

    if (
      !user?.companyId ||
      user.role === 'SUPER_ADMIN' ||
      !route.startsWith('/api/') ||
      route.startsWith('/api/super-admin') ||
      res.statusCode >= 500
    ) {
      return;
    }

    prisma.apiUsageDaily.upsert({
      where: {
        companyId_day_method_route: {
          companyId: user.companyId,
          day: dayBucket(),
          method: req.method,
          route,
        },
      },
      create: {
        companyId: user.companyId,
        day: dayBucket(),
        method: req.method,
        route,
        featureKey: featureKeyForRoute(route),
        count: 1,
      },
      update: {
        count: { increment: 1 },
        featureKey: featureKeyForRoute(route),
      },
    }).catch((err) => {
      logger.warn({ err }, 'Failed to track API usage');
    });
  });

  next();
}

module.exports = apiUsageTracker;
