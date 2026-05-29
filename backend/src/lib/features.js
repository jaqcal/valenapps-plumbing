const { prisma } = require('./prisma');

const featureCatalog = Object.freeze({
  quickbooks: Object.freeze({
    key: 'quickbooks',
    name: 'QuickBooks Online',
    category: 'Accounting',
    premium: true,
    description: 'Connect invoices, customers, and payment status with QuickBooks Online.',
  }),
  refrigerant_tracking: Object.freeze({
    key: 'refrigerant_tracking',
    name: 'Backflow Compliance',
    category: 'Compliance',
    premium: true,
    description: 'Track backflow assemblies, tests, repairs, documents, and compliance records.',
  }),
});

function entitlementIsActive(entitlement, now = new Date()) {
  if (!entitlement || entitlement.status !== 'ACTIVE') return false;
  if (entitlement.startsAt && entitlement.startsAt > now) return false;
  if (entitlement.expiresAt && entitlement.expiresAt <= now) return false;
  return true;
}

function publicEntitlement(entitlement) {
  if (!entitlement) return null;

  return {
    id: entitlement.id,
    featureKey: entitlement.featureKey,
    status: entitlement.status,
    source: entitlement.source,
    startsAt: entitlement.startsAt,
    expiresAt: entitlement.expiresAt,
    enabled: entitlementIsActive(entitlement),
    metadata: entitlement.metadata || {},
    updatedAt: entitlement.updatedAt,
  };
}

async function getCompanyEntitlements(companyId) {
  const entitlements = await prisma.companyEntitlement.findMany({
    where: { companyId },
    orderBy: [{ featureKey: 'asc' }],
  });
  const byKey = Object.fromEntries(
    entitlements.map((entitlement) => [entitlement.featureKey, publicEntitlement(entitlement)]),
  );

  return Object.values(featureCatalog).map((feature) => ({
    ...feature,
    entitlement: byKey[feature.key] || null,
    enabled: entitlementIsActive(byKey[feature.key]),
  }));
}

async function getCompanyFeatureSummary(companyId) {
  const features = await getCompanyEntitlements(companyId);
  return {
    features,
    enabled: Object.fromEntries(features.map((feature) => [feature.key, feature.enabled])),
  };
}

async function companyHasFeature(companyId, featureKey) {
  const entitlement = await prisma.companyEntitlement.findUnique({
    where: { companyId_featureKey: { companyId, featureKey } },
  });

  return entitlementIsActive(entitlement);
}

module.exports = {
  featureCatalog,
  entitlementIsActive,
  publicEntitlement,
  getCompanyEntitlements,
  getCompanyFeatureSummary,
  companyHasFeature,
};
