import * as Sentry from '@sentry/react'

const dsn = import.meta.env.VITE_SENTRY_DSN || ''
const apiBaseUrl = import.meta.env.VITE_API_BASE_URL || ''
const tracesSampleRate = Number.parseFloat(import.meta.env.VITE_SENTRY_TRACES_SAMPLE_RATE || '0.01')
const sentryEnabled = Boolean(dsn)

function apiTraceTarget() {
  try {
    return new URL(apiBaseUrl).origin
  } catch {
    return null
  }
}

function redactSensitiveData(value, seen = new WeakSet()) {
  if (!value || typeof value !== 'object') return value
  if (seen.has(value)) return value
  seen.add(value)

  for (const [key, item] of Object.entries(value)) {
    if (/authorization|cookie|password|secret|token|api[-_]?key|dsn|signature/i.test(key)) {
      value[key] = '[Redacted]'
    } else if (item && typeof item === 'object') {
      redactSensitiveData(item, seen)
    }
  }

  return value
}

if (sentryEnabled) {
  const traceTargets = [/^\//]
  const apiOrigin = apiTraceTarget()

  if (apiOrigin) {
    traceTargets.push(apiOrigin)
  }

  Sentry.init({
    dsn,
    environment: import.meta.env.VITE_SENTRY_ENVIRONMENT || import.meta.env.MODE,
    tracesSampleRate: Number.isFinite(tracesSampleRate) ? tracesSampleRate : 0.01,
    sendDefaultPii: false,
    integrations: [
      Sentry.browserTracingIntegration(),
    ],
    tracePropagationTargets: traceTargets,
    beforeSend(event) {
      return redactSensitiveData(event)
    },
  })
}

export { Sentry, sentryEnabled }
