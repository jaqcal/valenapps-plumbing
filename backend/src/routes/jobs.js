const express = require('express');
const { z } = require('zod');
const { prisma } = require('../lib/prisma');
const { deleteCacheByPrefix } = require('../lib/cache');
const {
  assertStorageKeyPrefix,
  deleteObject,
  jobAttachmentStorageKey,
  putObject,
  signedGetUrl,
  signedPutUrl,
} = require('../lib/storage');

const router = express.Router();
const closeoutChecklistItems = [
  'Before/After photos taken',
  'Notes entered (problem, fix, observations)',
  'Parts/materials used logged',
  'Time on job recorded',
  'Customer signature captured',
];
const nullableDate = z
  .preprocess(
    (value) => (value === '' || value === undefined ? null : value),
    z.coerce.date().nullable(),
  )
  .optional();

const jobSchema = z.object({
  customerId: z.string().uuid().optional().nullable(),
  customerName: z.string().trim().min(1).max(120),
  type: z.string().trim().min(1).max(160),
  status: z.string().trim().max(60).default('Scheduled'),
  priority: z.string().trim().max(40).default('Normal'),
  tech: z.string().trim().max(120).optional().nullable(),
  assignedUserId: z.string().uuid().optional().nullable(),
  window: z.string().trim().max(80).optional().nullable(),
  scheduledStart: nullableDate,
  scheduledEnd: nullableDate,
  address: z.string().trim().max(240).optional().nullable(),
  revenue: z.string().trim().max(40).default('$0'),
  missing: z.array(z.string().max(80)).default(closeoutChecklistItems),
  dispatchOrder: z.number().int().min(0).optional().nullable(),
  closeoutNotes: z.string().trim().max(2000).optional().nullable(),
  closeoutParts: z.string().trim().max(2000).optional().nullable(),
  closeoutTime: z.string().trim().max(120).optional().nullable(),
});
const jobUpdateSchema = z.object({
  customerId: z.string().uuid().optional().nullable(),
  customerName: z.string().trim().min(1).max(120).optional(),
  type: z.string().trim().min(1).max(160).optional(),
  status: z.string().trim().max(60).optional(),
  priority: z.string().trim().max(40).optional(),
  tech: z.string().trim().max(120).optional().nullable(),
  assignedUserId: z.string().uuid().optional().nullable(),
  window: z.string().trim().max(80).optional().nullable(),
  scheduledStart: nullableDate,
  scheduledEnd: nullableDate,
  address: z.string().trim().max(240).optional().nullable(),
  revenue: z.string().trim().max(40).optional(),
  missing: z.array(z.string().max(80)).optional(),
  dispatchOrder: z.number().int().min(0).optional().nullable(),
  closeoutNotes: z.string().trim().max(2000).optional().nullable(),
  closeoutParts: z.string().trim().max(2000).optional().nullable(),
  closeoutTime: z.string().trim().max(120).optional().nullable(),
});
const technicianCloseoutSchema = z.object({
  status: z.enum(['Needs Review', 'Ready to Invoice']).optional(),
  missing: z.array(z.string().max(80)).optional(),
  closeoutNotes: z.string().trim().max(2000).optional().nullable(),
  closeoutParts: z.string().trim().max(2000).optional().nullable(),
  closeoutTime: z.string().trim().max(120).optional().nullable(),
});
const jobAttachmentSchema = z.object({
  fileName: z.string().trim().min(1).max(240),
  mimeType: z.string().trim().max(120).optional().nullable(),
  fileSize: z.preprocess(
    (value) => (value === '' || value === undefined ? null : value),
    z.coerce.number().int().min(0).nullable(),
  ).optional(),
  storageKey: z.string().trim().max(500).optional().nullable(),
  url: z.string().trim().max(1000).optional().nullable(),
}).refine(
  (data) => !data.mimeType || data.mimeType.startsWith('image/'),
  { path: ['mimeType'], message: 'Job pictures must be image files' },
);
const jobAttachmentUploadUrlSchema = z.object({
  fileName: z.string().trim().min(1).max(240),
  mimeType: z.string().trim().max(120).optional().nullable(),
  fileSize: z.preprocess(
    (value) => (value === '' || value === undefined ? null : value),
    z.coerce.number().int().min(0).nullable(),
  ).optional(),
}).refine(
  (data) => !data.mimeType || data.mimeType.startsWith('image/'),
  { path: ['mimeType'], message: 'Job pictures must be image files' },
);
const jobAttachmentSelect = {
  id: true,
  jobId: true,
  fileName: true,
  mimeType: true,
  fileSize: true,
  storageKey: true,
  url: true,
  uploadedByUserId: true,
  createdAt: true,
  updatedAt: true,
};
const jobPhotoUploadParser = express.raw({
  type: ['image/*', 'application/octet-stream'],
  limit: '25mb',
});
const jobInclude = {
  attachments: {
    select: jobAttachmentSelect,
    orderBy: { createdAt: 'desc' },
  },
};

async function nextPublicId(companyId) {
  const count = await prisma.job.count({ where: { companyId } });
  return `J-${1052 + count}`;
}

async function ensureCompanyCustomer(customerId, companyId) {
  if (!customerId) return;
  const customer = await prisma.customer.findFirst({
    where: { id: customerId, companyId },
    select: { id: true },
  });
  if (!customer) {
    const error = new Error('Customer not found');
    error.status = 404;
    throw error;
  }
}

async function ensureCompanyTechnician(assignedUserId, companyId) {
  if (!assignedUserId) return;
  const user = await prisma.user.findFirst({
    where: {
      id: assignedUserId,
      companyId,
      role: 'TECHNICIAN',
      status: 'ACTIVE',
    },
    select: { id: true },
  });
  if (!user) {
    const error = new Error('Assigned technician not found');
    error.status = 404;
    throw error;
  }
}

function jobWhereForUser(req, extra = {}) {
  const where = {
    companyId: req.user.companyId,
    ...extra,
  };

  if (req.user.role === 'TECHNICIAN') {
    where.assignedUserId = req.user.userId;
  }

  return where;
}

function requireJobManager(req, res, next) {
  if (['ADMIN', 'SERVICE_MANAGER', 'BOOKKEEPER'].includes(req.user?.role)) {
    next();
    return;
  }

  res.status(403).json({ error: 'Forbidden' });
}

async function ensureCompanyJob(jobId, req) {
  const job = await prisma.job.findFirst({
    where: jobWhereForUser(req, { id: jobId }),
    select: { id: true, companyId: true, assignedUserId: true },
  });

  if (!job) {
    const error = new Error('Job not found');
    error.status = 404;
    throw error;
  }

  return job;
}

function assertJobAttachmentStorageKey(storageKey, companyId, jobId) {
  assertStorageKeyPrefix(
    storageKey,
    `companies/${companyId}/jobs/${jobId}/photos/`,
    'Job attachment storage key is outside this job',
  );
}

router.get('/', async (req, res, next) => {
  try {
    const limit = Math.min(100, Math.max(1, Number(req.query.limit || 50)));
    const status = String(req.query.status || '').trim();
    const where = jobWhereForUser(req, status ? { status } : {});
    const items = await prisma.job.findMany({
      where,
      include: jobInclude,
      orderBy: { updatedAt: 'desc' },
      take: limit,
    });
    res.json({ items, limit });
  } catch (err) { next(err); }
});

router.post('/', requireJobManager, async (req, res, next) => {
  try {
    const data = jobSchema.parse(req.body);
    await ensureCompanyCustomer(data.customerId, req.user.companyId);
    await ensureCompanyTechnician(data.assignedUserId, req.user.companyId);
    const created = await prisma.job.create({
      data: { ...data, companyId: req.user.companyId, publicId: await nextPublicId(req.user.companyId) },
      include: jobInclude,
    });
    await deleteCacheByPrefix('customers:');
    res.status(201).json(created);
  } catch (err) { next(err); }
});

router.patch('/:id', async (req, res, next) => {
  try {
    const isTechnician = req.user.role === 'TECHNICIAN';
    const data = isTechnician
      ? technicianCloseoutSchema.parse(req.body)
      : jobUpdateSchema.parse(req.body);
    if (!isTechnician) {
      await ensureCompanyCustomer(data.customerId, req.user.companyId);
      await ensureCompanyTechnician(data.assignedUserId, req.user.companyId);
    }
    const updated = await prisma.job.updateMany({
      where: jobWhereForUser(req, { id: req.params.id }),
      data,
    });
    if (updated.count === 0) {
      res.status(404).json({ error: 'Job not found' });
      return;
    }
    const job = await prisma.job.findFirst({
      where: jobWhereForUser(req, { id: req.params.id }),
      include: jobInclude,
    });
    res.json(job);
  } catch (err) { next(err); }
});

router.get('/:jobId/attachments', async (req, res, next) => {
  try {
    await ensureCompanyJob(req.params.jobId, req);
    const items = await prisma.jobAttachment.findMany({
      where: {
        jobId: req.params.jobId,
        companyId: req.user.companyId,
      },
      select: jobAttachmentSelect,
      orderBy: { createdAt: 'desc' },
    });

    res.json({ items });
  } catch (err) { next(err); }
});

router.post('/:jobId/attachments', async (req, res, next) => {
  try {
    const job = await ensureCompanyJob(req.params.jobId, req);
    const data = jobAttachmentSchema.parse(req.body);
    assertJobAttachmentStorageKey(data.storageKey, job.companyId, job.id);
    const created = await prisma.jobAttachment.create({
      data: {
        ...data,
        jobId: req.params.jobId,
        companyId: req.user.companyId,
        uploadedByUserId: req.user.userId,
      },
      select: jobAttachmentSelect,
    });

    res.status(201).json(created);
  } catch (err) { next(err); }
});

router.post('/:jobId/attachments/upload', jobPhotoUploadParser, async (req, res, next) => {
  try {
    const job = await ensureCompanyJob(req.params.jobId, req);
    const fileName = decodeURIComponent(String(req.get('x-file-name') || '')).trim();
    const mimeType = String(req.get('content-type') || '').trim();
    const fileSize = req.body?.length || 0;
    const data = jobAttachmentUploadUrlSchema.parse({
      fileName,
      mimeType,
      fileSize,
    });

    if (!Buffer.isBuffer(req.body) || !req.body.length) {
      res.status(400).json({ error: 'Job photo file is required' });
      return;
    }

    const storageKey = jobAttachmentStorageKey({
      companyId: job.companyId,
      jobId: job.id,
      fileName: data.fileName,
    });

    await putObject({
      key: storageKey,
      body: req.body,
      mimeType: data.mimeType,
    });

    const created = await prisma.jobAttachment.create({
      data: {
        fileName: data.fileName,
        mimeType: data.mimeType || null,
        fileSize,
        storageKey,
        url: null,
        jobId: req.params.jobId,
        companyId: req.user.companyId,
        uploadedByUserId: req.user.userId,
      },
      select: jobAttachmentSelect,
    });

    res.status(201).json(created);
  } catch (err) { next(err); }
});

router.post('/:jobId/attachments/upload-url', async (req, res, next) => {
  try {
    const job = await ensureCompanyJob(req.params.jobId, req);
    const data = jobAttachmentUploadUrlSchema.parse(req.body);
    const storageKey = jobAttachmentStorageKey({
      companyId: job.companyId,
      jobId: job.id,
      fileName: data.fileName,
    });
    const uploadUrl = await signedPutUrl({
      key: storageKey,
      mimeType: data.mimeType,
    });

    res.json({
      uploadUrl,
      expiresIn: 300,
      method: 'PUT',
      attachment: {
        fileName: data.fileName,
        mimeType: data.mimeType || null,
        fileSize: data.fileSize || null,
        storageKey,
        url: null,
      },
    });
  } catch (err) { next(err); }
});

router.post('/:jobId/attachments/:attachmentId/download-url', async (req, res, next) => {
  try {
    await ensureCompanyJob(req.params.jobId, req);
    const attachment = await prisma.jobAttachment.findFirst({
      where: {
        id: req.params.attachmentId,
        jobId: req.params.jobId,
        companyId: req.user.companyId,
      },
      select: {
        id: true,
        storageKey: true,
        url: true,
      },
    });

    if (!attachment) {
      res.status(404).json({ error: 'Job attachment not found' });
      return;
    }

    if (!attachment.storageKey) {
      res.json({
        downloadUrl: attachment.url || null,
        expiresIn: null,
      });
      return;
    }

    assertJobAttachmentStorageKey(attachment.storageKey, req.user.companyId, req.params.jobId);
    res.json({
      downloadUrl: await signedGetUrl({ key: attachment.storageKey }),
      expiresIn: 300,
    });
  } catch (err) { next(err); }
});

router.delete('/:jobId/attachments/:attachmentId', async (req, res, next) => {
  try {
    await ensureCompanyJob(req.params.jobId, req);
    const attachment = await prisma.jobAttachment.findFirst({
      where: {
        id: req.params.attachmentId,
        jobId: req.params.jobId,
        companyId: req.user.companyId,
      },
      select: {
        id: true,
        storageKey: true,
        uploadedByUserId: true,
      },
    });

    if (!attachment) {
      res.status(404).json({ error: 'Job attachment not found' });
      return;
    }

    const canDelete = ['ADMIN', 'SERVICE_MANAGER'].includes(req.user.role) ||
      attachment.uploadedByUserId === req.user.userId;

    if (!canDelete) {
      res.status(403).json({ error: 'Forbidden' });
      return;
    }

    if (attachment.storageKey) {
      assertJobAttachmentStorageKey(attachment.storageKey, req.user.companyId, req.params.jobId);
      await deleteObject({ key: attachment.storageKey });
    }
    await prisma.jobAttachment.delete({
      where: { id: attachment.id },
    });

    res.json({ success: true });
  } catch (err) { next(err); }
});

router.delete('/:id', requireJobManager, async (req, res, next) => {
  try {
    const deleted = await prisma.job.deleteMany({
      where: jobWhereForUser(req, { id: req.params.id }),
    });
    if (deleted.count === 0) {
      res.status(404).json({ error: 'Job not found' });
      return;
    }
    res.json({ success: true });
  } catch (err) { next(err); }
});

module.exports = router;
