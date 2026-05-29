const { ZodError } = require('zod');
const { logger } = require('../lib/logger');

function notFound(req, res) {
  res.status(404).json({ error: 'Route not found' });
}

function errorHandler(err, req, res, next) {
  if (err instanceof ZodError) {
    return res.status(400).json({ error: 'Validation failed', details: err.issues });
  }
  if (err.message === 'Not allowed by CORS') {
    return res.status(403).json({ error: 'Origin not allowed' });
  }
  if (err.status) {
    return res.status(err.status).json({ error: err.message });
  }
  logger.error({ err, path: req.path }, 'Unhandled API error');
  return res.status(500).json({ error: 'Internal server error' });
}

module.exports = { notFound, errorHandler };
