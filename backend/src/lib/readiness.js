const fs = require('fs');
const path = require('path');
const { config } = require('./config');
const { prisma } = require('./prisma');
const { redis } = require('./cache');
const { appEmailProvider } = require('./mailer');

const checkTimeoutMs = 1500;

function withTimeout(promise, label, timeoutMs = checkTimeoutMs) {
  let timeout;
  const timer = new Promise((_, reject) => {
    timeout = setTimeout(() => {
      const error = new Error(`${label} timed out`);
      error.code = 'CHECK_TIMEOUT';
      reject(error);
    }, timeoutMs);
  });

  return Promise.race([promise, timer]).finally(() => clearTimeout(timeout));
}

function publicError(error) {
  if (error?.code === 'CHECK_TIMEOUT') return error.message;
  if (error?.code) return error.code;
  return error?.message || 'unavailable';
}

function configuredStatus(requiredNames) {
  const missing = requiredNames.filter((name) => !String(config[name] || '').trim());
  return {
    configured: missing.length === 0,
    missing,
  };
}

async function checkDatabase() {
  try {
    await withTimeout(prisma.$queryRaw`SELECT 1`, 'database check');
    return { status: 'ok' };
  } catch (error) {
    return { status: 'error', error: publicError(error) };
  }
}

function migrationDirectories() {
  const migrationsDir = path.resolve(__dirname, '../../prisma/migrations');
  try {
    return fs.readdirSync(migrationsDir, { withFileTypes: true })
      .filter((entry) => entry.isDirectory())
      .map((entry) => entry.name)
      .sort();
  } catch {
    return [];
  }
}

async function checkMigrations() {
  const expected = migrationDirectories();

  if (!expected.length) {
    return {
      status: 'unknown',
      expected: 0,
      applied: 0,
      pending: [],
      note: 'No migration directories found in deployment artifact',
    };
  }

  try {
    const rows = await withTimeout(
      prisma.$queryRaw`
        SELECT migration_name, finished_at, rolled_back_at
        FROM "_prisma_migrations"
      `,
      'migration check',
    );
    const applied = new Set(
      rows
        .filter((row) => row.finished_at && !row.rolled_back_at)
        .map((row) => row.migration_name),
    );
    const pending = expected.filter((name) => !applied.has(name));

    return {
      status: pending.length ? 'pending' : 'ok',
      expected: expected.length,
      applied: applied.size,
      pending,
    };
  } catch (error) {
    return {
      status: 'error',
      expected: expected.length,
      applied: 0,
      pending: expected,
      error: publicError(error),
    };
  }
}

async function checkRedis() {
  if (!config.REDIS_URL) {
    return {
      status: config.NODE_ENV === 'production' ? 'missing' : 'disabled',
      configured: false,
    };
  }

  if (!redis) {
    return { status: 'error', configured: true, error: 'Redis client unavailable' };
  }

  try {
    const pong = await withTimeout(redis.ping(), 'redis check');
    return { status: pong === 'PONG' ? 'ok' : 'error', configured: true };
  } catch (error) {
    return { status: 'error', configured: true, error: publicError(error) };
  }
}

function checkSecurityConfig() {
  const issues = [];

  if (config.NODE_ENV === 'production') {
    if (!config.FRONTEND_APP_URL) issues.push('FRONTEND_APP_URL is required');
    if (!config.CORS_ORIGINS.length) issues.push('CORS_ORIGINS is required');
    if (config.FRONTEND_APP_URL && !config.CORS_ORIGINS.includes(config.FRONTEND_APP_URL)) {
      issues.push('CORS_ORIGINS must include FRONTEND_APP_URL');
    }
    if (!config.REFRESH_COOKIE_SECURE) issues.push('REFRESH_COOKIE_SECURE must be true');
    if (!config.REFRESH_COOKIE_SAMESITE_NONE) issues.push('REFRESH_COOKIE_SAMESITE_NONE must be true');
  }

  return {
    status: issues.length ? 'error' : 'ok',
    nodeEnv: config.NODE_ENV,
    frontendAppUrlConfigured: Boolean(config.FRONTEND_APP_URL),
    corsOriginCount: config.CORS_ORIGINS.length,
    refreshCookieSecure: config.REFRESH_COOKIE_SECURE,
    refreshCookieSameSite: config.REFRESH_COOKIE_SAMESITE_NONE ? 'none' : 'lax',
    issues,
  };
}

function checkQuickBooksConfig() {
  const required = configuredStatus([
    'QUICKBOOKS_CLIENT_ID',
    'QUICKBOOKS_CLIENT_SECRET',
    'QUICKBOOKS_REDIRECT_URI',
    'QUICKBOOKS_WEBHOOK_VERIFIER_TOKEN',
  ]);

  return {
    status: required.configured ? 'configured' : 'missing',
    environment: config.QUICKBOOKS_ENVIRONMENT,
    mockMode: config.QUICKBOOKS_MOCK_MODE,
    missing: required.missing,
  };
}

function checkStorageConfig() {
  const required = configuredStatus([
    'SUPABASE_STORAGE_BUCKET',
    'SUPABASE_STORAGE_REGION',
    'SUPABASE_STORAGE_ENDPOINT',
    'SUPABASE_STORAGE_ACCESS_KEY_ID',
    'SUPABASE_STORAGE_SECRET_ACCESS_KEY',
  ]);

  return {
    status: required.configured ? 'configured' : 'missing',
    missing: required.missing,
  };
}

function checkEmailConfig() {
  const provider = appEmailProvider();
  return {
    status: provider === 'none' ? 'missing' : 'configured',
    provider,
    missing: provider === 'none'
      ? ['RESEND_API_KEY and RESEND_FROM, or SMTP_HOST, SMTP_USER, SMTP_PASS, SMTP_FROM']
      : [],
  };
}

function checkBillingConfig() {
  const required = configuredStatus([
    'STRIPE_SECRET_KEY',
    'STRIPE_WEBHOOK_SECRET',
    'STRIPE_BASIC_PRICE_ID',
    'STRIPE_PRO_PRICE_ID',
  ]);

  return {
    status: required.configured ? 'configured' : 'missing',
    missing: required.missing,
  };
}

async function readinessReport() {
  const [database, migrations, redisStatus] = await Promise.all([
    checkDatabase(),
    checkMigrations(),
    checkRedis(),
  ]);
  const security = checkSecurityConfig();
  const quickBooks = checkQuickBooksConfig();
  const storage = checkStorageConfig();
  const email = checkEmailConfig();
  const billing = checkBillingConfig();

  const criticalChecks = {
    database,
    migrations,
    redis: redisStatus,
    security,
  };
  const criticalIssues = Object.entries(criticalChecks)
    .filter(([, check]) => ['error', 'pending'].includes(check.status))
    .map(([name]) => name);

  if (config.NODE_ENV === 'production' && redisStatus.status === 'missing') {
    criticalIssues.push('redis');
  }

  const warnings = [];
  if (quickBooks.status !== 'configured') warnings.push('quickbooks');
  if (storage.status !== 'configured') warnings.push('storage');
  if (email.status !== 'configured') warnings.push('email');
  if (billing.status !== 'configured') warnings.push('billing');

  return {
    ok: criticalIssues.length === 0,
    status: criticalIssues.length ? 'unready' : warnings.length ? 'degraded' : 'ok',
    generatedAt: new Date().toISOString(),
    uptime: process.uptime(),
    checks: {
      database,
      migrations,
      redis: redisStatus,
      security,
      quickBooks,
      storage,
      email,
      billing,
    },
    criticalIssues,
    warnings,
  };
}

module.exports = {
  _test: {
    checkEmailConfig,
    checkBillingConfig,
    checkQuickBooksConfig,
    checkSecurityConfig,
    checkStorageConfig,
    configuredStatus,
    migrationDirectories,
  },
  readinessReport,
};
