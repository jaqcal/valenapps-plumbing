const express = require('express');
const { z } = require('zod');
const { prisma } = require('../lib/prisma');
const {
  assertStorageKeyPrefix,
  signedGetUrl,
  signedPutUrl,
  technicianCertificationStorageKey,
} = require('../lib/storage');

const router = express.Router();

const technicianSchema = z.object({
  name: z.string().trim().min(1).max(120),
  role: z.string().trim().max(80).default('Technician'),
  email: z.string().trim().email().optional().nullable().or(z.literal('')),
  phone: z.string().trim().max(40).optional().nullable(),
  availability: z.string().trim().max(80).default('Mon-Fri'),
  serviceArea: z.string().trim().max(160).optional().nullable(),
  score: z.coerce.number().int().min(0).max(100).default(0),
  defaultWindow: z.string().trim().max(80).optional().nullable(),
  routeStartAddress: z.string().trim().max(240).optional().nullable(),
  certificationType: z.string().trim().max(80).optional().nullable(),
  certificationNumber: z.string().trim().max(120).optional().nullable(),
  certificationExpiresAt: z.preprocess(
    (value) => (String(value || '').trim() ? value : null),
    z.coerce.date().nullable(),
  ).optional(),
  certificationDocumentName: z.string().trim().max(255).optional().nullable(),
  certificationDocumentStorageKey: z.string().trim().max(500).optional().nullable(),
  certificationDocumentMimeType: z.string().trim().max(120).optional().nullable(),
  certificationDocumentSize: z.preprocess(
    (value) => (value === '' || value === undefined ? null : value),
    z.coerce.number().int().min(0).nullable(),
  ).optional(),
  notes: z.string().trim().max(2000).optional().nullable(),
});
const certificationUploadSchema = z.object({
  fileName: z.string().trim().min(1).max(240),
  mimeType: z.string().trim().max(120).optional().nullable(),
  fileSize: z.preprocess(
    (value) => (value === '' || value === undefined ? null : value),
    z.coerce.number().int().min(0).nullable(),
  ).optional(),
});

function fullNameForUser(user) {
  return [user.firstName, user.lastName].filter(Boolean).join(' ').trim() || user.email;
}

function publicTechnician(technician) {
  return {
    id: technician.id,
    userId: technician.userId || '',
    name: technician.name,
    role: technician.role || 'Technician',
    email: technician.email || '',
    phone: technician.phone || '',
    availability: technician.availability || 'Mon-Fri',
    serviceArea: technician.serviceArea || '',
    score: technician.score || 0,
    defaultWindow: technician.defaultWindow || '',
    routeStartAddress: technician.routeStartAddress || '',
    certificationType: technician.certificationType || '',
    certificationNumber: technician.certificationNumber || '',
    certificationExpiresAt: technician.certificationExpiresAt
      ? technician.certificationExpiresAt.toISOString().slice(0, 10)
      : '',
    certificationDocumentName: technician.certificationDocumentName || '',
    certificationDocumentStorageKey: technician.certificationDocumentStorageKey || '',
    certificationDocumentMimeType: technician.certificationDocumentMimeType || '',
    certificationDocumentSize: technician.certificationDocumentSize || null,
    notes: technician.notes || '',
    linkedUser: Boolean(technician.userId),
    createdAt: technician.createdAt,
    updatedAt: technician.updatedAt,
  };
}

function normalizeTechnicianData(data) {
  const normalized = { ...data };
  const nullableFields = [
    'email',
    'phone',
    'serviceArea',
    'defaultWindow',
    'routeStartAddress',
    'certificationType',
    'certificationNumber',
    'certificationExpiresAt',
    'certificationDocumentName',
    'certificationDocumentStorageKey',
    'certificationDocumentMimeType',
    'notes',
  ];

  for (const field of nullableFields) {
    if (Object.hasOwn(normalized, field)) {
      normalized[field] = normalized[field] || null;
    }
  }

  if (Object.hasOwn(normalized, 'certificationDocumentSize')) {
    normalized.certificationDocumentSize = normalized.certificationDocumentSize ?? null;
  }

  return normalized;
}

function removeOmittedDefaults(data, input, fields) {
  const next = { ...data };
  for (const field of fields) {
    if (!Object.hasOwn(input || {}, field)) {
      delete next[field];
    }
  }
  return next;
}

async function ensureTechnicianProfiles(companyId) {
  const technicianUsers = await prisma.user.findMany({
    where: {
      companyId,
      role: 'TECHNICIAN',
      status: 'ACTIVE',
      technicianProfile: null,
    },
  });

  if (technicianUsers.length) {
    await prisma.technician.createMany({
      data: technicianUsers.map((user) => ({
        companyId,
        userId: user.id,
        name: fullNameForUser(user),
        email: user.email,
        notes: 'Created from technician user.',
      })),
      skipDuplicates: true,
    });
  }

  const [technicians, assignedJobs] = await Promise.all([
    prisma.technician.findMany({
      where: { companyId },
      select: { name: true },
    }),
    prisma.job.findMany({
      where: {
        companyId,
        tech: { not: null },
      },
      select: { tech: true },
      distinct: ['tech'],
    }),
  ]);
  const technicianNames = new Set(technicians.map((technician) => technician.name.trim().toLowerCase()));
  const jobTechnicians = assignedJobs
    .map((job) => String(job.tech || '').trim())
    .filter(Boolean)
    .filter((name, index, all) => all.findIndex((item) => item.toLowerCase() === name.toLowerCase()) === index)
    .filter((name) => !technicianNames.has(name.toLowerCase()));

  if (!jobTechnicians.length) return;

  await prisma.technician.createMany({
    data: jobTechnicians.map((name) => ({
      companyId,
      name,
      availability: 'Assigned',
      notes: 'Recovered from assigned jobs.',
    })),
  });
}

function requireTechnicianManager(req, res, next) {
  if (['ADMIN', 'SERVICE_MANAGER'].includes(req.user?.role)) {
    next();
    return;
  }

  res.status(403).json({ error: 'Forbidden' });
}

function assertTechnicianCertificationStorageKey(storageKey, companyId, technicianId = '') {
  const prefix = technicianId
    ? `companies/${companyId}/technicians/${technicianId}/certifications/`
    : `companies/${companyId}/technicians/`;
  assertStorageKeyPrefix(
    storageKey,
    prefix,
    'Certification document storage key is outside this technician',
  );
}

router.get('/', async (req, res, next) => {
  try {
    await ensureTechnicianProfiles(req.user.companyId);

    const technicians = await prisma.technician.findMany({
      where: { companyId: req.user.companyId },
      orderBy: [{ name: 'asc' }],
    });

    res.json({ items: technicians.map(publicTechnician) });
  } catch (err) {
    next(err);
  }
});

router.post('/', requireTechnicianManager, async (req, res, next) => {
  try {
    const data = normalizeTechnicianData(technicianSchema.parse(req.body || {}));
    assertTechnicianCertificationStorageKey(data.certificationDocumentStorageKey, req.user.companyId);
    const created = await prisma.technician.create({
      data: {
        ...data,
        companyId: req.user.companyId,
      },
    });

    res.status(201).json(publicTechnician(created));
  } catch (err) {
    next(err);
  }
});

router.patch('/:id', requireTechnicianManager, async (req, res, next) => {
  try {
    const data = normalizeTechnicianData(removeOmittedDefaults(
      technicianSchema.partial().parse(req.body || {}),
      req.body || {},
      ['role', 'availability'],
    ));
    assertTechnicianCertificationStorageKey(data.certificationDocumentStorageKey, req.user.companyId, req.params.id);
    const updated = await prisma.technician.updateMany({
      where: {
        id: req.params.id,
        companyId: req.user.companyId,
      },
      data,
    });

    if (updated.count === 0) {
      res.status(404).json({ error: 'Technician not found' });
      return;
    }

    const technician = await prisma.technician.findFirst({
      where: {
        id: req.params.id,
        companyId: req.user.companyId,
      },
    });

    res.json(publicTechnician(technician));
  } catch (err) {
    next(err);
  }
});

router.post('/:id/certification-document/upload-url', requireTechnicianManager, async (req, res, next) => {
  try {
    const technician = await prisma.technician.findFirst({
      where: {
        id: req.params.id,
        companyId: req.user.companyId,
      },
      select: { id: true, companyId: true },
    });

    if (!technician) {
      res.status(404).json({ error: 'Technician not found' });
      return;
    }

    const data = certificationUploadSchema.parse(req.body || {});
    const storageKey = technicianCertificationStorageKey({
      companyId: technician.companyId,
      technicianId: technician.id,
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
      document: {
        certificationDocumentName: data.fileName,
        certificationDocumentStorageKey: storageKey,
        certificationDocumentMimeType: data.mimeType || null,
        certificationDocumentSize: data.fileSize || null,
      },
    });
  } catch (err) {
    next(err);
  }
});

router.post('/:id/certification-document/download-url', requireTechnicianManager, async (req, res, next) => {
  try {
    const technician = await prisma.technician.findFirst({
      where: {
        id: req.params.id,
        companyId: req.user.companyId,
      },
      select: {
        id: true,
        certificationDocumentStorageKey: true,
      },
    });

    if (!technician) {
      res.status(404).json({ error: 'Technician not found' });
      return;
    }

    if (!technician.certificationDocumentStorageKey) {
      res.status(404).json({ error: 'Certification document not found' });
      return;
    }

    assertTechnicianCertificationStorageKey(
      technician.certificationDocumentStorageKey,
      req.user.companyId,
      technician.id,
    );
    res.json({
      downloadUrl: await signedGetUrl({ key: technician.certificationDocumentStorageKey }),
      expiresIn: 300,
    });
  } catch (err) {
    next(err);
  }
});

router.delete('/:id', requireTechnicianManager, async (req, res, next) => {
  try {
    const technician = await prisma.technician.findFirst({
      where: {
        id: req.params.id,
        companyId: req.user.companyId,
      },
    });

    if (!technician) {
      res.status(404).json({ error: 'Technician not found' });
      return;
    }

    if (technician.userId) {
      res.status(400).json({ error: "Change this technician's role in User Access to remove them" });
      return;
    }

    await prisma.technician.delete({ where: { id: technician.id } });
    res.json({ success: true });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
