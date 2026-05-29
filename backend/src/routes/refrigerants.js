const express = require('express');
const { z } = require('zod');
const { prisma } = require('../lib/prisma');
const { sendEmailWithAttachments } = require('../lib/mailer');
const { savedSmtpSettings } = require('./email-settings');
const {
  assertStorageKeyPrefix,
  deleteObject,
  refrigerantAttachmentStorageKey,
  putObject,
  signedGetUrl,
  signedPutUrl,
} = require('../lib/storage');
const {
  buildComplianceReport,
  buildMonthlyRecoveryReport,
  complianceAuditPacketPdf,
  complianceReportCsv,
  complianceReportPdf,
  complianceRuleForAsset,
  federalLeakRepairChargeThresholdLbs,
  leakRateMethodLabels,
  monthlyRecoveryReportCsv,
  monthlyRecoveryReportPdf,
  refrigerantEventAuditPacketPdf,
  reportFileStamp,
} = require('../lib/refrigerant-reports');

const router = express.Router();

const decimalText = z
  .union([z.string(), z.number()])
  .transform((value) => String(value).trim())
  .refine((value) => /^\d+(\.\d+)?$/.test(value), 'Must be a positive number')
  .refine((value) => Number(value) > 0, 'Must be greater than 0')
  .transform((value) => Number(value).toFixed(3));
const nullableDecimalText = z
  .preprocess(
    (value) => (value === '' || value === undefined ? null : value),
    z
      .union([z.string(), z.number()])
      .nullable()
      .transform((value) => (value === null ? null : String(value).trim()))
      .refine(
        (value) => value === null || /^\d+(\.\d+)?$/.test(value),
        'Must be a number',
      )
      .refine((value) => value === null || Number(value) >= 0, 'Must be 0 or greater')
      .transform((value) => (value === null ? null : Number(value).toFixed(3)))
  )
  .optional();

const nullableText = (max) => z
  .preprocess(
    (value) => (String(value || '').trim() ? value : null),
    z.string().trim().max(max).nullable(),
  )
  .optional();
const nonnegativeDecimalText = z
  .union([z.string(), z.number()])
  .transform((value) => String(value).trim())
  .refine((value) => /^\d+(\.\d+)?$/.test(value), 'Must be a number')
  .refine((value) => Number(value) >= 0, 'Must be 0 or greater')
  .transform((value) => Number(value).toFixed(3));
const hasPositiveDecimal = (value) => Number(value) > 0;
const hasText = (value) => Boolean(String(value || '').trim());
const refrigerantAuditResourceTypes = [
  'asset',
  'cylinder',
  'event',
  'attachment',
  'report',
];

const refrigerantAssetSchema = z.object({
  customerId: z.string().uuid().optional().nullable(),
  name: z.string().trim().min(1).max(160),
  siteName: nullableText(160),
  location: nullableText(240),
  equipmentType: z.string().trim().min(1).max(120),
  manufacturer: nullableText(120),
  modelNumber: nullableText(120),
  serialNumber: nullableText(120),
  refrigerantType: z.string().trim().min(1).max(80),
  fullChargeLbs: decimalText,
  category: z.string().trim().max(80).default('comfort_cooling'),
  containsOds: z.boolean().default(false),
  active: z.boolean().default(true),
  notes: nullableText(1000),
});
const refrigerantCylinderSchema = z.object({
  tag: z.string().trim().min(1).max(120),
  refrigerantType: z.string().trim().min(1).max(80),
  capacityLbs: nullableDecimalText,
  currentLbs: nonnegativeDecimalText.default(0),
  status: z.enum([
    'available',
    'in_use',
    'empty',
    'sent_for_reclaim',
    'disposed',
    'lost',
  ]).default('available'),
  location: nullableText(240),
  assignedTechnicianUserId: z.preprocess(
    (value) => (String(value || '').trim() ? value : null),
    z.string().trim().max(80).nullable(),
  ).optional(),
  lastServiceDate: z.preprocess(
    (value) => (String(value || '').trim() ? value : null),
    z.coerce.date().nullable(),
  ).optional(),
  notes: nullableText(1000),
});
function refrigerantEventDateValue(value) {
  const text = String(value || '').trim();
  if (!text) return new Date();
  if (/^\d{4}-\d{2}-\d{2}$/.test(text)) {
    return new Date(`${text}T12:00:00.000Z`);
  }
  return value;
}
const refrigerantEventSchema = z.object({
  assetId: z.string().trim().min(1).max(80),
  jobId: z.preprocess(
    (value) => (String(value || '').trim() ? value : null),
    z.string().trim().max(80).nullable(),
  ).optional(),
  eventType: z.enum([
    'ADDED',
    'RECOVERED',
    'TRANSFERRED',
    'LEAK_INSPECTION',
    'REPAIR',
    'VERIFICATION_TEST',
    'DISPOSAL',
  ]),
  eventDate: z.preprocess(
    refrigerantEventDateValue,
    z.coerce.date(),
  ),
  refrigerantType: nullableText(80),
  poundsAdded: nullableDecimalText,
  poundsRecovered: nullableDecimalText,
  poundsTransferred: nullableDecimalText,
  cylinderTag: nullableText(120),
  transferRecipient: nullableText(160),
  leakInspectionMethod: nullableText(160),
  leakLocations: z.array(z.string().trim().max(160)).default([]),
  verificationTestType: nullableText(120),
  verificationTestResult: nullableText(120),
  disposalLocation: nullableText(240),
  notes: nullableText(1000),
}).superRefine((data, ctx) => {
  const addIssue = (path, message) => {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path,
      message,
    });
  };

  if (data.eventType === 'ADDED' && !hasPositiveDecimal(data.poundsAdded)) {
    addIssue(['poundsAdded'], 'Pounds added is required for refrigerant added events');
  }

  if (data.eventType === 'RECOVERED') {
    if (!hasPositiveDecimal(data.poundsRecovered)) {
      addIssue(['poundsRecovered'], 'Pounds recovered is required for recovery events');
    }
    if (!hasText(data.cylinderTag) && !hasText(data.disposalLocation)) {
      addIssue(['cylinderTag'], 'Recovery events require a cylinder tag or disposal location');
    }
  }

  if (data.eventType === 'TRANSFERRED') {
    if (!hasPositiveDecimal(data.poundsTransferred)) {
      addIssue(['poundsTransferred'], 'Pounds transferred is required for transfer events');
    }
    if (!hasText(data.transferRecipient)) {
      addIssue(['transferRecipient'], 'Transfer recipient is required for transfer events');
    }
  }

  if (data.eventType === 'LEAK_INSPECTION' && !hasText(data.leakInspectionMethod)) {
    addIssue(['leakInspectionMethod'], 'Leak inspection method is required for annual tests');
  }

  if (data.eventType === 'VERIFICATION_TEST') {
    if (!hasText(data.verificationTestType)) {
      addIssue(['verificationTestType'], 'Verification type is required for verification tests');
    }
    if (!hasText(data.verificationTestResult)) {
      addIssue(['verificationTestResult'], 'Verification result is required for verification tests');
    }
  }

  if (data.eventType === 'DISPOSAL') {
    if (!hasPositiveDecimal(data.poundsRecovered)) {
      addIssue(['poundsRecovered'], 'Pounds recovered is required for disposal events');
    }
    if (!hasText(data.disposalLocation)) {
      addIssue(['disposalLocation'], 'Disposal location is required for disposal events');
    }
  }
});
const reportFiltersSchema = z.object({
  customerId: z.string().trim().max(80).optional().nullable(),
  siteName: z.string().trim().max(160).optional().nullable(),
  assetId: z.string().trim().max(80).optional().nullable(),
  startDate: z.string().trim().regex(/^\d{4}-\d{2}-\d{2}$/).optional().nullable(),
  endDate: z.string().trim().regex(/^\d{4}-\d{2}-\d{2}$/).optional().nullable(),
  status: z.enum(['Trigger Rate Exceeded', 'Overdue', 'Due Soon', 'Current']).optional().nullable(),
}).default({});
const leakRateMethodSchema = z.enum(Object.keys(leakRateMethodLabels)).default('rolling_365');
const monthlyRecoveryQuerySchema = z.object({
  month: z.string().trim().regex(/^\d{4}-\d{2}$/),
});
const auditLogQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(200).default(100),
  action: z.string().trim().max(40).optional(),
  resourceType: z.enum(refrigerantAuditResourceTypes).optional(),
  resourceId: z.string().trim().max(80).optional(),
});
const sendReportSchema = z.object({
  recipient: z.string().email(),
  filters: reportFiltersSchema.optional().default({}),
  leakRateMethod: leakRateMethodSchema,
  settings: z.object({
    companyName: z.string().trim().max(120).optional(),
  }).optional().default({}),
});
const sendMonthlyRecoverySchema = z.object({
  recipient: z.string().email(),
  month: z.string().trim().regex(/^\d{4}-\d{2}$/),
  settings: z.object({
    companyName: z.string().trim().max(120).optional(),
  }).optional().default({}),
});
const refrigerantAttachmentSchema = z.object({
  documentType: z.enum([
    'invoice',
    'photo',
    'cylinder_receipt',
    'leak_inspection_proof',
    'other',
  ]),
  fileName: z.string().trim().min(1).max(240),
  mimeType: nullableText(120),
  fileSize: z.preprocess(
    (value) => (value === '' || value === undefined ? null : value),
    z.coerce.number().int().min(0).nullable(),
  ).optional(),
  storageKey: nullableText(500),
  url: nullableText(1000),
});
const refrigerantAttachmentUploadUrlSchema = z.object({
  documentType: z.enum([
    'invoice',
    'photo',
    'cylinder_receipt',
    'leak_inspection_proof',
    'other',
  ]),
  fileName: z.string().trim().min(1).max(240),
  mimeType: nullableText(120),
  fileSize: z.preprocess(
    (value) => (value === '' || value === undefined ? null : value),
    z.coerce.number().int().min(0).nullable(),
  ).optional(),
});

const refrigerantAttachmentSelect = {
  id: true,
  eventId: true,
  documentType: true,
  fileName: true,
  mimeType: true,
  fileSize: true,
  storageKey: true,
  url: true,
  uploadedByUserId: true,
  createdAt: true,
  updatedAt: true,
};
const refrigerantAttachmentUploadParser = express.raw({
  type: ['image/*', 'application/pdf', 'application/octet-stream'],
  limit: '25mb',
});
const refrigerantEventInclude = {
  asset: {
    select: {
      id: true,
      name: true,
      refrigerantType: true,
      fullChargeLbs: true,
      containsOds: true,
    },
  },
  job: {
    select: {
      id: true,
      publicId: true,
      customerName: true,
      type: true,
      status: true,
    },
  },
  technicianUser: {
    select: {
      id: true,
      firstName: true,
      lastName: true,
      email: true,
      technicianProfile: {
        select: {
          name: true,
          certificationType: true,
          certificationNumber: true,
          certificationExpiresAt: true,
        },
      },
    },
  },
  attachments: {
    select: refrigerantAttachmentSelect,
    orderBy: { createdAt: 'desc' },
  },
};
const refrigerantAuditPacketEventInclude = {
  asset: {
    select: {
      id: true,
      customerId: true,
      customer: {
        select: {
          id: true,
          name: true,
        },
      },
      name: true,
      siteName: true,
      location: true,
      equipmentType: true,
      manufacturer: true,
      modelNumber: true,
      serialNumber: true,
      refrigerantType: true,
      fullChargeLbs: true,
      category: true,
      containsOds: true,
    },
  },
  job: {
    select: {
      id: true,
      publicId: true,
      customerName: true,
      type: true,
      status: true,
    },
  },
  technicianUser: refrigerantEventInclude.technicianUser,
  attachments: {
    select: {
      ...refrigerantAttachmentSelect,
      uploadedByUser: {
        select: {
          id: true,
          firstName: true,
          lastName: true,
          email: true,
        },
      },
    },
    orderBy: { createdAt: 'desc' },
  },
};

function assertRefrigerantAttachmentStorageKey(storageKey, companyId, eventId) {
  assertStorageKeyPrefix(
    storageKey,
    `companies/${companyId}/refrigerant-events/${eventId}/`,
    'Refrigerant attachment storage key is outside this event',
  );
}
const refrigerantCylinderInclude = {
  assignedTechnicianUser: {
    select: {
      id: true,
      firstName: true,
      lastName: true,
      email: true,
      role: true,
      technicianProfile: {
        select: {
          id: true,
          name: true,
          phone: true,
        },
      },
    },
  },
};

function requireRefrigerantManager(req, res, next) {
  if (['ADMIN', 'SERVICE_MANAGER'].includes(req.user?.role)) {
    next();
    return;
  }

  res.status(403).json({ error: 'Forbidden' });
}

async function ensureCompanyCustomer(customerId, companyId, client = prisma) {
  if (!customerId) return;

  const customer = await client.customer.findFirst({
    where: { id: customerId, companyId },
    select: { id: true },
  });

  if (!customer) {
    const error = new Error('Customer not found');
    error.status = 404;
    throw error;
  }
}

async function ensureCompanyAsset(assetId, companyId, client = prisma) {
  const asset = await client.refrigerantAsset.findFirst({
    where: { id: assetId, companyId },
    select: { id: true, refrigerantType: true },
  });

  if (!asset) {
    const error = new Error('Refrigerant asset not found');
    error.status = 404;
    throw error;
  }

  return asset;
}

async function ensureCompanyJob(jobId, req, client = prisma) {
  if (!jobId) return null;

  const job = await client.job.findFirst({
    where: { id: jobId, companyId: req.user.companyId },
    select: { id: true, assignedUserId: true },
  });

  if (!job) {
    const error = new Error('Job not found');
    error.status = 404;
    throw error;
  }

  if (req.user.role === 'TECHNICIAN' && job.assignedUserId !== req.user.userId) {
    const error = new Error('Technicians can only record backflow events for assigned jobs');
    error.status = 403;
    throw error;
  }

  return job;
}

async function ensureCompanyUser(userId, companyId, client = prisma) {
  if (!userId) return null;

  const user = await client.user.findFirst({
    where: { id: userId, companyId },
    select: { id: true },
  });

  if (!user) {
    const error = new Error('User not found');
    error.status = 404;
    throw error;
  }

  return user;
}

function auditSnapshot(record) {
  if (!record) return null;
  return JSON.parse(JSON.stringify(record));
}

function changedFields(before, after) {
  if (!before || !after) return [];

  return Object.keys(after)
    .filter((key) => !['createdAt', 'updatedAt'].includes(key))
    .filter((key) => JSON.stringify(auditSnapshot(before[key])) !== JSON.stringify(auditSnapshot(after[key])));
}

async function recordRefrigerantAudit(client, req, entry) {
  return client.refrigerantAuditLog.create({
    data: {
      companyId: req.user.companyId,
      performedByUserId: req.user.userId || null,
      action: entry.action,
      resourceType: entry.resourceType,
      resourceId: entry.resourceId || null,
      before: auditSnapshot(entry.before),
      after: auditSnapshot(entry.after),
      metadata: auditSnapshot(entry.metadata),
    },
  });
}

async function ensureCompanyEvent(eventId, req, client = prisma) {
  const where = {
    id: eventId,
    companyId: req.user.companyId,
    ...(req.user.role === 'TECHNICIAN' ? { technicianUserId: req.user.userId } : {}),
  };
  const event = await client.refrigerantEvent.findFirst({
    where,
    select: { id: true, companyId: true, technicianUserId: true },
  });

  if (!event) {
    const error = new Error('Refrigerant event not found');
    error.status = 404;
    throw error;
  }

  return event;
}

function cleanReportFilters(input) {
  const filters = reportFiltersSchema.parse(input || {});
  return Object.fromEntries(
    Object.entries(filters).filter(([, value]) => String(value || '').trim()),
  );
}

async function loadComplianceReport(req, filters, leakRateMethod = 'rolling_365') {
  const [assemblies, events] = await Promise.all([
    prisma.refrigerantAsset.findMany({
      where: { companyId: req.user.companyId },
      include: {
        customer: {
          select: {
            id: true,
            name: true,
          },
        },
      },
      orderBy: { updatedAt: 'desc' },
      take: 500,
    }),
    prisma.refrigerantEvent.findMany({
      where: { companyId: req.user.companyId },
      orderBy: { eventDate: 'desc' },
      take: 2000,
    }),
  ]);

  return buildComplianceReport({ assemblies, events, filters, leakRateMethod });
}

async function loadComplianceReportEvents(req, report, filters) {
  const assetIds = report.rows.map((row) => row.assetId);
  if (!assetIds.length) return [];

  const events = await prisma.refrigerantEvent.findMany({
    where: {
      companyId: req.user.companyId,
      assetId: { in: assetIds },
      ...(filters.startDate || filters.endDate
        ? {
            eventDate: {
              ...(filters.startDate ? { gte: new Date(`${filters.startDate}T00:00:00.000Z`) } : {}),
              ...(filters.endDate ? { lte: new Date(`${filters.endDate}T23:59:59.999Z`) } : {}),
            },
          }
        : {}),
    },
    include: refrigerantAuditPacketEventInclude,
    orderBy: { eventDate: 'desc' },
    take: 200,
  });

  return Promise.all(
    events.map(async (event) => ({
      ...event,
      attachments: await Promise.all(
        (event.attachments || []).map(async (attachment) => {
          if (!attachment.storageKey) {
            return {
              ...attachment,
              downloadUrl: attachment.url || null,
              downloadUrlExpiresIn: null,
              downloadUrlError: null,
            };
          }

          try {
            assertRefrigerantAttachmentStorageKey(attachment.storageKey, req.user.companyId, event.id);
            return {
              ...attachment,
              downloadUrl: await signedGetUrl({ key: attachment.storageKey }),
              downloadUrlExpiresIn: 300,
              downloadUrlError: null,
            };
          } catch (err) {
            return {
              ...attachment,
              downloadUrl: null,
              downloadUrlExpiresIn: null,
              downloadUrlError: err.message || 'Document link unavailable',
            };
          }
        }),
      ),
    })),
  );
}

async function loadMonthlyRecoveryReport(req, month) {
  const events = await prisma.refrigerantEvent.findMany({
    where: { companyId: req.user.companyId },
    include: {
      asset: {
        select: {
          id: true,
          name: true,
        },
      },
      job: {
        select: {
          id: true,
          publicId: true,
        },
      },
    },
    orderBy: { eventDate: 'asc' },
    take: 2000,
  });

  return buildMonthlyRecoveryReport({ events, month });
}

router.get('/assemblies', async (req, res, next) => {
  try {
    const limit = Math.min(100, Math.max(1, Number(req.query.limit || 50)));
    const active = String(req.query.active || '').trim();
    const activeFilter = active === 'true' || active === 'false'
      ? { active: active === 'true' }
      : {};
    const where = {
      companyId: req.user.companyId,
      ...activeFilter,
    };

    const items = await prisma.refrigerantAsset.findMany({
      where,
      include: {
        customer: {
          select: {
            id: true,
            name: true,
            address: true,
            city: true,
            state: true,
            zip: true,
          },
        },
      },
      orderBy: { updatedAt: 'desc' },
      take: limit,
    });

    res.json({ items, limit });
  } catch (err) {
    next(err);
  }
});

router.post('/assemblies', requireRefrigerantManager, async (req, res, next) => {
  try {
    const data = refrigerantAssetSchema.parse(req.body);
    await ensureCompanyCustomer(data.customerId, req.user.companyId);

    const created = await prisma.$transaction(async (tx) => {
      const asset = await tx.refrigerantAsset.create({
        data: {
          ...data,
          companyId: req.user.companyId,
        },
      });
      await recordRefrigerantAudit(tx, req, {
        action: 'create',
        resourceType: 'asset',
        resourceId: asset.id,
        after: asset,
      });
      return asset;
    });

    res.status(201).json(created);
  } catch (err) {
    next(err);
  }
});

router.patch('/assemblies/:id', requireRefrigerantManager, async (req, res, next) => {
  try {
    const data = refrigerantAssetSchema.partial().parse(req.body);
    await ensureCompanyCustomer(data.customerId, req.user.companyId);

    const existingAsset = await prisma.refrigerantAsset.findFirst({
      where: { id: req.params.id, companyId: req.user.companyId },
    });

    if (!existingAsset) {
      res.status(404).json({ error: 'Refrigerant asset not found' });
      return;
    }

    const asset = await prisma.$transaction(async (tx) => {
      const saved = await tx.refrigerantAsset.update({
        where: { id: existingAsset.id },
        data,
        include: {
          customer: {
            select: {
              id: true,
              name: true,
              address: true,
              city: true,
              state: true,
              zip: true,
            },
          },
        },
      });
      await recordRefrigerantAudit(tx, req, {
        action: 'update',
        resourceType: 'asset',
        resourceId: saved.id,
        before: existingAsset,
        after: saved,
        metadata: { changedFields: changedFields(existingAsset, saved) },
      });
      return saved;
    });

    res.json(asset);
  } catch (err) {
    next(err);
  }
});

router.delete('/assemblies/:id', requireRefrigerantManager, async (req, res, next) => {
  try {
    const existingAsset = await prisma.refrigerantAsset.findFirst({
      where: { id: req.params.id, companyId: req.user.companyId },
    });

    if (!existingAsset) {
      res.status(404).json({ error: 'Refrigerant asset not found' });
      return;
    }

    await prisma.$transaction(async (tx) => {
      await tx.refrigerantAsset.delete({ where: { id: existingAsset.id } });
      await recordRefrigerantAudit(tx, req, {
        action: 'delete',
        resourceType: 'asset',
        resourceId: existingAsset.id,
        before: existingAsset,
      });
    });

    res.json({ success: true });
  } catch (err) {
    next(err);
  }
});

router.get('/cylinders', requireRefrigerantManager, async (req, res, next) => {
  try {
    const limit = Math.min(200, Math.max(1, Number(req.query.limit || 100)));
    const status = String(req.query.status || '').trim();
    const refrigerantType = String(req.query.refrigerantType || '').trim();
    const assignedTechnicianUserId = String(req.query.assignedTechnicianUserId || '').trim();
    const where = {
      companyId: req.user.companyId,
      ...(status ? { status } : {}),
      ...(refrigerantType ? { refrigerantType } : {}),
      ...(assignedTechnicianUserId ? { assignedTechnicianUserId } : {}),
    };

    const items = await prisma.refrigerantCylinder.findMany({
      where,
      include: refrigerantCylinderInclude,
      orderBy: { updatedAt: 'desc' },
      take: limit,
    });

    res.json({ items, limit });
  } catch (err) {
    next(err);
  }
});

router.post('/cylinders', requireRefrigerantManager, async (req, res, next) => {
  try {
    const data = refrigerantCylinderSchema.parse(req.body);
    await ensureCompanyUser(data.assignedTechnicianUserId, req.user.companyId);

    const created = await prisma.$transaction(async (tx) => {
      const cylinder = await tx.refrigerantCylinder.create({
        data: {
          ...data,
          companyId: req.user.companyId,
        },
        include: refrigerantCylinderInclude,
      });
      await recordRefrigerantAudit(tx, req, {
        action: 'create',
        resourceType: 'cylinder',
        resourceId: cylinder.id,
        after: cylinder,
      });
      return cylinder;
    });

    res.status(201).json(created);
  } catch (err) {
    if (err.code === 'P2002') {
      res.status(409).json({ error: 'Cylinder tag already exists' });
      return;
    }
    next(err);
  }
});

router.patch('/cylinders/:id', requireRefrigerantManager, async (req, res, next) => {
  try {
    const data = refrigerantCylinderSchema.partial().parse(req.body);
    await ensureCompanyUser(data.assignedTechnicianUserId, req.user.companyId);

    const existingCylinder = await prisma.refrigerantCylinder.findFirst({
      where: { id: req.params.id, companyId: req.user.companyId },
    });

    if (!existingCylinder) {
      res.status(404).json({ error: 'Refrigerant cylinder not found' });
      return;
    }

    const cylinder = await prisma.$transaction(async (tx) => {
      const saved = await tx.refrigerantCylinder.update({
        where: { id: existingCylinder.id },
        data,
        include: refrigerantCylinderInclude,
      });
      await recordRefrigerantAudit(tx, req, {
        action: 'update',
        resourceType: 'cylinder',
        resourceId: saved.id,
        before: existingCylinder,
        after: saved,
        metadata: { changedFields: changedFields(existingCylinder, saved) },
      });
      return saved;
    });

    res.json(cylinder);
  } catch (err) {
    if (err.code === 'P2002') {
      res.status(409).json({ error: 'Cylinder tag already exists' });
      return;
    }
    next(err);
  }
});

router.delete('/cylinders/:id', requireRefrigerantManager, async (req, res, next) => {
  try {
    const existingCylinder = await prisma.refrigerantCylinder.findFirst({
      where: { id: req.params.id, companyId: req.user.companyId },
    });

    if (!existingCylinder) {
      res.status(404).json({ error: 'Refrigerant cylinder not found' });
      return;
    }

    await prisma.$transaction(async (tx) => {
      await tx.refrigerantCylinder.delete({ where: { id: existingCylinder.id } });
      await recordRefrigerantAudit(tx, req, {
        action: 'delete',
        resourceType: 'cylinder',
        resourceId: existingCylinder.id,
        before: existingCylinder,
      });
    });

    res.json({ success: true });
  } catch (err) {
    next(err);
  }
});

router.get('/audit-log', requireRefrigerantManager, async (req, res, next) => {
  try {
    const query = auditLogQuerySchema.parse(req.query || {});
    const where = {
      companyId: req.user.companyId,
      ...(query.action ? { action: query.action } : {}),
      ...(query.resourceType ? { resourceType: query.resourceType } : {}),
      ...(query.resourceId ? { resourceId: query.resourceId } : {}),
    };
    const items = await prisma.refrigerantAuditLog.findMany({
      where,
      include: {
        performedByUser: {
          select: {
            id: true,
            firstName: true,
            lastName: true,
            email: true,
            role: true,
          },
        },
      },
      orderBy: { createdAt: 'desc' },
      take: query.limit,
    });

    res.json({ items, limit: query.limit });
  } catch (err) {
    next(err);
  }
});

router.get('/reports/monthly-recovery', requireRefrigerantManager, async (req, res, next) => {
  try {
    const { month } = monthlyRecoveryQuerySchema.parse(req.query || {});
    res.json(await loadMonthlyRecoveryReport(req, month));
  } catch (err) {
    next(err);
  }
});

router.post('/reports/monthly-recovery.csv', requireRefrigerantManager, async (req, res, next) => {
  try {
    const { month } = monthlyRecoveryQuerySchema.parse(req.body || {});
    const report = await loadMonthlyRecoveryReport(req, month);
    const csv = monthlyRecoveryReportCsv(report);
    const fileName = `refrigerant-monthly-recovery-${month}-${reportFileStamp()}.csv`;

    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${fileName}"`);
    res.send(csv);
  } catch (err) {
    next(err);
  }
});

router.post('/reports/monthly-recovery.pdf', requireRefrigerantManager, async (req, res, next) => {
  try {
    const { month } = monthlyRecoveryQuerySchema.parse(req.body || {});
    const settings = z.object({
      companyName: z.string().trim().max(120).optional(),
    }).optional().default({}).parse(req.body?.settings || {});
    const report = await loadMonthlyRecoveryReport(req, month);
    const pdf = await monthlyRecoveryReportPdf(report, settings);
    const fileName = `refrigerant-monthly-recovery-${month}-${reportFileStamp()}.pdf`;

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${fileName}"`);
    res.send(pdf);
  } catch (err) {
    next(err);
  }
});

router.post('/reports/monthly-recovery/send', requireRefrigerantManager, async (req, res, next) => {
  try {
    const data = sendMonthlyRecoverySchema.parse(req.body || {});
    const report = await loadMonthlyRecoveryReport(req, data.month);
    const [csv, pdf] = await Promise.all([
      Promise.resolve(monthlyRecoveryReportCsv(report)),
      monthlyRecoveryReportPdf(report, data.settings),
    ]);
    const stamp = reportFileStamp();
    const csvFileName = `refrigerant-monthly-recovery-${data.month}-${stamp}.csv`;
    const pdfFileName = `refrigerant-monthly-recovery-${data.month}-${stamp}.pdf`;
    const smtpSettings = await savedSmtpSettings(req.user.userId, req.user.companyId);

    await sendEmailWithAttachments({
      to: data.recipient,
      subject: `Monthly Refrigerant Recovery Report from ${data.settings.companyName || 'Valen Apps Plumbing'}`,
      text: [
        'Attached are the monthly refrigerant recovery report PDF and CSV exports.',
        '',
        `Month: ${report.month}`,
        `Recovered: ${report.totals.poundsRecovered.toFixed(3)} lb`,
        `Recovery Events: ${report.totals.eventCount}`,
        `Assembly Types: ${report.totals.refrigerantTypes}`,
      ].join('\n'),
      smtpSettings,
      attachments: [
        {
          filename: pdfFileName,
          content: pdf,
          contentType: 'application/pdf',
        },
        {
          filename: csvFileName,
          content: csv,
          contentType: 'text/csv',
        },
      ],
    });

    res.json({
      success: true,
      sentTo: data.recipient,
      fileNames: [pdfFileName, csvFileName],
    });
  } catch (err) {
    next(err);
  }
});

router.post('/reports/compliance.csv', requireRefrigerantManager, async (req, res, next) => {
  try {
    const filters = cleanReportFilters(req.body?.filters);
    const leakRateMethod = leakRateMethodSchema.parse(req.body?.leakRateMethod || 'rolling_365');
    const report = await loadComplianceReport(req, filters, leakRateMethod);
    const csv = complianceReportCsv(report);
    const fileName = `refrigerant-compliance-${reportFileStamp()}.csv`;

    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${fileName}"`);
    res.send(csv);
  } catch (err) {
    next(err);
  }
});

router.post('/reports/compliance.pdf', requireRefrigerantManager, async (req, res, next) => {
  try {
    const filters = cleanReportFilters(req.body?.filters);
    const leakRateMethod = leakRateMethodSchema.parse(req.body?.leakRateMethod || 'rolling_365');
    const settings = z.object({
      companyName: z.string().trim().max(120).optional(),
    }).optional().default({}).parse(req.body?.settings || {});
    const report = await loadComplianceReport(req, filters, leakRateMethod);
    const pdf = await complianceReportPdf(report, settings);
    const fileName = `refrigerant-compliance-${reportFileStamp()}.pdf`;

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${fileName}"`);
    res.send(pdf);
  } catch (err) {
    next(err);
  }
});

router.post('/reports/audit-packet.pdf', requireRefrigerantManager, async (req, res, next) => {
  try {
    const filters = cleanReportFilters(req.body?.filters);
    const leakRateMethod = leakRateMethodSchema.parse(req.body?.leakRateMethod || 'rolling_365');
    const settings = z.object({
      companyName: z.string().trim().max(120).optional(),
    }).optional().default({}).parse(req.body?.settings || {});
    const report = await loadComplianceReport(req, filters, leakRateMethod);
    const events = await loadComplianceReportEvents(req, report, filters);
    const pdf = await complianceAuditPacketPdf(report, events, {
      companyName: settings.companyName || req.user.companyName,
    });
    const fileName = `refrigerant-report-audit-${reportFileStamp()}.pdf`;
    await recordRefrigerantAudit(prisma, req, {
      action: 'export',
      resourceType: 'report',
      resourceId: 'refrigerant-report-audit-packet',
      metadata: {
        fileName,
        filters,
        leakRateMethod,
        leakRateMethodLabel: report.leakRateMethodLabel,
        assetCount: report.totals.assemblies,
        complianceRisks: report.totals.complianceRisks,
        eventCount: events.length,
        documentCount: events.reduce((sum, event) => sum + (event.attachments || []).length, 0),
      },
    });

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${fileName}"`);
    res.send(pdf);
  } catch (err) {
    next(err);
  }
});

router.post('/reports/audit-packet/send', requireRefrigerantManager, async (req, res, next) => {
  try {
    const data = sendReportSchema.parse(req.body || {});
    const filters = cleanReportFilters(data.filters);
    const report = await loadComplianceReport(req, filters, data.leakRateMethod);
    const events = await loadComplianceReportEvents(req, report, filters);
    const pdf = await complianceAuditPacketPdf(report, events, {
      companyName: data.settings.companyName || req.user.companyName,
    });
    const fileName = `refrigerant-report-audit-${reportFileStamp()}.pdf`;
    const smtpSettings = await savedSmtpSettings(req.user.userId, req.user.companyId);

    await sendEmailWithAttachments({
      to: data.recipient,
      subject: `Refrigerant Audit Packet from ${data.settings.companyName || 'Valen Apps Plumbing'}`,
      text: [
        'Attached is the backflow report audit packet PDF for the selected report scope.',
        '',
        `Assemblies: ${report.totals.assemblies}`,
        `Leak Rate Method: ${report.leakRateMethodLabel}`,
        `Compliance Risks: ${report.totals.complianceRisks}`,
        `Events Included: ${events.length}`,
      ].join('\n'),
      smtpSettings,
      attachments: [
        {
          filename: fileName,
          content: pdf,
          contentType: 'application/pdf',
        },
      ],
    });
    await recordRefrigerantAudit(prisma, req, {
      action: 'send',
      resourceType: 'report',
      resourceId: 'refrigerant-report-audit-packet',
      metadata: {
        fileName,
        recipient: data.recipient,
        filters,
        leakRateMethod: data.leakRateMethod,
        leakRateMethodLabel: report.leakRateMethodLabel,
        assetCount: report.totals.assemblies,
        complianceRisks: report.totals.complianceRisks,
        eventCount: events.length,
        documentCount: events.reduce((sum, event) => sum + (event.attachments || []).length, 0),
      },
    });

    res.json({
      success: true,
      sentTo: data.recipient,
      fileNames: [fileName],
    });
  } catch (err) {
    next(err);
  }
});

router.post('/reports/compliance/send', requireRefrigerantManager, async (req, res, next) => {
  try {
    const data = sendReportSchema.parse(req.body || {});
    const filters = cleanReportFilters(data.filters);
    const report = await loadComplianceReport(req, filters, data.leakRateMethod);
    const [csv, pdf] = await Promise.all([
      Promise.resolve(complianceReportCsv(report)),
      complianceReportPdf(report, data.settings),
    ]);
    const stamp = reportFileStamp();
    const csvFileName = `refrigerant-compliance-${stamp}.csv`;
    const pdfFileName = `refrigerant-compliance-${stamp}.pdf`;
    const smtpSettings = await savedSmtpSettings(req.user.userId, req.user.companyId);

    await sendEmailWithAttachments({
      to: data.recipient,
      subject: `Refrigerant Compliance Report from ${data.settings.companyName || 'Valen Apps Plumbing'}`,
      text: [
        'Attached are the refrigerant compliance report PDF and CSV exports.',
        '',
        `Assemblies: ${report.totals.assemblies}`,
        `Leak Rate Method: ${report.leakRateMethodLabel}`,
        `ODS Assemblies: ${report.totals.odsAssemblies}`,
        `Pounds Added: ${report.totals.poundsAdded.toFixed(3)} lb`,
        `Compliance Risks: ${report.totals.complianceRisks}`,
      ].join('\n'),
      smtpSettings,
      attachments: [
        {
          filename: pdfFileName,
          content: pdf,
          contentType: 'application/pdf',
        },
        {
          filename: csvFileName,
          content: csv,
          contentType: 'text/csv',
        },
      ],
    });

    res.json({
      success: true,
      sentTo: data.recipient,
      fileNames: [pdfFileName, csvFileName],
    });
  } catch (err) {
    next(err);
  }
});

router.get('/events', async (req, res, next) => {
  try {
    const limit = Math.min(200, Math.max(1, Number(req.query.limit || 100)));
    const assetId = String(req.query.assetId || '').trim();
    const where = {
      companyId: req.user.companyId,
      ...(assetId ? { assetId } : {}),
    };

    if (req.user.role === 'TECHNICIAN') {
      where.technicianUserId = req.user.userId;
    }

    const items = await prisma.refrigerantEvent.findMany({
      where,
      include: refrigerantEventInclude,
      orderBy: { eventDate: 'desc' },
      take: limit,
    });

    res.json({ items, limit });
  } catch (err) {
    next(err);
  }
});

router.post('/events', async (req, res, next) => {
  try {
    const data = refrigerantEventSchema.parse(req.body);
    const asset = await ensureCompanyAsset(data.assetId, req.user.companyId);
    await ensureCompanyJob(data.jobId, req);

    const created = await prisma.$transaction(async (tx) => {
      const event = await tx.refrigerantEvent.create({
        data: {
          ...data,
          refrigerantType: data.refrigerantType || asset.refrigerantType,
          technicianUserId: req.user.userId,
          companyId: req.user.companyId,
        },
        include: refrigerantEventInclude,
      });
      await recordRefrigerantAudit(tx, req, {
        action: 'create',
        resourceType: 'event',
        resourceId: event.id,
        after: event,
      });
      return event;
    });

    res.status(201).json(created);
  } catch (err) {
    next(err);
  }
});

router.get('/events/:eventId/attachments', async (req, res, next) => {
  try {
    await ensureCompanyEvent(req.params.eventId, req);
    const items = await prisma.refrigerantEventAttachment.findMany({
      where: {
        eventId: req.params.eventId,
        companyId: req.user.companyId,
      },
      select: refrigerantAttachmentSelect,
      orderBy: { createdAt: 'desc' },
    });

    res.json({ items });
  } catch (err) {
    next(err);
  }
});

router.post('/events/:eventId/attachments', async (req, res, next) => {
  try {
    const event = await ensureCompanyEvent(req.params.eventId, req);
    const data = refrigerantAttachmentSchema.parse(req.body);
    assertRefrigerantAttachmentStorageKey(data.storageKey, event.companyId, event.id);
    const created = await prisma.$transaction(async (tx) => {
      const attachment = await tx.refrigerantEventAttachment.create({
        data: {
          ...data,
          eventId: req.params.eventId,
          companyId: req.user.companyId,
          uploadedByUserId: req.user.userId,
        },
        select: refrigerantAttachmentSelect,
      });
      await recordRefrigerantAudit(tx, req, {
        action: 'create',
        resourceType: 'attachment',
        resourceId: attachment.id,
        after: attachment,
        metadata: { eventId: req.params.eventId },
      });
      return attachment;
    });

    res.status(201).json(created);
  } catch (err) {
    next(err);
  }
});

router.post('/events/:eventId/attachments/upload', refrigerantAttachmentUploadParser, async (req, res, next) => {
  try {
    const event = await ensureCompanyEvent(req.params.eventId, req);
    const fileName = decodeURIComponent(String(req.get('x-file-name') || '')).trim();
    const mimeType = String(req.get('content-type') || '').trim();
    const fileSize = req.body?.length || 0;
    const data = refrigerantAttachmentUploadUrlSchema.parse({
      documentType: req.get('x-document-type'),
      fileName,
      mimeType,
      fileSize,
    });

    if (!Buffer.isBuffer(req.body) || !req.body.length) {
      res.status(400).json({ error: 'Refrigerant document file is required' });
      return;
    }

    const storageKey = refrigerantAttachmentStorageKey({
      companyId: event.companyId,
      eventId: event.id,
      fileName: data.fileName,
    });

    await putObject({
      key: storageKey,
      body: req.body,
      mimeType: data.mimeType,
    });

    const created = await prisma.$transaction(async (tx) => {
      const attachment = await tx.refrigerantEventAttachment.create({
        data: {
          documentType: data.documentType,
          fileName: data.fileName,
          mimeType: data.mimeType || null,
          fileSize,
          storageKey,
          url: null,
          eventId: req.params.eventId,
          companyId: req.user.companyId,
          uploadedByUserId: req.user.userId,
        },
        select: refrigerantAttachmentSelect,
      });
      await recordRefrigerantAudit(tx, req, {
        action: 'create',
        resourceType: 'attachment',
        resourceId: attachment.id,
        after: attachment,
        metadata: { eventId: req.params.eventId },
      });
      return attachment;
    });

    res.status(201).json(created);
  } catch (err) {
    next(err);
  }
});

router.post('/events/:eventId/attachments/upload-url', async (req, res, next) => {
  try {
    const event = await ensureCompanyEvent(req.params.eventId, req);
    const data = refrigerantAttachmentUploadUrlSchema.parse(req.body);
    const storageKey = refrigerantAttachmentStorageKey({
      companyId: event.companyId,
      eventId: event.id,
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
        documentType: data.documentType,
        fileName: data.fileName,
        mimeType: data.mimeType || null,
        fileSize: data.fileSize || null,
        storageKey,
        url: null,
      },
    });
  } catch (err) {
    next(err);
  }
});

router.post('/events/:eventId/attachments/:attachmentId/download-url', async (req, res, next) => {
  try {
    await ensureCompanyEvent(req.params.eventId, req);
    const attachment = await prisma.refrigerantEventAttachment.findFirst({
      where: {
        id: req.params.attachmentId,
        eventId: req.params.eventId,
        companyId: req.user.companyId,
      },
      select: {
        id: true,
        storageKey: true,
        url: true,
      },
    });

    if (!attachment) {
      res.status(404).json({ error: 'Refrigerant event attachment not found' });
      return;
    }

    if (!attachment.storageKey) {
      res.json({
        downloadUrl: attachment.url || null,
        expiresIn: null,
      });
      return;
    }

    assertRefrigerantAttachmentStorageKey(attachment.storageKey, req.user.companyId, req.params.eventId);
    const downloadUrl = await signedGetUrl({ key: attachment.storageKey });

    res.json({
      downloadUrl,
      expiresIn: 300,
    });
  } catch (err) {
    next(err);
  }
});

router.get('/events/:eventId/audit-packet.pdf', async (req, res, next) => {
  try {
    await ensureCompanyEvent(req.params.eventId, req);
    const event = await prisma.refrigerantEvent.findFirst({
      where: {
        id: req.params.eventId,
        companyId: req.user.companyId,
        ...(req.user.role === 'TECHNICIAN' ? { technicianUserId: req.user.userId } : {}),
      },
      include: refrigerantAuditPacketEventInclude,
    });

    if (!event) {
      res.status(404).json({ error: 'Refrigerant event not found' });
      return;
    }

    const attachmentsWithLinks = await Promise.all(
      (event.attachments || []).map(async (attachment) => {
        if (!attachment.storageKey) {
          return {
            ...attachment,
            downloadUrl: attachment.url || null,
            downloadUrlExpiresIn: null,
            downloadUrlError: null,
          };
        }

        try {
          assertRefrigerantAttachmentStorageKey(attachment.storageKey, req.user.companyId, event.id);
          return {
            ...attachment,
            downloadUrl: await signedGetUrl({ key: attachment.storageKey }),
            downloadUrlExpiresIn: 300,
            downloadUrlError: null,
          };
        } catch (err) {
          return {
            ...attachment,
            downloadUrl: null,
            downloadUrlExpiresIn: null,
            downloadUrlError: err.message || 'Document link unavailable',
          };
        }
      }),
    );
    const pdf = await refrigerantEventAuditPacketPdf(
      {
        ...event,
        attachments: attachmentsWithLinks,
      },
      {
      companyName: req.user.companyName,
      },
    );
    const fileName = `refrigerant-event-audit-${event.id}-${reportFileStamp()}.pdf`;
    await recordRefrigerantAudit(prisma, req, {
      action: 'export',
      resourceType: 'event',
      resourceId: event.id,
      metadata: {
        fileName,
        packetType: 'event-audit-packet',
        eventType: event.eventType,
        eventDate: event.eventDate,
        assetId: event.assetId,
        assetName: event.asset?.name || null,
        documentCount: attachmentsWithLinks.length,
      },
    });

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${fileName}"`);
    res.send(pdf);
  } catch (err) {
    next(err);
  }
});

router.delete('/events/:eventId/attachments/:attachmentId', async (req, res, next) => {
  try {
    await ensureCompanyEvent(req.params.eventId, req);
    const attachment = await prisma.refrigerantEventAttachment.findFirst({
      where: {
        id: req.params.attachmentId,
        eventId: req.params.eventId,
        companyId: req.user.companyId,
      },
      select: {
        id: true,
        storageKey: true,
        uploadedByUserId: true,
      },
    });

    if (!attachment) {
      res.status(404).json({ error: 'Refrigerant event attachment not found' });
      return;
    }

    const canDelete = ['ADMIN', 'SERVICE_MANAGER'].includes(req.user.role) ||
      attachment.uploadedByUserId === req.user.userId;

    if (!canDelete) {
      res.status(403).json({ error: 'Forbidden' });
      return;
    }

    if (attachment.storageKey) {
      assertRefrigerantAttachmentStorageKey(attachment.storageKey, req.user.companyId, req.params.eventId);
      await deleteObject({ key: attachment.storageKey });
    }
    await prisma.$transaction(async (tx) => {
      await tx.refrigerantEventAttachment.delete({
        where: { id: attachment.id },
      });
      await recordRefrigerantAudit(tx, req, {
        action: 'delete',
        resourceType: 'attachment',
        resourceId: attachment.id,
        before: attachment,
        metadata: { eventId: req.params.eventId },
      });
    });

    res.json({ success: true });
  } catch (err) {
    next(err);
  }
});

router.patch('/events/:id', requireRefrigerantManager, async (req, res, next) => {
  try {
    const data = refrigerantEventSchema.parse(req.body);
    const asset = await ensureCompanyAsset(data.assetId, req.user.companyId);
    await ensureCompanyJob(data.jobId, req);

    const existingEvent = await prisma.refrigerantEvent.findFirst({
      where: { id: req.params.id, companyId: req.user.companyId },
    });

    if (!existingEvent) {
      res.status(404).json({ error: 'Refrigerant event not found' });
      return;
    }

    const event = await prisma.$transaction(async (tx) => {
      const saved = await tx.refrigerantEvent.update({
        where: { id: existingEvent.id },
        data: {
          ...data,
          refrigerantType: data.refrigerantType || asset.refrigerantType,
        },
        include: refrigerantEventInclude,
      });
      await recordRefrigerantAudit(tx, req, {
        action: 'update',
        resourceType: 'event',
        resourceId: saved.id,
        before: existingEvent,
        after: saved,
        metadata: { changedFields: changedFields(existingEvent, saved) },
      });
      return saved;
    });

    res.json(event);
  } catch (err) {
    next(err);
  }
});

router.delete('/events/:id', requireRefrigerantManager, async (req, res, next) => {
  try {
    const existingEvent = await prisma.refrigerantEvent.findFirst({
      where: { id: req.params.id, companyId: req.user.companyId },
    });

    if (!existingEvent) {
      res.status(404).json({ error: 'Refrigerant event not found' });
      return;
    }

    const attachments = await prisma.refrigerantEventAttachment.findMany({
      where: {
        eventId: existingEvent.id,
        companyId: req.user.companyId,
        storageKey: { not: null },
      },
      select: { storageKey: true },
    });

    for (const attachment of attachments) {
      assertRefrigerantAttachmentStorageKey(attachment.storageKey, req.user.companyId, existingEvent.id);
      await deleteObject({ key: attachment.storageKey });
    }

    await prisma.$transaction(async (tx) => {
      await tx.refrigerantEvent.delete({ where: { id: existingEvent.id } });
      await recordRefrigerantAudit(tx, req, {
        action: 'delete',
        resourceType: 'event',
        resourceId: existingEvent.id,
        before: existingEvent,
      });
    });

    res.json({ success: true });
  } catch (err) {
    next(err);
  }
});

router._test = {
  ensureCompanyAsset,
  ensureCompanyCustomer,
  ensureCompanyEvent,
  ensureCompanyJob,
  ensureCompanyUser,
  auditLogQuerySchema,
  auditSnapshot,
  buildComplianceReport,
  buildMonthlyRecoveryReport,
  complianceAuditPacketPdf,
  complianceRuleForAsset,
  federalLeakRepairChargeThresholdLbs,
  changedFields,
  monthlyRecoveryReportCsv,
  refrigerantEventAuditPacketPdf,
  loadComplianceReportEvents,
  recordRefrigerantAudit,
  refrigerantAttachmentSchema,
  refrigerantAttachmentUploadUrlSchema,
  refrigerantAssetSchema,
  refrigerantCylinderSchema,
  refrigerantEventSchema,
  requireRefrigerantManager,
};

module.exports = router;
