const Sentry = require('@sentry/node');
const { config } = require('./src/lib/config');

const sensitiveKeyPattern = /authorization|cookie|password|secret|token|api[-_]?key|dsn|signature|smtp_pass|client_secret/i;
const sentryEnabled = Boolean(config.SENTRY_DSN);

function redactSensitiveData(value, seen = new WeakSet()) {
  if (!value || typeof value !== 'object') return value;
  if (seen.has(value)) return value;
  seen.add(value);

  for (const [key, item] of Object.entries(value)) {
    if (sensitiveKeyPattern.test(key)) {
      value[key] = '[Redacted]';
    } else if (item && typeof item === 'object') {
      redactSensitiveData(item, seen);
    }
  }

  return value;
}

if (sentryEnabled) {
  Sentry.init({
    dsn: config.SENTRY_DSN,
    environment: config.SENTRY_ENVIRONMENT || config.NODE_ENV,
    tracesSampleRate: config.SENTRY_TRACES_SAMPLE_RATE,
    sendDefaultPii: false,
    beforeSend(event) {
      return redactSensitiveData(event);
    },
  });
}

function setupExpressErrorHandler(app) {
  if (!sentryEnabled) return;
  Sentry.setupExpressErrorHandler(app);
}

function captureException(error, context = {}) {
  if (!sentryEnabled) return;
  Sentry.captureException(error, {
    extra: redactSensitiveData({ ...context }),
  });
}

module.exports = {
  Sentry,
  captureException,
  sentryEnabled,
  setupExpressErrorHandler,
};
