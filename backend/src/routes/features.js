const express = require('express');
const { z } = require('zod');
const { prisma } = require('../lib/prisma');
const {
  featureCatalog,
  getCompanyEntitlements,
  publicEntitlement,
} = require('../lib/features');

const router = express.Router();

const entitlementSchema = z.object({
  status: z.enum(['ACTIVE', 'PAUSED', 'CANCELED', 'EXPIRED']).default('ACTIVE'),
  source: z.string().trim().max(80).default('manual'),
  startsAt: z.coerce.date().optional(),
  expiresAt: z.coerce.date().nullable().optional(),
  metadata: z.record(z.string(), z.unknown()).optional(),
});

function requireAdmin(req, res, next) {
  if (req.user?.role !== 'ADMIN') {
    res.status(403).json({ error: 'Admin access required' });
    return;
  }

  next();
}

router.get('/', async (req, res, next) => {
  try {
    const features = await getCompanyEntitlements(req.user.companyId);
    res.json({
      items: features,
      enabled: Object.fromEntries(features.map((feature) => [feature.key, feature.enabled])),
    });
  } catch (err) {
    next(err);
  }
});

router.put('/:featureKey', requireAdmin, async (req, res, next) => {
  try {
    const feature = featureCatalog[req.params.featureKey];
    if (!feature) {
      res.status(404).json({ error: 'Feature not found' });
      return;
    }

    if (feature.premium) {
      res.status(403).json({ error: 'Premium features are managed through billing' });
      return;
    }

    const data = entitlementSchema.parse(req.body || {});
    const entitlement = await prisma.companyEntitlement.upsert({
      where: {
        companyId_featureKey: {
          companyId: req.user.companyId,
          featureKey: feature.key,
        },
      },
      create: {
        companyId: req.user.companyId,
        featureKey: feature.key,
        status: data.status,
        source: data.source,
        startsAt: data.startsAt || new Date(),
        expiresAt: data.expiresAt ?? null,
        metadata: data.metadata || {},
        grantedById: req.user.userId,
      },
      update: {
        status: data.status,
        source: data.source,
        ...(data.startsAt ? { startsAt: data.startsAt } : {}),
        expiresAt: data.expiresAt ?? null,
        metadata: data.metadata || {},
        grantedById: req.user.userId,
      },
    });

    res.json({
      ...feature,
      entitlement: publicEntitlement(entitlement),
      enabled: publicEntitlement(entitlement).enabled,
    });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
