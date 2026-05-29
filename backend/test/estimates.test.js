const assert = require('node:assert/strict');
const { describe, test } = require('node:test');

process.env.NODE_ENV = 'test';

const estimateRoutes = require('../src/routes/estimates');
const {
  encodedEstimatePdfRecord,
  ensureCompanyCustomer,
  estimatePdfRecord,
} = estimateRoutes._test;

describe('Estimate tenant checks', () => {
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
});

describe('Estimate PDF records', () => {
  test('maps persisted estimate PDF and send metadata into a UI record', () => {
    const estimate = {
      id: 'estimate-1',
      publicId: 'EST-2220',
      pdfFileName: 'estimate-est-2220.pdf',
      pdfGeneratedAt: new Date('2026-05-07T12:00:00.000Z'),
      pdfSentAt: new Date('2026-05-07T12:05:00.000Z'),
      pdfSentTo: 'customer@example.com',
    };

    assert.deepEqual(estimatePdfRecord(estimate), {
      fileName: 'estimate-est-2220.pdf',
      generatedAt: '2026-05-07T12:00:00.000Z',
      sentAt: '2026-05-07T12:05:00.000Z',
      sentTo: 'customer@example.com',
      estimateId: 'estimate-1',
      estimateNumber: 'EST-2220',
    });
  });

  test('encodes PDF records for download response headers', () => {
    const estimate = {
      id: 'estimate-1',
      publicId: 'EST-2220',
      pdfGeneratedAt: new Date('2026-05-07T12:00:00.000Z'),
    };

    const decoded = JSON.parse(Buffer.from(encodedEstimatePdfRecord(estimate), 'base64').toString('utf8'));

    assert.equal(decoded.fileName, 'estimate-est-2220.pdf');
    assert.equal(decoded.generatedAt, '2026-05-07T12:00:00.000Z');
    assert.equal(decoded.estimateId, 'estimate-1');
    assert.equal(decoded.estimateNumber, 'EST-2220');
  });
});
