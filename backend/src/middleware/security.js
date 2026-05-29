const crypto = require('crypto');
const helmet = require('helmet');
const cors = require('cors');
const rateLimit = require('express-rate-limit');
const { RedisStore } = require('rate-limit-redis');
const { config } = require('../lib/config');
const { redis } = require('../lib/cache');
const { logger } = require('../lib/logger');

function sha256(value) {
  return crypto.createHash('sha256').update(value).digest('hex');
}

function timingSafeEqualHex(a, b) {
  const left = Buffer.from(a, 'hex');
  const right = Buffer.from(b, 'hex');
  return left.length === right.length && crypto.timingSafeEqual(left, right);
}

function apiKeyAuth(req, res, next) {
  if (req.path === '/health') return next();
  const rawKey = req.header('x-api-key');
  if (!rawKey) return res.status(401).json({ error: 'Missing API key' });
  const incomingHash = sha256(rawKey);
  const ok = config.ALLOWED_API_KEY_HASHES.some((allowedHash) => timingSafeEqualHex(incomingHash, allowedHash));
  if (!ok) return res.status(401).json({ error: 'Invalid API key' });
  return next();
}

/*const corsMiddleware = cors({
  origin(origin, callback) {
    if (!origin || config.CORS_ORIGINS.includes(origin)) return callback(null, true);
    return callback(new Error('Not allowed by CORS'));
  },
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization', 'x-api-key'],
});
*/

const corsMiddleware = cors({
  origin(origin, callback) {
    if (!origin) return callback(null, true);

    const allowedOrigins = config.CORS_ORIGINS;

    if (allowedOrigins.includes(origin)) {
      return callback(null, true);
    }

    logger.warn({ origin }, 'Blocked by CORS');
    const error = new Error("Origin not allowed");
    error.status = 403;
    return callback(error);
  },
  methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
  allowedHeaders: [
    "Content-Type",
    "Authorization",
    "x-api-key",
    "x-document-type",
    "x-file-name",
    "x-valen-auth-action",
    "sentry-trace",
    "baggage",
  ],
  exposedHeaders: ["Content-Disposition", "X-Invoice-Pdf-Record"],
  credentials: true,
});

function redisRateLimitStore(prefix) {
  if (!redis) return undefined;

  return new RedisStore({
    prefix,
    sendCommand: (...args) => redis.call(...args),
  });
}

const limiter = rateLimit({
  store: redisRateLimitStore('rate-limit:global:'),
  windowMs: config.RATE_LIMIT_WINDOW_MS,
  limit: config.RATE_LIMIT_MAX,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  message: { error: 'Too many requests. Please slow down and try again shortly.' },
  skip: (req) => ['/health', '/health/ready', '/api/quickbooks/webhook'].includes(req.path),
});

const quickBooksWebhookLimiter = rateLimit({
  store: redisRateLimitStore('rate-limit:quickbooks-webhook:'),
  windowMs: 5 * 60 * 1000,
  limit: 500,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  message: { error: 'Too many QuickBooks webhook requests. Please retry shortly.' },
});

const authIpLimiter = rateLimit({
  store: redisRateLimitStore('rate-limit:auth-ip:'),
  windowMs: 15 * 60 * 1000,
  limit: 30,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  message: { error: 'Too many auth attempts. Please wait and try again.' },
});

const authAccountLimiter = rateLimit({
  store: redisRateLimitStore('rate-limit:auth-account:'),
  windowMs: 15 * 60 * 1000,
  limit: 8,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  keyGenerator(req) {
    const ipKey = rateLimit.ipKeyGenerator(req.ip);
    const emailKey = String(req.body?.email || '').trim().toLowerCase();
    return emailKey ? `${ipKey}:${emailKey}` : ipKey;
  },
  message: { error: 'Too many auth attempts for this account. Please wait and try again.' },
});

module.exports = {
  helmetMiddleware: helmet(),
  corsMiddleware,
  limiter,
  quickBooksWebhookLimiter,
  authRateLimiters: [authIpLimiter, authAccountLimiter],
  apiKeyAuth,
};
