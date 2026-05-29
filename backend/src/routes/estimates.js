const express = require('express');
const { z } = require('zod');
const { prisma } = require('../lib/prisma');
const { createEstimatePdf } = require('../lib/estimate-pdf');
const { industryConfig } = require('../lib/industry');
const { sendInvoicePdfEmail } = require('../lib/mailer');
const { savedSmtpSettings } = require('./email-settings');

const router = express.Router();

const estimateSchema = z.object({
  customerId: z.string().uuid().optional().nullable(),
  customerName: z.string().trim().min(1).max(120),
  name: z.string().trim().min(1).max(160),
  status: z.string().trim().max(60).default('Draft'),
  value: z.string().trim().max(40).default('$0'),
  note: z.string().trim().max(500).optional().nullable(),

  problemDescription: z.string().trim().max(1000).optional().nullable(),
  recommendedWork: z.string().trim().max(1000).optional().nullable(),
  equipment: z.string().trim().max(300).optional().nullable(),
  validUntil: z.string().trim().max(40).optional().nullable(),
  notes: z.string().trim().max(1000).optional().nullable(),
});

const estimatePdfSettingsSchema = z.object({
  companyName: z.string().trim().max(120).optional(),
  replyToEmail: z.string().trim().max(160).optional(),
  phone: z.string().trim().max(80).optional(),
  serviceArea: z.string().trim().max(160).optional(),
  invoiceLogoDataUrl: z.string().max(300000).optional(),
  invoiceAccentColor: z.string().regex(/^#[0-9A-Fa-f]{6}$/).optional(),
  estimateExpiration: z.string().trim().max(80).optional(),
  estimateTerms: z.string().trim().max(2000).optional(),
  invoiceFooterText: z.string().trim().max(500).optional(),
});

const sendEstimatePdfSchema = z.object({
  recipient: z.string().email(),
  settings: estimatePdfSettingsSchema.optional().default({}),
});

function removeOmittedDefaults(data, input, fields) {
  const next = { ...data };
  for (const field of fields) {
    if (!Object.hasOwn(input || {}, field)) {
      delete next[field];
    }
  }
  return next;
}

async function nextPublicId(companyId, client = prisma) {
  const [counter] = await client.$queryRaw`
    INSERT INTO "EstimateNumberCounter" ("companyId", "lastNumber", "updatedAt")
    VALUES (
      ${companyId},
      (
        SELECT COALESCE(
          MAX(
            CASE
              WHEN "publicId" ~ '^EST-[0-9]+$'
              THEN substring("publicId" from 5)::integer
              ELSE NULL
            END
          ),
          2216
        ) + 1
        FROM "Estimate"
        WHERE "companyId" = ${companyId}
      ),
      NOW()
    )
    ON CONFLICT ("companyId") DO UPDATE SET
      "lastNumber" = "EstimateNumberCounter"."lastNumber" + 1,
      "updatedAt" = NOW()
    RETURNING "lastNumber"
  `;

  return `EST-${counter.lastNumber}`;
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

function estimatePdfRecord(estimate) {
  if (!estimate?.pdfGeneratedAt && !estimate?.pdfSentAt) return null;

  return {
    fileName: estimate.pdfFileName || `estimate-${String(estimate.publicId || estimate.id).toLowerCase()}.pdf`,
    generatedAt: (estimate.pdfGeneratedAt || estimate.pdfSentAt)?.toISOString?.(),
    sentAt: estimate.pdfSentAt?.toISOString?.() || null,
    sentTo: estimate.pdfSentTo || null,
    estimateId: estimate.id,
    estimateNumber: estimate.publicId || estimate.id,
  };
}

function encodedEstimatePdfRecord(estimate) {
  const record = estimatePdfRecord(estimate);
  return record ? Buffer.from(JSON.stringify(record)).toString('base64') : '';
}

router.get('/', async (req, res, next) => {
  try {
    const limit = Math.min(100, Math.max(1, Number(req.query.limit || 50)));
    const items = await prisma.estimate.findMany({
      where: { companyId: req.user.companyId },
      orderBy: { updatedAt: 'desc' },
      take: limit,
    });

    res.json({ items, limit });
  } catch (err) {
    next(err);
  }
});

router.post('/', async (req, res, next) => {
  try {
    const data = estimateSchema.parse(req.body);
    const created = await prisma.$transaction(async (tx) => {
      await ensureCompanyCustomer(data.customerId, req.user.companyId, tx);
      const publicId = await nextPublicId(req.user.companyId, tx);

      return tx.estimate.create({
        data: {
          ...data,
          companyId: req.user.companyId,
          publicId,
        },
      });
    });

    res.status(201).json(created);
  } catch (err) {
    next(err);
  }
});

router.patch('/:id', async (req, res, next) => {
  try {
    const data = removeOmittedDefaults(
      estimateSchema.partial().parse(req.body),
      req.body,
      ['status', 'value'],
    );
    await ensureCompanyCustomer(data.customerId, req.user.companyId);
    const updated = await prisma.estimate.updateMany({
      where: { id: req.params.id, companyId: req.user.companyId },
      data,
    });
    if (updated.count === 0) {
      res.status(404).json({ error: 'Estimate not found' });
      return;
    }
    const estimate = await prisma.estimate.findFirst({
      where: { id: req.params.id, companyId: req.user.companyId },
    });

    res.json(estimate);
  } catch (err) {
    next(err);
  }
});

router.post('/:id/pdf', async (req, res, next) => {
  try {
    const settings = estimatePdfSettingsSchema.parse(req.body?.settings || {});
    const estimate = await prisma.estimate.findFirst({
      where: { id: req.params.id, companyId: req.user.companyId },
    });

    if (!estimate) {
      res.status(404).json({ error: 'Estimate not found' });
      return;
    }

    const pdf = await createEstimatePdf(estimate, settings);
    const fileName = `estimate-${String(estimate.publicId || estimate.id).toLowerCase()}.pdf`;
    const updatedEstimate = await prisma.estimate.update({
      where: { id: estimate.id },
      data: {
        pdfFileName: fileName,
        pdfGeneratedAt: new Date(),
      },
    });

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${fileName}"`);
    res.setHeader('X-Estimate-Pdf-Record', encodedEstimatePdfRecord(updatedEstimate));
    res.send(pdf);
  } catch (err) {
    next(err);
  }
});

router.post('/:id/send-pdf', async (req, res, next) => {
  try {
    const data = sendEstimatePdfSchema.parse(req.body || {});
    const estimate = await prisma.estimate.findFirst({
      where: { id: req.params.id, companyId: req.user.companyId },
    });

    if (!estimate) {
      res.status(404).json({ error: 'Estimate not found' });
      return;
    }

    const pdf = await createEstimatePdf(estimate, data.settings);
    const smtpSettings = await savedSmtpSettings(req.user.userId, req.user.companyId);
    const estimateNumber = estimate.publicId || estimate.id;
    const fileName = `estimate-${String(estimateNumber).toLowerCase()}.pdf`;
    const subject = `Estimate ${estimateNumber} from ${data.settings.companyName || industryConfig.appName}`;
    const text = [
      `Hi ${estimate.customerName || 'there'},`,
      '',
      'Your service estimate is attached as a PDF.',
      '',
      `Estimate: ${estimateNumber}`,
      `Amount: ${estimate.value || '$0'}`,
      `Valid For: ${estimate.validUntil || data.settings.estimateExpiration || '30 days'}`,
      '',
      estimate.recommendedWork || '',
      '',
      data.settings.estimateTerms || '',
    ]
      .filter((line) => line !== undefined)
      .join('\n');

    await sendInvoicePdfEmail({
      to: data.recipient,
      subject,
      text,
      pdf,
      fileName,
      smtpSettings,
    });

    const updatedEstimate = await prisma.estimate.update({
      where: { id: estimate.id },
      data: {
        pdfFileName: fileName,
        pdfGeneratedAt: new Date(),
        pdfSentAt: new Date(),
        pdfSentTo: data.recipient,
      },
    });

    res.json({
      success: true,
      fileName,
      sentTo: data.recipient,
      sentAt: updatedEstimate.pdfSentAt.toISOString(),
      pdfRecord: estimatePdfRecord(updatedEstimate),
      estimate: updatedEstimate,
    });
  } catch (err) {
    next(err);
  }
});

router.delete('/:id', async (req, res, next) => {
  try {
    const deleted = await prisma.estimate.deleteMany({
      where: { id: req.params.id, companyId: req.user.companyId },
    });
    if (deleted.count === 0) {
      res.status(404).json({ error: 'Estimate not found' });
      return;
    }

    res.json({ success: true });
  } catch (err) {
    next(err);
  }
});

router._test = {
  encodedEstimatePdfRecord,
  ensureCompanyCustomer,
  estimatePdfRecord,
};

module.exports = router;
