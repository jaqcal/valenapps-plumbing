const crypto = require('crypto');
const { config } = require('./config');

function encryptionKey() {
  if (!config.SMTP_SETTINGS_ENCRYPTION_KEY) {
    const error = new Error('SMTP settings encryption key is not configured');
    error.status = 501;
    throw error;
  }

  return crypto
    .createHash('sha256')
    .update(config.SMTP_SETTINGS_ENCRYPTION_KEY)
    .digest();
}

function encryptSecret(value) {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', encryptionKey(), iv);
  const encrypted = Buffer.concat([
    cipher.update(String(value), 'utf8'),
    cipher.final(),
  ]);
  const tag = cipher.getAuthTag();

  return [
    'v1',
    iv.toString('base64'),
    tag.toString('base64'),
    encrypted.toString('base64'),
  ].join(':');
}

function decryptSecret(value) {
  const [version, iv, tag, encrypted] = String(value || '').split(':');
  if (version !== 'v1' || !iv || !tag || !encrypted) {
    const error = new Error('Encrypted secret is invalid');
    error.status = 500;
    throw error;
  }

  const decipher = crypto.createDecipheriv(
    'aes-256-gcm',
    encryptionKey(),
    Buffer.from(iv, 'base64'),
  );
  decipher.setAuthTag(Buffer.from(tag, 'base64'));

  return Buffer.concat([
    decipher.update(Buffer.from(encrypted, 'base64')),
    decipher.final(),
  ]).toString('utf8');
}

module.exports = { encryptSecret, decryptSecret };
