const express = require('express');
const {
  approvalNotificationConfigStatus,
  notifySuperAdminsOfPendingCompany,
} = require('../lib/approval-notifications');
const { companyBillingApprovalReady } = require('../lib/billing');
const { prisma } = require('../lib/prisma');

const router = express.Router();

function requireSuperAdmin(req, res, next) {
  if (req.user?.role !== 'SUPER_ADMIN') {
    res.status(403).json({ error: 'Super admin access required' });
    return;
  }

  next();
}

function daysAgo(days) {
  const date = new Date();
  date.setUTCHours(0, 0, 0, 0);
  date.setUTCDate(date.getUTCDate() - days);
  return date;
}

function sumUsage(items) {
  return items.reduce((sum, item) => sum + item.count, 0);
}

router.use(requireSuperAdmin);

router.get('/notifications/config', (req, res) => {
  res.json(approvalNotificationConfigStatus());
});

router.post('/notifications/test', async (req, res, next) => {
  try {
    const result = await notifySuperAdminsOfPendingCompany({
      companyId: 'notification-test',
      companyName: 'Valen Apps notification test',
      email: req.user.email,
      firstName: req.user.firstName || 'Super',
      lastName: req.user.lastName || 'Admin',
    });

    if (result.failed && !result.sent) {
      res.status(502).json({
        success: false,
        error: result.failures?.[0]?.message || 'Notification test failed',
        result,
      });
      return;
    }

    res.json({
      success: !result.failed,
      result,
    });
  } catch (err) {
    next(err);
  }
});

router.get('/stats', async (req, res, next) => {
  try {
    const since30Days = daysAgo(30);
    const activeSessionCutoff = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
    const companies = await prisma.company.findMany({
      where: {
        id: { not: 'valen-internal' },
      },
      orderBy: { createdAt: 'desc' },
      include: {
        _count: {
          select: {
            users: true,
            customers: true,
            technicians: true,
            jobs: true,
            estimates: true,
            invoices: true,
          },
        },
        entitlements: {
          orderBy: { featureKey: 'asc' },
        },
        quickBooksConnection: {
          select: {
            status: true,
            environment: true,
            connectedAt: true,
            lastRefreshedAt: true,
          },
        },
        users: {
          select: {
            id: true,
            email: true,
            firstName: true,
            lastName: true,
            role: true,
            status: true,
            approvedAt: true,
            createdAt: true,
            lastSignedInAt: true,
            refreshTokens: {
              where: {
                revokedAt: null,
                expiresAt: { gt: activeSessionCutoff },
              },
              select: { id: true },
            },
          },
        },
        apiUsageDaily: {
          where: { day: { gte: since30Days } },
          orderBy: [{ day: 'desc' }, { count: 'desc' }],
        },
      },
    });

    const companyStats = companies.map((company) => {
      const usageByFeature = company.apiUsageDaily.reduce((features, item) => {
        const key = item.featureKey || 'other';
        features[key] = (features[key] || 0) + item.count;
        return features;
      }, {});
      const lastSignedInAt = company.users
        .map((user) => user.lastSignedInAt)
        .filter(Boolean)
        .sort((a, b) => b.getTime() - a.getTime())[0] || null;
      const activeSessionCount = company.users.reduce(
        (sum, user) => sum + user.refreshTokens.length,
        0,
      );

      return {
        id: company.id,
        name: company.name,
        createdAt: company.createdAt,
        updatedAt: company.updatedAt,
        lastSignedInAt,
        activeUserCount: company.users.filter((user) => user.status === 'ACTIVE').length,
        pendingAdmins: company.users
          .filter((user) => user.role === 'ADMIN' && user.status === 'PENDING')
          .map((user) => ({
            id: user.id,
            email: user.email,
            firstName: user.firstName || '',
            lastName: user.lastName || '',
            createdAt: user.createdAt,
          })),
        activeSessionCount,
        counts: {
          users: company._count.users,
          customers: company._count.customers,
          technicians: company._count.technicians,
          jobs: company._count.jobs,
          estimates: company._count.estimates,
          invoices: company._count.invoices,
        },
        features: company.entitlements.map((entitlement) => ({
          key: entitlement.featureKey,
          status: entitlement.status,
          source: entitlement.source,
          startsAt: entitlement.startsAt,
          expiresAt: entitlement.expiresAt,
          apiCalls30d: usageByFeature[entitlement.featureKey] || 0,
        })),
        integrations: {
          quickbooks: company.quickBooksConnection || null,
        },
        billing: {
          customerId: company.stripeCustomerId,
          subscriptionId: company.stripeSubscriptionId,
          status: company.stripeSubscriptionStatus,
          priceId: company.stripePriceId,
          plan: company.stripePlan,
          currentPeriodEnd: company.stripeCurrentPeriodEnd,
          approvalReady: companyBillingApprovalReady(company),
        },
        usage: {
          apiCalls30d: sumUsage(company.apiUsageDaily),
          byFeature30d: usageByFeature,
          topRoutes30d: company.apiUsageDaily
            .reduce((routes, item) => {
              const key = `${item.method} ${item.route}`;
              routes[key] = (routes[key] || 0) + item.count;
              return routes;
            }, {})
        },
      };
    }).map((company) => ({
      ...company,
      usage: {
        ...company.usage,
        topRoutes30d: Object.entries(company.usage.topRoutes30d)
          .map(([route, count]) => ({ route, count }))
          .sort((a, b) => b.count - a.count)
          .slice(0, 5),
      },
    }));

    const totals = companyStats.reduce(
      (summary, company) => ({
        companies: summary.companies + 1,
        signedInCompanies: summary.signedInCompanies + (company.lastSignedInAt ? 1 : 0),
        activeSessions: summary.activeSessions + company.activeSessionCount,
        users: summary.users + company.counts.users,
        customers: summary.customers + company.counts.customers,
        technicians: summary.technicians + company.counts.technicians,
        jobs: summary.jobs + company.counts.jobs,
        estimates: summary.estimates + company.counts.estimates,
        invoices: summary.invoices + company.counts.invoices,
        apiCalls30d: summary.apiCalls30d + company.usage.apiCalls30d,
      }),
      {
        companies: 0,
        signedInCompanies: 0,
        activeSessions: 0,
        users: 0,
        customers: 0,
        technicians: 0,
        jobs: 0,
        estimates: 0,
        invoices: 0,
        apiCalls30d: 0,
      },
    );

    res.json({
      generatedAt: new Date(),
      windowDays: 30,
      totals,
      companies: companyStats,
    });
  } catch (err) {
    next(err);
  }
});

router.post('/companies/:companyId/approve', async (req, res, next) => {
  try {
    const billingOverride = req.body?.billingOverride === true;

    if (req.params.companyId === 'valen-internal') {
      res.status(404).json({ error: 'Company not found' });
      return;
    }

    const company = await prisma.company.findUnique({
      where: { id: req.params.companyId },
      select: {
        id: true,
        name: true,
        stripeSubscriptionStatus: true,
        stripePlan: true,
        users: {
          where: { role: 'ADMIN', status: 'PENDING' },
          select: { id: true },
        },
      },
    });

    if (!company) {
      res.status(404).json({ error: 'Company not found' });
      return;
    }

    if (!company.users.length) {
      res.status(400).json({ error: 'No pending company admins to approve' });
      return;
    }

    if (!billingOverride && !companyBillingApprovalReady(company)) {
      res.status(402).json({ error: 'Plan payment is required before company approval' });
      return;
    }

    const approvedAt = new Date();
    if (billingOverride && !companyBillingApprovalReady(company)) {
      await prisma.company.update({
        where: { id: company.id },
        data: {
          stripePlan: 'basic',
          stripeSubscriptionStatus: 'comped',
          stripePriceId: null,
          stripeSubscriptionId: null,
          stripeCurrentPeriodEnd: null,
        },
      });
    }

    const updated = await prisma.user.updateMany({
      where: {
        companyId: company.id,
        role: 'ADMIN',
        status: 'PENDING',
      },
      data: {
        status: 'ACTIVE',
        approvedAt,
        approvedById: req.user.userId,
      },
    });

    res.json({
      success: true,
      companyId: company.id,
      approvedAdminCount: updated.count,
      approvedAt,
      billingOverride,
    });
  } catch (err) {
    next(err);
  }
});

router.post('/companies/:companyId/deny', async (req, res, next) => {
  try {
    if (req.params.companyId === 'valen-internal') {
      res.status(404).json({ error: 'Company not found' });
      return;
    }

    const company = await prisma.company.findUnique({
      where: { id: req.params.companyId },
      select: {
        id: true,
        users: {
          where: { role: 'ADMIN', status: 'PENDING' },
          select: { id: true },
        },
      },
    });

    if (!company) {
      res.status(404).json({ error: 'Company not found' });
      return;
    }

    if (!company.users.length) {
      res.status(400).json({ error: 'No pending company admins to deny' });
      return;
    }

    const updated = await prisma.user.updateMany({
      where: {
        companyId: company.id,
        role: 'ADMIN',
        status: 'PENDING',
      },
      data: {
        status: 'SUSPENDED',
      },
    });

    res.json({
      success: true,
      companyId: company.id,
      deniedAdminCount: updated.count,
      deniedAt: new Date(),
    });
  } catch (err) {
    next(err);
  }
});

router.post('/companies/:companyId/users/:userId/deny', async (req, res, next) => {
  try {
    if (req.params.companyId === 'valen-internal') {
      res.status(404).json({ error: 'Company not found' });
      return;
    }

    const user = await prisma.user.findFirst({
      where: {
        id: req.params.userId,
        companyId: req.params.companyId,
        status: 'PENDING',
      },
      select: { id: true, companyId: true, email: true },
    });

    if (!user) {
      res.status(404).json({ error: 'Pending user request not found' });
      return;
    }

    const denied = await prisma.user.update({
      where: { id: user.id },
      data: { status: 'SUSPENDED' },
      select: {
        id: true,
        companyId: true,
        email: true,
        status: true,
        updatedAt: true,
      },
    });

    res.json({
      success: true,
      user: denied,
      deniedAt: denied.updatedAt,
    });
  } catch (err) {
    next(err);
  }
});

router.delete('/companies/:companyId', async (req, res, next) => {
  try {
    if (req.params.companyId === 'valen-internal' || req.params.companyId === req.user.companyId) {
      res.status(400).json({ error: 'This company cannot be deleted' });
      return;
    }

    const company = await prisma.company.findUnique({
      where: { id: req.params.companyId },
      select: {
        id: true,
        name: true,
        _count: {
          select: {
            users: true,
            customers: true,
            technicians: true,
            jobs: true,
            estimates: true,
            invoices: true,
          },
        },
      },
    });

    if (!company) {
      res.status(404).json({ error: 'Company not found' });
      return;
    }

    await prisma.company.delete({
      where: { id: company.id },
    });

    res.json({
      success: true,
      companyId: company.id,
      companyName: company.name,
      deletedCounts: company._count,
      deletedAt: new Date(),
    });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
