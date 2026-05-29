const assert = require('node:assert/strict');
const { describe, it } = require('node:test');
const pino = require('pino');
const { redactPaths } = require('../src/lib/logger');

function captureRedactedLog(payload) {
  let output = '';
  const stream = {
    write(chunk) {
      output += chunk;
    },
  };
  const logger = pino({
    redact: {
      paths: redactPaths,
      censor: '[Redacted]',
    },
  }, stream);

  logger.info(payload, 'redaction test');
  return JSON.parse(output);
}

describe('logger redaction', () => {
  it('redacts request headers and common token fields', () => {
    const log = captureRedactedLog({
      req: {
        headers: {
          authorization: 'Bearer access-token',
          cookie: 'service_refresh_token=refresh-token',
          'x-api-key': 'raw-api-key',
          'intuit-signature': 'quickbooks-signature',
        },
        body: {
          password: 'request-password',
          smtpPassword: 'request-smtp-password',
          twoFactorCode: '123456',
          inviteToken: 'invite-token',
        },
      },
      res: {
        headers: {
          'set-cookie': ['service_refresh_token=refresh-token'],
        },
      },
      token: 'response-token',
      access_token: 'quickbooks-access-token',
      refresh_token: 'quickbooks-refresh-token',
      encryptedAccessToken: 'encrypted-quickbooks-access-token',
      encryptedRefreshToken: 'encrypted-quickbooks-refresh-token',
      tokenResponse: {
        access_token: 'quickbooks-token-response-access',
        refresh_token: 'quickbooks-token-response-refresh',
      },
      password: 'plain-password',
      smtpPassword: 'smtp-password',
      data: {
        password: 'nested-password',
        smtpPassword: 'nested-smtp-password',
      },
      err: {
        config: {
          headers: {
            Authorization: 'Bearer outbound-token',
            authorization: 'Bearer lowercase-outbound-token',
          },
        },
        response: {
          config: {
            headers: {
              Authorization: 'Bearer response-token',
              authorization: 'Bearer lowercase-response-token',
            },
          },
        },
      },
      safe: 'visible',
    });

    assert.equal(log.req.headers.authorization, '[Redacted]');
    assert.equal(log.req.headers.cookie, '[Redacted]');
    assert.equal(log.req.headers['x-api-key'], '[Redacted]');
    assert.equal(log.req.headers['intuit-signature'], '[Redacted]');
    assert.equal(log.req.body.password, '[Redacted]');
    assert.equal(log.req.body.smtpPassword, '[Redacted]');
    assert.equal(log.req.body.twoFactorCode, '[Redacted]');
    assert.equal(log.req.body.inviteToken, '[Redacted]');
    assert.equal(log.res.headers['set-cookie'], '[Redacted]');
    assert.equal(log.token, '[Redacted]');
    assert.equal(log.access_token, '[Redacted]');
    assert.equal(log.refresh_token, '[Redacted]');
    assert.equal(log.encryptedAccessToken, '[Redacted]');
    assert.equal(log.encryptedRefreshToken, '[Redacted]');
    assert.equal(log.tokenResponse.access_token, '[Redacted]');
    assert.equal(log.tokenResponse.refresh_token, '[Redacted]');
    assert.equal(log.password, '[Redacted]');
    assert.equal(log.smtpPassword, '[Redacted]');
    assert.equal(log.data.password, '[Redacted]');
    assert.equal(log.data.smtpPassword, '[Redacted]');
    assert.equal(log.err.config.headers.Authorization, '[Redacted]');
    assert.equal(log.err.config.headers.authorization, '[Redacted]');
    assert.equal(log.err.response.config.headers.Authorization, '[Redacted]');
    assert.equal(log.err.response.config.headers.authorization, '[Redacted]');
    assert.equal(log.safe, 'visible');
  });
});
