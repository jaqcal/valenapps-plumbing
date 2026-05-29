const express = require('express');
const { z } = require('zod');
const { prisma } = require('../lib/prisma');
const { createInvoicePdf } = require('../lib/invoice-pdf');
const { industryConfig } = require('../lib/industry');
const { sendInvoicePdfEmail } = require('../lib/mailer');
const { amountCentsFromValue, amountDisplayFromInvoice } = require('../lib/money');
const { savedSmtpSettings } = require('./email-settings');

const router = express.Router();
const invoiceStatuses = ['Ready', 'Sent', 'Paid', 'Blocked'];
const invoiceStatusSchema = z.enum(invoiceStatuses);
const maxInvoiceAmountCents = 2_147_483_647;
const invoiceLineItemSchema = z.object({
  description: z.string().trim().min(1).max(160),
  quantity: z.coerce.number().positive().max(999).default(1),
  unitCost: z.string().trim().max(40).default('$0'),
});

const invoiceBaseSchema = z.object({
  sourceJobId: z.string().trim().max(80).optional().nullable(),
  customerId: z.string().uuid().optional().nullable(),
  customerName: z.string().trim().min(1).max(120),
  status: invoiceStatusSchema,
  value: z.string().trim().max(40),
  terms: z.string().trim().max(80),
  note: z.string().trim().max(500).optional().nullable(),
  problemDescription: z.string().trim().max(1000).optional().nullable(),
  workDone: z.string().trim().max(1000).optional().nullable(),
  notes: z.string().trim().max(1000).optional().nullable(),
  lineItems: z.array(invoiceLineItemSchema).max(30).optional().nullable(),
});
const invoiceCreateSchema = invoiceBaseSchema.extend({
  status: invoiceStatusSchema.default('Ready'),
  value: z.string().trim().max(40).default('$0'),
  terms: z.string().trim().max(80).default('Net 15'),
});
const invoiceUpdateSchema = invoiceBaseSchema.partial();

const invoicePdfSettingsSchema = z.object({
  companyName: z.string().trim().max(120).optional(),
  replyToEmail: z.string().trim().max(160).optional(),
  phone: z.string().trim().max(80).optional(),
  serviceArea: z.string().trim().max(160).optional(),
  invoiceLogoDataUrl: z.string().max(300000).optional(),
  invoiceTemplate: z.enum(['classic', 'modern', 'service']).optional(),
  invoiceHeading: z.string().trim().max(80).optional(),
  invoiceNumberPrefix: z.string().trim().max(20).optional(),
  invoiceAccentColor: z.string().regex(/^#[0-9A-Fa-f]{6}$/).optional(),
  invoiceTerms: z.string().trim().max(80).optional(),
  invoiceNote: z.string().trim().max(500).optional(),
  invoicePaymentInstructions: z.string().trim().max(1000).optional(),
  invoiceFooterText: z.string().trim().max(500).optional(),
});

const sendInvoicePdfSchema = z.object({
  recipient: z.string().email(),
  settings: invoicePdfSettingsSchema.optional().default({}),
});

const previewInvoice = {
  id: 'preview',
  publicId: 'PREVIEW-1001',
  customerName: 'Harbor Coffee',
  status: 'Ready',
  value: '$2500.00',
  terms: 'Net 15',
  note: 'Rooftop unit service, filter replacement, and final system check.',
  problemDescription: 'Rooftop unit had restricted airflow and was due for routine service.',
  workDone: 'Replaced filters, inspected electrical connections, and verified system operation.',
  notes: 'Customer approved the completed work.',
  lineItems: [
    { description: 'Diagnostic labor', quantity: 1, unitCost: '$185.00', total: '$185.00' },
    { description: 'Filter set', quantity: 2, unitCost: '$42.50', total: '$85.00' },
  ],
};

function lineItemUnitCents(value) {
  return amountCentsFromValue(value);
}

function normalizeInvoiceLineItems(items = []) {
  return items
    .map((item) => {
      const description = String(item.description || '').trim();
      const quantity = Number(item.quantity);
      const unitCents = lineItemUnitCents(item.unitCost);
      const totalCents = Math.round(quantity * unitCents);

      if (!description || !Number.isFinite(quantity) || quantity <= 0) return null;

      return {
        description,
        quantity,
        unitCost: `$${(unitCents / 100).toFixed(2)}`,
        total: `$${(totalCents / 100).toFixed(2)}`,
      };
    })
    .filter(Boolean);
}

function invoiceLineItemsTotalCents(items = []) {
  return normalizeInvoiceLineItems(items).reduce(
    (sum, item) => sum + Math.round(Number(item.quantity) * lineItemUnitCents(item.unitCost)),
    0,
  );
}

function invoiceWriteData(data) {
  const next = { ...data };
  const hasLineItems = Array.isArray(next.lineItems);

  if (hasLineItems) {
    next.lineItems = normalizeInvoiceLineItems(next.lineItems);
  }

  if (hasLineItems && next.lineItems.length) {
    next.amountCents = invoiceLineItemsTotalCents(next.lineItems);
    next.value = `$${(next.amountCents / 100).toFixed(2)}`;
  } else if (next.value !== undefined) {
    next.amountCents = amountCentsFromValue(next.value);
    if (next.amountCents > maxInvoiceAmountCents) {
      const error = new Error('Invoice amount is too large');
      error.status = 400;
      throw error;
    }
  }

  if (next.amountCents > maxInvoiceAmountCents) {
    const error = new Error('Invoice amount is too large');
    error.status = 400;
    throw error;
  }

  return next;
}

function parseInvoiceWriteData(input, { partial = false } = {}) {
  const schema = partial ? invoiceUpdateSchema : invoiceCreateSchema;
  return invoiceWriteData(schema.parse(input));
}

function invoicePdfRecord(invoice) {
  if (!invoice?.pdfGeneratedAt && !invoice?.pdfSentAt) return null;

  return {
    fileName: invoice.pdfFileName || `invoice-${String(invoice.publicId || invoice.id).toLowerCase()}.pdf`,
    generatedAt: (invoice.pdfGeneratedAt || invoice.pdfSentAt)?.toISOString?.(),
    sentAt: invoice.pdfSentAt?.toISOString?.() || null,
    sentTo: invoice.pdfSentTo || null,
    invoiceId: invoice.id,
    invoiceNumber: invoice.publicId || invoice.id,
  };
}

function encodedInvoicePdfRecord(invoice) {
  const record = invoicePdfRecord(invoice);
  return record ? Buffer.from(JSON.stringify(record)).toString('base64') : '';
}

async function nextPublicId(companyId, client = prisma) {
  const [counter] = await client.$queryRaw`
    INSERT INTO "InvoiceNumberCounter" ("companyId", "lastNumber", "updatedAt")
    VALUES (
      ${companyId},
      (
        SELECT COALESCE(
          MAX(
            CASE
              WHEN "publicId" ~ '^INV-[0-9]+$'
              THEN substring("publicId" from 5)::integer
              ELSE NULL
            END
          ),
          3190
        ) + 1
        FROM "Invoice"
        WHERE "companyId" = ${companyId}
      ),
      NOW()
    )
    ON CONFLICT ("companyId") DO UPDATE SET
      "lastNumber" = "InvoiceNumberCounter"."lastNumber" + 1,
      "updatedAt" = NOW()
    RETURNING "lastNumber"
  `;

  return `INV-${counter.lastNumber}`;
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

async function ensureCompanySourceJob(sourceJobId, companyId, client = prisma) {
  if (!sourceJobId) return;
  const job = await client.job.findFirst({
    where: {
      companyId,
      OR: [
        { id: sourceJobId },
        { publicId: sourceJobId },
      ],
    },
    select: { id: true },
  });
  if (!job) {
    const error = new Error('Source job not found');
    error.status = 404;
    throw error;
  }
}

router.get('/', async (req, res, next) => {
  try {
    const limit = Math.min(100, Math.max(1, Number(req.query.limit || 50)));

    const items = await prisma.invoice.findMany({
      where: { companyId: req.user.companyId },
      orderBy: { updatedAt: 'desc' },
      take: limit,
    });

    res.json({ items, limit });
  } catch (err) {
    next(err);
  }
});

router.post('/preview-pdf', async (req, res, next) => {
  try {
    const settings = invoicePdfSettingsSchema.parse(req.body?.settings || {});
    const pdf = await createInvoicePdf({ ...previewInvoice, pdfGeneratedAt: new Date() }, settings);

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', 'inline; filename="invoice-preview.pdf"');
    res.send(pdf);
  } catch (err) {
    next(err);
  }
});

router.post('/', async (req, res, next) => {
  try {
    const data = parseInvoiceWriteData(req.body);

    const created = await prisma.$transaction(async (tx) => {
      await ensureCompanyCustomer(data.customerId, req.user.companyId, tx);
      await ensureCompanySourceJob(data.sourceJobId, req.user.companyId, tx);
      const publicId = await nextPublicId(req.user.companyId, tx);

      return tx.invoice.create({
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
    const data = parseInvoiceWriteData(req.body, { partial: true });
    await ensureCompanyCustomer(data.customerId, req.user.companyId);
    await ensureCompanySourceJob(data.sourceJobId, req.user.companyId);

    const updated = await prisma.invoice.updateMany({
      where: { id: req.params.id, companyId: req.user.companyId },
      data,
    });
    if (updated.count === 0) {
      res.status(404).json({ error: 'Invoice not found' });
      return;
    }
    const invoice = await prisma.invoice.findFirst({
      where: { id: req.params.id, companyId: req.user.companyId },
    });

    res.json(invoice);
  } catch (err) {
    next(err);
  }
});

router.post('/:id/pdf', async (req, res, next) => {
  try {
    const settings = invoicePdfSettingsSchema.parse(req.body?.settings || {});
    const invoice = await prisma.invoice.findFirst({
      where: { id: req.params.id, companyId: req.user.companyId },
    });

    if (!invoice) {
      res.status(404).json({ error: 'Invoice not found' });
      return;
    }

    const generatedAt = new Date();
    const pdf = await createInvoicePdf({ ...invoice, pdfGeneratedAt: generatedAt }, settings);
    const fileName = `invoice-${String(invoice.publicId || invoice.id).toLowerCase()}.pdf`;
    const updatedInvoice = await prisma.invoice.update({
      where: { id: invoice.id },
      data: {
        pdfFileName: fileName,
        pdfGeneratedAt: generatedAt,
      },
    });

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${fileName}"`);
    res.setHeader('X-Invoice-Pdf-Record', encodedInvoicePdfRecord(updatedInvoice));
    res.send(pdf);
  } catch (err) {
    next(err);
  }
});

router.post('/:id/send-pdf', async (req, res, next) => {
  try {
    const data = sendInvoicePdfSchema.parse(req.body || {});
    const invoice = await prisma.invoice.findFirst({
      where: { id: req.params.id, companyId: req.user.companyId },
    });

    if (!invoice) {
      res.status(404).json({ error: 'Invoice not found' });
      return;
    }

    const generatedAt = new Date();
    const pdf = await createInvoicePdf({ ...invoice, pdfGeneratedAt: generatedAt }, data.settings);
    const smtpSettings = await savedSmtpSettings(req.user.userId, req.user.companyId);
    const invoiceNumber = invoice.publicId || invoice.id;
    const fileName = `invoice-${String(invoiceNumber).toLowerCase()}.pdf`;
    const customerName = invoice.customerName || industryConfig.customerLabel;
    const amount = amountDisplayFromInvoice(invoice);
    const subject = `Invoice ${invoiceNumber} from ${data.settings.companyName || industryConfig.appName}`;
    const text = [
      `Hi ${customerName},`,
      '',
      'Your invoice is attached as a PDF.',
      '',
      `Invoice: ${invoiceNumber}`,
      `Amount: ${amount}`,
      `Terms: ${invoice.terms || data.settings.invoiceTerms || 'Net 15'}`,
      '',
      data.settings.invoicePaymentInstructions || '',
      '',
      data.settings.invoiceFooterText || 'Thank you.',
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

    const updatedInvoice = await prisma.invoice.update({
      where: { id: invoice.id },
      data: {
        pdfFileName: fileName,
        pdfGeneratedAt: generatedAt,
        pdfSentAt: generatedAt,
        pdfSentTo: data.recipient,
      },
    });

    res.json({
      success: true,
      fileName,
      sentTo: data.recipient,
      sentAt: updatedInvoice.pdfSentAt.toISOString(),
      pdfRecord: invoicePdfRecord(updatedInvoice),
      invoice: updatedInvoice,
    });
  } catch (err) {
    next(err);
  }
});

router.delete('/:id', async (req, res, next) => {
  try {
    const deleted = await prisma.invoice.deleteMany({
      where: { id: req.params.id, companyId: req.user.companyId },
    });
    if (deleted.count === 0) {
      res.status(404).json({ error: 'Invoice not found' });
      return;
    }

    res.json({ success: true });
  } catch (err) {
    next(err);
  }
});

router._test = {
  encodedInvoicePdfRecord,
  ensureCompanyCustomer,
  ensureCompanySourceJob,
  invoicePdfRecord,
  invoiceStatuses,
  invoiceWriteData,
  normalizeInvoiceLineItems,
  parseInvoiceWriteData,
};

module.exports = router;
