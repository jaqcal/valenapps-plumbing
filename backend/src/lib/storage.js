const { randomUUID } = require('crypto');
const { S3Client, DeleteObjectCommand, GetObjectCommand, PutObjectCommand } = require('@aws-sdk/client-s3');
const { getSignedUrl } = require('@aws-sdk/s3-request-presigner');
const { config } = require('./config');

let s3Client;

function requireStorageConfig() {
  const missing = [
    ['SUPABASE_STORAGE_BUCKET', config.SUPABASE_STORAGE_BUCKET],
    ['SUPABASE_STORAGE_REGION', config.SUPABASE_STORAGE_REGION],
    ['SUPABASE_STORAGE_ENDPOINT', config.SUPABASE_STORAGE_ENDPOINT],
    ['SUPABASE_STORAGE_ACCESS_KEY_ID', config.SUPABASE_STORAGE_ACCESS_KEY_ID],
    ['SUPABASE_STORAGE_SECRET_ACCESS_KEY', config.SUPABASE_STORAGE_SECRET_ACCESS_KEY],
  ].filter(([, value]) => !String(value || '').trim());

  if (missing.length) {
    const error = new Error(`Storage is not configured: ${missing.map(([name]) => name).join(', ')}`);
    error.status = 503;
    throw error;
  }
}

function storageClient() {
  requireStorageConfig();

  if (!s3Client) {
    s3Client = new S3Client({
      region: config.SUPABASE_STORAGE_REGION,
      endpoint: config.SUPABASE_STORAGE_ENDPOINT,
      forcePathStyle: true,
      credentials: {
        accessKeyId: config.SUPABASE_STORAGE_ACCESS_KEY_ID,
        secretAccessKey: config.SUPABASE_STORAGE_SECRET_ACCESS_KEY,
      },
    });
  }

  return s3Client;
}

function safeStorageFileName(fileName) {
  const cleaned = String(fileName || '')
    .trim()
    .replace(/[/\\]/g, '-')
    .replace(/[^\w.\- ]+/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .slice(0, 160);

  return cleaned || 'attachment';
}

function refrigerantAttachmentStorageKey({ companyId, eventId, fileName }) {
  return [
    'companies',
    companyId,
    'refrigerant-events',
    eventId,
    `${randomUUID()}-${safeStorageFileName(fileName)}`,
  ].join('/');
}

function jobAttachmentStorageKey({ companyId, jobId, fileName }) {
  return [
    'companies',
    companyId,
    'jobs',
    jobId,
    'photos',
    `${randomUUID()}-${safeStorageFileName(fileName)}`,
  ].join('/');
}

function technicianCertificationStorageKey({ companyId, technicianId, fileName }) {
  return [
    'companies',
    companyId,
    'technicians',
    technicianId,
    'certifications',
    `${randomUUID()}-${safeStorageFileName(fileName)}`,
  ].join('/');
}

function assertStorageKeyPrefix(storageKey, prefix, message = 'Storage key is outside the allowed scope') {
  if (!storageKey) return;

  const normalizedKey = String(storageKey).replace(/\\/g, '/');
  const normalizedPrefix = String(prefix).replace(/\\/g, '/');

  if (!normalizedKey.startsWith(normalizedPrefix)) {
    const error = new Error(message);
    error.status = 403;
    throw error;
  }
}

async function signedPutUrl({ key, mimeType, expiresIn = 300 }) {
  const command = new PutObjectCommand({
    Bucket: config.SUPABASE_STORAGE_BUCKET,
    Key: key,
    ContentType: mimeType || 'application/octet-stream',
  });

  return getSignedUrl(storageClient(), command, { expiresIn });
}

async function signedGetUrl({ key, expiresIn = 300 }) {
  const command = new GetObjectCommand({
    Bucket: config.SUPABASE_STORAGE_BUCKET,
    Key: key,
  });

  return getSignedUrl(storageClient(), command, { expiresIn });
}

async function putObject({ key, body, mimeType }) {
  const command = new PutObjectCommand({
    Bucket: config.SUPABASE_STORAGE_BUCKET,
    Key: key,
    Body: body,
    ContentType: mimeType || 'application/octet-stream',
  });

  return storageClient().send(command);
}

async function deleteObject({ key }) {
  const command = new DeleteObjectCommand({
    Bucket: config.SUPABASE_STORAGE_BUCKET,
    Key: key,
  });

  return storageClient().send(command);
}

module.exports = {
  deleteObject,
  assertStorageKeyPrefix,
  jobAttachmentStorageKey,
  putObject,
  refrigerantAttachmentStorageKey,
  safeStorageFileName,
  signedGetUrl,
  signedPutUrl,
  technicianCertificationStorageKey,
};
