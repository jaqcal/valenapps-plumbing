const { featureCatalog, companyHasFeature } = require('../lib/features');

function requireFeature(featureKey) {
  return async (req, res, next) => {
    try {
      if (!featureCatalog[featureKey]) {
        res.status(500).json({ error: 'Feature is not registered' });
        return;
      }

      const enabled = await companyHasFeature(req.user.companyId, featureKey);
      if (!enabled) {
        res.status(402).json({
          code: 'FEATURE_NOT_ENABLED',
          featureKey,
          error: 'This premium feature is not enabled for your company.',
        });
        return;
      }

      next();
    } catch (err) {
      next(err);
    }
  };
}

module.exports = requireFeature;
