const assert = require('node:assert/strict');
const { describe, test } = require('node:test');
const { ZodError } = require('zod');

process.env.NODE_ENV = 'test';

const invoiceRoutes = require('../src/routes/invoices');
const {
  encodedInvoicePdfRecord,
  ensureCompanyCustomer,
  ensureCompanySourceJob,
  invoicePdfRecord,
  invoiceStatuses,
  parseInvoiceWriteData,
} = invoiceRoutes._test;

describe('Invoice validation', () => {
  test('accepts only supported invoice statuses', () => {
    assert.deepEqual(invoiceStatuses, ['Ready', 'Sent', 'Paid', 'Blocked']);

    const valid = parseInvoiceWriteData({
      customerName: 'Acme Service',
      status: 'Sent',
      value: '$125.45',
    });

    assert.equal(valid.status, 'Sent');
    assert.equal(valid.amountCents, 12545);

    assert.throws(
      () => parseInvoiceWriteData({
        customerName: 'Acme Service',
        status: 'Refunded',
        value: '$125.45',
      }),
      ZodError,
    );
  });

  test('derives amount cents on the server and ignores client-supplied cents', () => {
    const data = parseInvoiceWriteData({
      customerName: 'Acme Service',
      status: 'Ready',
      value: '$1,234.567',
      amountCents: 1,
    });

    assert.equal(data.amountCents, 123457);
    assert.equal(data.value, '$1,234.567');
  });

  test('derives amount cents from itemized invoice rows', () => {
    const data = parseInvoiceWriteData({
      customerName: 'Acme Service',
      status: 'Ready',
      value: '$1.00',
      lineItems: [
        { description: 'Capacitor', quantity: 2, unitCost: '$87.50' },
        { description: 'Diagnostic labor', quantity: 1, unitCost: '$125' },
      ],
    });

    assert.equal(data.amountCents, 30000);
    assert.equal(data.value, '$300.00');
    assert.deepEqual(data.lineItems, [
      { description: 'Capacitor', quantity: 2, unitCost: '$87.50', total: '$175.00' },
      { description: 'Diagnostic labor', quantity: 1, unitCost: '$125.00', total: '$125.00' },
    ]);
  });

  test('does not rewrite amount cents on partial updates without a value', () => {
    const data = parseInvoiceWriteData({ status: 'Paid' }, { partial: true });

    assert.deepEqual(data, { status: 'Paid' });
  });

  test('rejects values too large for integer cents storage', () => {
    assert.throws(
      () => parseInvoiceWriteData({
        customerName: 'Acme Service',
        status: 'Ready',
        value: '$999999999999.99',
      }),
      (error) =>
        error.message === 'Invoice amount is too large' &&
        error.status === 400,
    );
  });
});

describe('Invoice tenant checks', () => {
  test('checks customer membership within the current company', async () => {
    const calls = [];
    const client = {
      customer: {
        async findFirst(args) {
          calls.push(args);
          return { id: 'customer-1' };
        },
      },
    };

    await ensureCompanyCustomer('customer-1', 'company-1', client);

    assert.deepEqual(calls[0], {
      where: { id: 'customer-1', companyId: 'company-1' },
      select: { id: true },
    });
  });

  test('rejects customers outside the current company', async () => {
    const client = {
      customer: {
        async findFirst() {
          return null;
        },
      },
    };

    await assert.rejects(
      () => ensureCompanyCustomer('customer-2', 'company-1', client),
      (error) =>
        error.message === 'Customer not found' &&
        error.status === 404,
    );
  });

  test('checks source job membership within the current company', async () => {
    const calls = [];
    const client = {
      job: {
        async findFirst(args) {
          calls.push(args);
          return { id: 'job-1' };
        },
      },
    };

    await ensureCompanySourceJob('job-1', 'company-1', client);

    assert.deepEqual(calls[0], {
      where: {
        companyId: 'company-1',
        OR: [
          { id: 'job-1' },
          { publicId: 'job-1' },
        ],
      },
      select: { id: true },
    });
  });

  test('rejects source jobs outside the current company', async () => {
    const client = {
      job: {
        async findFirst() {
          return null;
        },
      },
    };

    await assert.rejects(
      () => ensureCompanySourceJob('job-2', 'company-1', client),
      (error) =>
        error.message === 'Source job not found' &&
        error.status === 404,
    );
  });
});

describe('Invoice PDF records', () => {
  test('maps persisted invoice PDF and send metadata into a UI record', () => {
    const invoice = {
      id: 'invoice-1',
      publicId: 'INV-3200',
      pdfFileName: 'invoice-inv-3200.pdf',
      pdfGeneratedAt: new Date('2026-05-07T12:00:00.000Z'),
      pdfSentAt: new Date('2026-05-07T12:05:00.000Z'),
      pdfSentTo: 'customer@example.com',
    };

    assert.deepEqual(invoicePdfRecord(invoice), {
      fileName: 'invoice-inv-3200.pdf',
      generatedAt: '2026-05-07T12:00:00.000Z',
      sentAt: '2026-05-07T12:05:00.000Z',
      sentTo: 'customer@example.com',
      invoiceId: 'invoice-1',
      invoiceNumber: 'INV-3200',
    });
  });

  test('encodes PDF records for download response headers', () => {
    const invoice = {
      id: 'invoice-1',
      publicId: 'INV-3200',
      pdfGeneratedAt: new Date('2026-05-07T12:00:00.000Z'),
    };

    const decoded = JSON.parse(Buffer.from(encodedInvoicePdfRecord(invoice), 'base64').toString('utf8'));

    assert.equal(decoded.fileName, 'invoice-inv-3200.pdf');
    assert.equal(decoded.generatedAt, '2026-05-07T12:00:00.000Z');
    assert.equal(decoded.invoiceId, 'invoice-1');
    assert.equal(decoded.invoiceNumber, 'INV-3200');
  });
});
