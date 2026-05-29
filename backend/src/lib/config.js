require('dotenv').config();
const { z } = require('zod');

const booleanFromEnv = z.preprocess((value) => {
  if (typeof value === 'boolean') return value;
  if (typeof value !== 'string') return value;

  const normalized = value.trim().toLowerCase();
  if (['true', '1', 'yes', 'on'].includes(normalized)) return true;
  if (['false', '0', 'no', 'off', ''].includes(normalized)) return false;
  return value;
}, z.boolean());

const sampleRateFromEnv = z.preprocess((value) => {
  if (typeof value === 'string' && value.trim() === '') return undefined;
  return value;
}, z.coerce.number().min(0).max(1));

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(4000),
  INDUSTRY_KEY: z.string().optional().default('plumbing'),
  APP_NAME: z.string().optional().default('Valen Apps Plumbing'),
  CUSTOMER_LABEL: z.string().optional().default('Customer'),
  JOB_LABEL: z.string().optional().default('Job'),
  TECHNICIAN_LABEL: z.string().optional().default('Technician'),
  ESTIMATE_DEFAULT_NAME: z.string().optional().default('Plumbing Estimate'),
  SERVICE_ITEM_NAME: z.string().optional().default('Plumbing Service'),
  DATABASE_URL: z.string().min(1, 'DATABASE_URL is required'),
  JWT_SECRET: z.string().min(32, 'JWT_SECRET must be at least 32 characters'),
  CORS_ORIGINS: z.string().default('http://localhost:5173'),
  ALLOWED_API_KEY_HASHES: z.string().min(1, 'At least one API key hash is required'),
  REDIS_URL: z.string().optional().default(''),
  CACHE_TTL_SECONDS: z.coerce.number().int().positive().default(60),
  RATE_LIMIT_WINDOW_MS: z.coerce.number().int().positive().default(15 * 60 * 1000),
  RATE_LIMIT_MAX: z.coerce.number().int().positive().default(120),
  REQUEST_BODY_LIMIT: z.string().default('2mb'),
  SENTRY_DSN: z.string().optional().default(''),
  SENTRY_ENVIRONMENT: z.string().optional().default(''),
  SENTRY_TRACES_SAMPLE_RATE: sampleRateFromEnv.default(0.01),
  STRIPE_SECRET_KEY: z.string().optional().default(''),
  STRIPE_WEBHOOK_SECRET: z.string().optional().default(''),
  STRIPE_BASIC_PRICE_ID: z.string().optional().default(''),
  STRIPE_PRO_PRICE_ID: z.string().optional().default(''),
  STRIPE_SUCCESS_URL: z.string().optional().default(''),
  STRIPE_CANCEL_URL: z.string().optional().default(''),
  STRIPE_BILLING_PORTAL_RETURN_URL: z.string().optional().default(''),
  REFRESH_COOKIE_NAME: z.string().optional().default('plumbing_refresh_token'),
  REFRESH_COOKIE_SECURE: booleanFromEnv.default(true),
  REFRESH_COOKIE_SAMESITE_NONE: booleanFromEnv.default(true),
  SMTP_HOST: z.string().optional().default(''),
  SMTP_PORT: z.coerce.number().int().positive().default(587),
  SMTP_SECURE: booleanFromEnv.default(false),
  SMTP_USER: z.string().optional().default(''),
  SMTP_PASS: z.string().optional().default(''),
  SMTP_FROM: z.string().optional().default(''),
  SMTP_SETTINGS_ENCRYPTION_KEY: z.string().optional().default(''),
  RESEND_API_KEY: z.string().optional().default(''),
  RESEND_FROM: z.string().optional().default(''),
  SUPER_ADMIN_EMAIL: z.string().optional().default(''),
  SUPER_ADMIN_NOTIFICATION_EMAILS: z.string().optional().default(''),
  SUPER_ADMIN_NOTIFICATION_TEXT_NUMBERS: z.string().optional().default(''),
  TWILIO_ACCOUNT_SID: z.string().optional().default(''),
  TWILIO_AUTH_TOKEN: z.string().optional().default(''),
  TWILIO_FROM_NUMBER: z.string().optional().default(''),
  FRONTEND_APP_URL: z.string().optional().default('http://localhost:5173'),
  QUICKBOOKS_CLIENT_ID: z.string().optional().default(''),
  QUICKBOOKS_CLIENT_SECRET: z.string().optional().default(''),
  QUICKBOOKS_REDIRECT_URI: z.string().optional().default('http://localhost:4000/api/quickbooks/callback'),
  QUICKBOOKS_ENVIRONMENT: z.enum(['sandbox', 'production']).default('sandbox'),
  QUICKBOOKS_MOCK_MODE: booleanFromEnv.default(false),
  QUICKBOOKS_WEBHOOK_VERIFIER_TOKEN: z.string().optional().default(''),
  GOOGLE_MAPS_API_KEY: z.string().optional().default(''),
  GOOGLE_ROUTES_API_KEY: z.string().optional().default(''),
  SUPABASE_STORAGE_BUCKET: z.string().optional().default(''),
  SUPABASE_STORAGE_REGION: z.string().optional().default(''),
  SUPABASE_STORAGE_ENDPOINT: z.string().optional().default(''),
  SUPABASE_STORAGE_ACCESS_KEY_ID: z.string().optional().default(''),
  SUPABASE_STORAGE_SECRET_ACCESS_KEY: z.string().optional().default(''),
});

const config = envSchema.parse(process.env);

function normalizeOrigin(value) {
  const trimmed = String(value || '').trim();
  if (!trimmed) return '';

  const hasWebProtocol = /^https?:\/\//i.test(trimmed);
  const defaultProtocol =
    trimmed.startsWith('localhost') ||
    trimmed.startsWith('127.0.0.1') ||
    trimmed.startsWith('[::1]')
      ? 'http'
      : 'https';
  const candidate = hasWebProtocol
    ? trimmed
    : `${defaultProtocol}://${trimmed.replace(/^\/+|\/+$/g, '')}`;

  try {
    return new URL(candidate).origin;
  } catch {
    return '';
  }
}

config.CORS_ORIGINS = config.CORS_ORIGINS
  .split(',')
  .map(normalizeOrigin)
  .filter(Boolean);
config.ALLOWED_API_KEY_HASHES = config.ALLOWED_API_KEY_HASHES.split(',').map((x) => x.trim()).filter(Boolean);
config.FRONTEND_APP_URL = normalizeOrigin(config.FRONTEND_APP_URL);

function isLocalOrigin(origin) {
  try {
    const { hostname } = new URL(origin);
    return ['localhost', '127.0.0.1', '::1'].includes(hostname.toLowerCase()) ||
      hostname.toLowerCase().endsWith('.localhost');
  } catch {
    return true;
  }
}

function assertProductionSecurityConfig() {
  if (config.NODE_ENV !== 'production') return;

  if (!config.FRONTEND_APP_URL) {
    throw new Error('Production requires FRONTEND_APP_URL');
  }

  if (!config.CORS_ORIGINS.length) {
    throw new Error('Production requires at least one CORS_ORIGINS entry');
  }

  if (!config.CORS_ORIGINS.includes(config.FRONTEND_APP_URL)) {
    throw new Error('Production CORS_ORIGINS must include FRONTEND_APP_URL');
  }

  const insecureOrigins = [config.FRONTEND_APP_URL, ...config.CORS_ORIGINS].filter((origin) => {
    try {
      const url = new URL(origin);
      return url.protocol !== 'https:' || isLocalOrigin(origin);
    } catch {
      return true;
    }
  });

  if (insecureOrigins.length) {
    throw new Error(
      `Production frontend/CORS origins must be public HTTPS origins: ${insecureOrigins.join(', ')}`,
    );
  }

  if (!config.REFRESH_COOKIE_SECURE || !config.REFRESH_COOKIE_SAMESITE_NONE) {
    throw new Error(
      'Production cross-site auth requires REFRESH_COOKIE_SECURE=true and REFRESH_COOKIE_SAMESITE_NONE=true',
    );
  }

  if (!String(process.env.QUICKBOOKS_ENVIRONMENT || '').trim()) {
    throw new Error(
      'Production requires QUICKBOOKS_ENVIRONMENT to be set explicitly to sandbox or production',
    );
  }
}

function assertQuickBooksProductionConfig() {
  if (config.QUICKBOOKS_ENVIRONMENT !== 'production') return;

  const missing = [
    ['QUICKBOOKS_CLIENT_ID', config.QUICKBOOKS_CLIENT_ID],
    ['QUICKBOOKS_CLIENT_SECRET', config.QUICKBOOKS_CLIENT_SECRET],
    ['QUICKBOOKS_REDIRECT_URI', config.QUICKBOOKS_REDIRECT_URI],
    ['QUICKBOOKS_WEBHOOK_VERIFIER_TOKEN', config.QUICKBOOKS_WEBHOOK_VERIFIER_TOKEN],
    ['SMTP_SETTINGS_ENCRYPTION_KEY', config.SMTP_SETTINGS_ENCRYPTION_KEY],
  ].filter(([, value]) => !String(value || '').trim());

  if (missing.length) {
    throw new Error(
      `QuickBooks production mode requires ${missing.map(([name]) => name).join(', ')}`,
    );
  }

  if (config.QUICKBOOKS_MOCK_MODE) {
    throw new Error('QuickBooks production mode cannot run with QUICKBOOKS_MOCK_MODE=true');
  }

  let redirectUrl;
  try {
    redirectUrl = new URL(config.QUICKBOOKS_REDIRECT_URI);
  } catch {
    throw new Error('QuickBooks production mode requires a valid QUICKBOOKS_REDIRECT_URI');
  }

  const host = redirectUrl.hostname.toLowerCase();
  const sandboxStyleHosts = [
    'localhost',
    '127.0.0.1',
    '::1',
  ];
  const sandboxStyleHostSuffixes = [
    '.localhost',
    '.ngrok.io',
    '.ngrok-free.app',
    '.ngrok-free.dev',
    '.trycloudflare.com',
    '.loca.lt',
  ];
  const isSandboxStyleHost =
    sandboxStyleHosts.includes(host) ||
    sandboxStyleHostSuffixes.some((suffix) => host.endsWith(suffix));

  if (redirectUrl.protocol !== 'https:' || isSandboxStyleHost) {
    throw new Error(
      'QuickBooks production mode requires an HTTPS public redirect URI, not a local or tunnel URL',
    );
  }
}

assertProductionSecurityConfig();
assertQuickBooksProductionConfig();

module.exports = { config };
