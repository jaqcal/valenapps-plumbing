const assert = require('node:assert/strict');
const { describe, test } = require('node:test');

process.env.NODE_ENV = 'test';

const refrigerantRoutes = require('../src/routes/refrigerants');
const { assertStorageKeyPrefix, safeStorageFileName } = require('../src/lib/storage');

const {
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
  recordRefrigerantAudit,
  refrigerantAttachmentSchema,
  refrigerantAttachmentUploadUrlSchema,
  refrigerantCylinderSchema,
  refrigerantEventSchema,
  requireRefrigerantManager,
} = refrigerantRoutes._test;

describe('Refrigerant tenant checks', () => {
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

  test('rejects assemblies outside the current company', async () => {
    const client = {
      refrigerantAsset: {
        async findFirst() {
          return null;
        },
      },
    };

    await assert.rejects(
      () => ensureCompanyAsset('asset-2', 'company-1', client),
      (error) =>
        error.message === 'Refrigerant asset not found' &&
        error.status === 404,
    );
  });

  test('checks event membership within the current company', async () => {
    const calls = [];
    const client = {
      refrigerantEvent: {
        async findFirst(args) {
          calls.push(args);
          return { id: 'event-1', companyId: 'company-1', technicianUserId: 'user-1' };
        },
      },
    };
    const req = {
      user: {
        role: 'ADMIN',
        userId: 'admin-1',
        companyId: 'company-1',
      },
    };

    await ensureCompanyEvent('event-1', req, client);

    assert.deepEqual(calls[0], {
      where: { id: 'event-1', companyId: 'company-1' },
      select: { id: true, companyId: true, technicianUserId: true },
    });
  });

  test('limits technician event checks to their own events', async () => {
    const calls = [];
    const client = {
      refrigerantEvent: {
        async findFirst(args) {
          calls.push(args);
          return { id: 'event-1', companyId: 'company-1', technicianUserId: 'user-1' };
        },
      },
    };
    const req = {
      user: {
        role: 'TECHNICIAN',
        userId: 'user-1',
        companyId: 'company-1',
      },
    };

    await ensureCompanyEvent('event-1', req, client);

    assert.deepEqual(calls[0], {
      where: { id: 'event-1', companyId: 'company-1', technicianUserId: 'user-1' },
      select: { id: true, companyId: true, technicianUserId: true },
    });
  });

  test('checks assigned cylinder user membership within the current company', async () => {
    const calls = [];
    const client = {
      user: {
        async findFirst(args) {
          calls.push(args);
          return { id: 'user-1' };
        },
      },
    };

    await ensureCompanyUser('user-1', 'company-1', client);

    assert.deepEqual(calls[0], {
      where: { id: 'user-1', companyId: 'company-1' },
      select: { id: true },
    });
  });

  test('rejects assigned cylinder users outside the current company', async () => {
    const client = {
      user: {
        async findFirst() {
          return null;
        },
      },
    };

    await assert.rejects(
      () => ensureCompanyUser('user-2', 'company-1', client),
      (error) => error.message === 'User not found' && error.status === 404,
    );
  });
});

describe('Refrigerant technician access', () => {
  test('allows technicians to record events on assigned jobs', async () => {
    const client = {
      job: {
        async findFirst(args) {
          assert.deepEqual(args, {
            where: { id: 'job-1', companyId: 'company-1' },
            select: { id: true, assignedUserId: true },
          });
          return { id: 'job-1', assignedUserId: 'user-1' };
        },
      },
    };
    const req = {
      user: {
        role: 'TECHNICIAN',
        userId: 'user-1',
        companyId: 'company-1',
      },
    };

    const job = await ensureCompanyJob('job-1', req, client);

    assert.deepEqual(job, { id: 'job-1', assignedUserId: 'user-1' });
  });

  test('rejects technician events for jobs assigned to another user', async () => {
    const client = {
      job: {
        async findFirst() {
          return { id: 'job-1', assignedUserId: 'user-2' };
        },
      },
    };
    const req = {
      user: {
        role: 'TECHNICIAN',
        userId: 'user-1',
        companyId: 'company-1',
      },
    };

    await assert.rejects(
      () => ensureCompanyJob('job-1', req, client),
      (error) =>
        error.message === 'Technicians can only record backflow events for assigned jobs' &&
        error.status === 403,
    );
  });

  test('restricts asset management to admins and service managers', () => {
    let calledNext = false;
    const req = { user: { role: 'TECHNICIAN' } };
    const res = {
      statusCode: 0,
      body: null,
      status(code) {
        this.statusCode = code;
        return this;
      },
      json(body) {
        this.body = body;
        return this;
      },
    };

    requireRefrigerantManager(req, res, () => {
      calledNext = true;
    });

    assert.equal(calledNext, false);
    assert.equal(res.statusCode, 403);
    assert.deepEqual(res.body, { error: 'Forbidden' });
  });
});

describe('Refrigerant audit log', () => {
  test('builds append-only audit records with tenant and actor context', async () => {
    const calls = [];
    const client = {
      refrigerantAuditLog: {
        async create(args) {
          calls.push(args);
          return { id: 'audit-1', ...args.data };
        },
      },
    };
    const req = {
      user: {
        userId: 'user-1',
        companyId: 'company-1',
      },
    };

    const created = await recordRefrigerantAudit(client, req, {
      action: 'update',
      resourceType: 'event',
      resourceId: 'event-1',
      before: { eventDate: new Date('2026-05-01T00:00:00.000Z') },
      after: { eventDate: new Date('2026-05-02T00:00:00.000Z') },
      metadata: { changedFields: ['eventDate'] },
    });

    assert.equal(created.companyId, 'company-1');
    assert.equal(created.performedByUserId, 'user-1');
    assert.equal(created.resourceType, 'event');
    assert.deepEqual(calls[0].data.before, { eventDate: '2026-05-01T00:00:00.000Z' });
  });

  test('detects changed audit fields without timestamp noise', () => {
    const before = {
      name: 'RTU-1',
      updatedAt: new Date('2026-05-01T00:00:00.000Z'),
      fullChargeLbs: '24.000',
    };
    const after = {
      name: 'RTU-1A',
      updatedAt: new Date('2026-05-02T00:00:00.000Z'),
      fullChargeLbs: '24.000',
    };

    assert.deepEqual(changedFields(before, after), ['name']);
  });

  test('normalizes audit snapshots and validates audit query filters', () => {
    assert.deepEqual(auditSnapshot({ createdAt: new Date('2026-05-01T00:00:00.000Z') }), {
      createdAt: '2026-05-01T00:00:00.000Z',
    });

    const query = auditLogQuerySchema.parse({
      limit: '25',
      resourceType: 'report',
      resourceId: 'refrigerant-report-audit-packet',
    });

    assert.equal(query.limit, 25);
    assert.equal(query.resourceType, 'report');
  });
});

describe('Refrigerant compliance reports', () => {
  test('filters generated report rows by calculated status', () => {
    const report = buildComplianceReport({
      filters: { status: 'Trigger Rate Exceeded' },
      assemblies: [
        {
          id: 'asset-1',
          name: 'Leaky RTU',
          customer: { name: 'Demo Customer' },
          siteName: 'Main Office',
          equipmentType: 'RTU',
          refrigerantType: 'R-22',
          fullChargeLbs: '100',
          category: 'comfort_cooling',
          containsOds: true,
          createdAt: new Date('2026-01-01T12:00:00.000Z'),
        },
        {
          id: 'asset-2',
          name: 'Stable RTU',
          customer: { name: 'Demo Customer' },
          siteName: 'Warehouse',
          equipmentType: 'RTU',
          refrigerantType: 'R-410A',
          fullChargeLbs: '100',
          category: 'comfort_cooling',
          containsOds: false,
          createdAt: new Date('2026-01-01T12:00:00.000Z'),
        },
      ],
      events: [
        {
          assetId: 'asset-1',
          eventType: 'ADDED',
          eventDate: new Date('2026-05-08T12:00:00.000Z'),
          poundsAdded: '20',
        },
        {
          assetId: 'asset-2',
          eventType: 'ADDED',
          eventDate: new Date('2026-05-08T12:00:00.000Z'),
          poundsAdded: '2',
        },
      ],
    });

    assert.equal(report.rows.length, 1);
    assert.equal(report.rows[0].assetName, 'Leaky RTU');
    assert.equal(report.rows[0].status, 'Trigger Rate Exceeded');
    assert.equal(report.totals.assemblies, 1);
  });

  test('only applies federal leak-repair triggers to ODS assemblies at or above 50 lb', () => {
    const report = buildComplianceReport({
      assemblies: [
        {
          id: 'ods-large',
          name: 'ODS Chiller',
          customer: { name: 'Demo Customer' },
          siteName: 'Plant',
          equipmentType: 'Chiller',
          refrigerantType: 'R-22',
          fullChargeLbs: '100',
          category: 'comfort_cooling',
          containsOds: true,
          createdAt: new Date(),
        },
        {
          id: 'hfc-large',
          name: 'HFC Chiller',
          customer: { name: 'Demo Customer' },
          siteName: 'Plant',
          equipmentType: 'Chiller',
          refrigerantType: 'R-410A',
          fullChargeLbs: '100',
          category: 'comfort_cooling',
          containsOds: false,
          createdAt: new Date(),
        },
        {
          id: 'ods-small',
          name: 'Small ODS Split',
          customer: { name: 'Demo Customer' },
          siteName: 'Office',
          equipmentType: 'Split',
          refrigerantType: 'R-22',
          fullChargeLbs: '49',
          category: 'comfort_cooling',
          containsOds: true,
          createdAt: new Date(),
        },
      ],
      events: [
        {
          assetId: 'ods-large',
          eventType: 'ADDED',
          eventDate: new Date('2026-05-08T12:00:00.000Z'),
          poundsAdded: '20',
        },
        {
          assetId: 'hfc-large',
          eventType: 'ADDED',
          eventDate: new Date('2026-05-08T12:00:00.000Z'),
          poundsAdded: '20',
        },
        {
          assetId: 'ods-small',
          eventType: 'ADDED',
          eventDate: new Date('2026-05-08T12:00:00.000Z'),
          poundsAdded: '20',
        },
      ],
    });

    const rowsById = Object.fromEntries(report.rows.map((row) => [row.assetId, row]));

    assert.equal(rowsById['ods-large'].triggerRateApplies, true);
    assert.equal(rowsById['ods-large'].exceedsTriggerRate, true);
    assert.equal(rowsById['ods-large'].status, 'Trigger Rate Exceeded');
    assert.equal(rowsById['hfc-large'].triggerRateApplies, false);
    assert.equal(rowsById['hfc-large'].exceedsTriggerRate, false);
    assert.notEqual(rowsById['hfc-large'].status, 'Trigger Rate Exceeded');
    assert.equal(rowsById['ods-small'].triggerRateApplies, false);
    assert.equal(rowsById['ods-small'].exceedsTriggerRate, false);
    assert.notEqual(rowsById['ods-small'].status, 'Trigger Rate Exceeded');
  });

  test('describes federal leak-repair rule basis for reporting', () => {
    assert.equal(federalLeakRepairChargeThresholdLbs, 50);

    assert.deepEqual(
      complianceRuleForAsset({
        fullChargeLbs: '50',
        category: 'commercial_refrigeration',
        containsOds: true,
      }),
      {
        containsOds: true,
        fullChargeLbs: 50,
        triggerRate: 20,
        triggerRateApplies: true,
        federalLeakRepairApplies: true,
        ruleBasis: 'Backflow assembly annual test rule',
      },
    );

    assert.equal(
      complianceRuleForAsset({
        fullChargeLbs: '120',
        category: 'comfort_cooling',
        containsOds: false,
      }).ruleBasis,
      'Backflow assembly maintenance record',
    );
  });
});

describe('Refrigerant event validation', () => {
  test('accepts cylinder inventory fields and normalizes current pounds', () => {
    const data = refrigerantCylinderSchema.parse({
      tag: 'CYL-410A-01',
      refrigerantType: 'R-410A',
      capacityLbs: '25',
      currentLbs: 0,
      status: 'available',
      location: 'Service van 2',
      assignedTechnicianUserId: '',
      lastServiceDate: '',
    });

    assert.equal(data.capacityLbs, '25.000');
    assert.equal(data.currentLbs, '0.000');
    assert.equal(data.assignedTechnicianUserId, null);
    assert.equal(data.lastServiceDate, null);
  });

  test('rejects negative cylinder quantities and unknown statuses', () => {
    assert.throws(
      () => refrigerantCylinderSchema.parse({
        tag: 'CYL-22-01',
        refrigerantType: 'R-22',
        currentLbs: '-1',
      }),
      /Must be a number/,
    );

    assert.throws(
      () => refrigerantCylinderSchema.parse({
        tag: 'CYL-22-01',
        refrigerantType: 'R-22',
        status: 'missing',
      }),
      /Invalid option/,
    );
  });

  test('accepts backflow event attachment metadata', () => {
    const data = refrigerantAttachmentSchema.parse({
      documentType: 'cylinder_receipt',
      fileName: 'CYL-100-reclaim.pdf',
      mimeType: 'application/pdf',
      fileSize: '2048',
      storageKey: 'companies/company-1/refrigerants/event-1/CYL-100-reclaim.pdf',
      url: 'https://storage.example.com/CYL-100-reclaim.pdf',
    });

    assert.equal(data.documentType, 'cylinder_receipt');
    assert.equal(data.fileName, 'CYL-100-reclaim.pdf');
    assert.equal(data.fileSize, 2048);
  });

  test('accepts backflow event attachment upload URL requests', () => {
    const data = refrigerantAttachmentUploadUrlSchema.parse({
      documentType: 'photo',
      fileName: 'annual test photo.jpg',
      mimeType: 'image/jpeg',
      fileSize: 4096,
    });

    assert.equal(data.documentType, 'photo');
    assert.equal(data.fileName, 'annual test photo.jpg');
    assert.equal(data.mimeType, 'image/jpeg');
  });

  test('sanitizes storage file names', () => {
    assert.equal(
      safeStorageFileName('../CYL 100 reclaim receipt!!.pdf'),
      '..-CYL-100-reclaim-receipt.pdf',
    );
  });

  test('rejects storage keys outside the expected tenant prefix', () => {
    assert.doesNotThrow(() => assertStorageKeyPrefix(
      'companies/company-1/refrigerant-events/event-1/file.pdf',
      'companies/company-1/refrigerant-events/event-1/',
    ));

    assert.throws(
      () => assertStorageKeyPrefix(
        'companies/company-2/refrigerant-events/event-1/file.pdf',
        'companies/company-1/refrigerant-events/event-1/',
      ),
      (error) =>
        error.message === 'Storage key is outside the allowed scope' &&
        error.status === 403,
    );
  });

  test('accepts recovery and transfer quantity fields as decimal strings', () => {
    const data = refrigerantEventSchema.parse({
      assetId: 'asset-1',
      eventType: 'TRANSFERRED',
      eventDate: '2026-05-08',
      poundsRecovered: '12.5',
      poundsTransferred: 4,
      transferRecipient: 'Certified reclaimer',
    });

    assert.equal(data.poundsRecovered, '12.500');
    assert.equal(data.poundsTransferred, '4.000');
  });

  test('normalizes date-only event dates without timezone drift', () => {
    const data = refrigerantEventSchema.parse({
      assetId: 'asset-1',
      eventType: 'VERIFICATION_TEST',
      eventDate: '2026-05-10',
      verificationTestType: 'Follow-up',
      verificationTestResult: 'Passed',
    });

    assert.equal(data.eventDate.toISOString(), '2026-05-10T12:00:00.000Z');
  });

  test('requires pounds added for refrigerant added events', () => {
    assert.throws(
      () => refrigerantEventSchema.parse({
        assetId: 'asset-1',
        eventType: 'ADDED',
        eventDate: '2026-05-08',
      }),
      /Pounds added is required/,
    );
  });

  test('requires recovery quantity and handling detail for recovery events', () => {
    assert.throws(
      () => refrigerantEventSchema.parse({
        assetId: 'asset-1',
        eventType: 'RECOVERED',
        eventDate: '2026-05-08',
        poundsRecovered: '2.5',
      }),
      /cylinder tag or disposal location/,
    );

    const data = refrigerantEventSchema.parse({
      assetId: 'asset-1',
      eventType: 'RECOVERED',
      eventDate: '2026-05-08',
      poundsRecovered: '2.5',
      cylinderTag: 'CYL-100',
    });

    assert.equal(data.poundsRecovered, '2.500');
    assert.equal(data.cylinderTag, 'CYL-100');
  });

  test('requires transfer recipient for transfer events', () => {
    assert.throws(
      () => refrigerantEventSchema.parse({
        assetId: 'asset-1',
        eventType: 'TRANSFERRED',
        eventDate: '2026-05-08',
        poundsTransferred: '1.5',
      }),
      /Transfer recipient is required/,
    );
  });

  test('requires method for annual tests', () => {
    assert.throws(
      () => refrigerantEventSchema.parse({
        assetId: 'asset-1',
        eventType: 'LEAK_INSPECTION',
        eventDate: '2026-05-08',
      }),
      /Leak inspection method is required/,
    );
  });

  test('requires type and result for verification tests', () => {
    assert.throws(
      () => refrigerantEventSchema.parse({
        assetId: 'asset-1',
        eventType: 'VERIFICATION_TEST',
        eventDate: '2026-05-08',
        verificationTestType: 'Follow-up',
      }),
      /Verification result is required/,
    );
  });

  test('requires recovered quantity and location for disposal events', () => {
    assert.throws(
      () => refrigerantEventSchema.parse({
        assetId: 'asset-1',
        eventType: 'DISPOSAL',
        eventDate: '2026-05-08',
        poundsRecovered: '3',
      }),
      /Disposal location is required/,
    );
  });
});

describe('Refrigerant event audit packet', () => {
  test('exports event details and attachment references as a PDF buffer', async () => {
    const pdf = await refrigerantEventAuditPacketPdf({
      id: 'event-1',
      eventType: 'ADDED',
      eventDate: new Date('2026-05-08T12:00:00.000Z'),
      refrigerantType: 'R-22',
      poundsAdded: '3.250',
      cylinderTag: 'CYL-100',
      notes: 'Added after leak repair.',
      createdAt: new Date('2026-05-08T12:30:00.000Z'),
      updatedAt: new Date('2026-05-08T12:30:00.000Z'),
      asset: {
        name: 'Server Room CRAC',
        customer: { name: 'Demo Customer' },
        siteName: 'Main Office',
        equipmentType: 'CRAC',
        refrigerantType: 'R-22',
        fullChargeLbs: '52.000',
        containsOds: true,
      },
      job: {
        publicId: 'J-1001',
        customerName: 'Demo Customer',
        type: 'Leak repair',
      },
      technicianUser: {
        firstName: 'Jane',
        lastName: 'Tech',
        email: 'jane@example.com',
        technicianProfile: {
          certificationType: 'EPA 608 Universal',
          certificationNumber: 'EPA-123',
        },
      },
      attachments: [
        {
          documentType: 'leak_inspection_proof',
          fileName: 'leak-proof.jpg',
          fileSize: 4096,
          storageKey: 'companies/company-1/refrigerants/event-1/leak-proof.jpg',
          downloadUrl: 'https://storage.example.com/signed/leak-proof.jpg',
          downloadUrlExpiresIn: 300,
        },
      ],
    }, { companyName: 'Demo Service' });

    assert.equal(Buffer.isBuffer(pdf), true);
    assert.equal(pdf.subarray(0, 4).toString(), '%PDF');
    assert.ok(pdf.length > 1000);
  });

  test('exports filtered report audit packet as a PDF buffer', async () => {
    const report = buildComplianceReport({
      filters: { status: 'Trigger Rate Exceeded' },
      assemblies: [
        {
          id: 'asset-1',
          name: 'Leaky RTU',
          customer: { name: 'Demo Customer' },
          siteName: 'Main Office',
          equipmentType: 'RTU',
          refrigerantType: 'R-22',
          fullChargeLbs: '100',
          category: 'comfort_cooling',
          containsOds: true,
          createdAt: new Date('2026-01-01T12:00:00.000Z'),
        },
      ],
      events: [
        {
          id: 'event-1',
          assetId: 'asset-1',
          eventType: 'ADDED',
          eventDate: new Date('2026-05-08T12:00:00.000Z'),
          refrigerantType: 'R-22',
          poundsAdded: '20',
          poundsRecovered: '0',
        },
      ],
    });
    const pdf = await complianceAuditPacketPdf(report, [
      {
        id: 'event-1',
        eventType: 'ADDED',
        eventDate: new Date('2026-05-08T12:00:00.000Z'),
        refrigerantType: 'R-22',
        poundsAdded: '20',
        poundsRecovered: '0',
        asset: {
          name: 'Leaky RTU',
          refrigerantType: 'R-22',
        },
        attachments: [
          {
            documentType: 'invoice',
            fileName: 'invoice.pdf',
            downloadUrl: 'https://storage.example.com/signed/invoice.pdf',
            downloadUrlExpiresIn: 300,
          },
        ],
      },
    ], { companyName: 'Demo Service' });

    assert.equal(Buffer.isBuffer(pdf), true);
    assert.equal(pdf.subarray(0, 4).toString(), '%PDF');
    assert.ok(pdf.length > 1000);
  });
});

describe('Refrigerant monthly compliance report', () => {
  test('groups recovered pounds by refrigerant type for the selected month', () => {
    const report = buildMonthlyRecoveryReport({
      month: '2026-05',
      events: [
        {
          id: 'event-1',
          eventDate: new Date('2026-05-02T12:00:00.000Z'),
          refrigerantType: 'R-410A',
          poundsRecovered: '2.250',
          cylinderTag: 'CYL-1',
          asset: { name: 'RTU-1' },
          job: { publicId: 'J-1001' },
        },
        {
          id: 'event-2',
          eventDate: new Date('2026-05-12T12:00:00.000Z'),
          refrigerantType: 'R-410A',
          poundsRecovered: '1.750',
        },
        {
          id: 'event-3',
          eventDate: new Date('2026-05-20T12:00:00.000Z'),
          refrigerantType: 'R-22',
          poundsRecovered: '5',
        },
        {
          id: 'event-4',
          eventDate: new Date('2026-04-30T12:00:00.000Z'),
          refrigerantType: 'R-410A',
          poundsRecovered: '99',
        },
        {
          id: 'event-5',
          eventDate: new Date('2026-05-21T12:00:00.000Z'),
          refrigerantType: 'R-448A',
          poundsRecovered: null,
        },
      ],
    });

    assert.equal(report.month, '2026-05');
    assert.deepEqual(report.totals, {
      poundsRecovered: 9,
      eventCount: 3,
      refrigerantTypes: 2,
    });
    assert.deepEqual(report.byRefrigerant, [
      { refrigerantType: 'R-22', poundsRecovered: 5, eventCount: 1 },
      { refrigerantType: 'R-410A', poundsRecovered: 4, eventCount: 2 },
    ]);
    assert.equal(report.rows.length, 3);
    assert.equal(report.rows[1].assetName, 'RTU-1');
    assert.equal(report.rows[1].jobPublicId, 'J-1001');
  });

  test('exports monthly compliance details as CSV', () => {
    const csv = monthlyRecoveryReportCsv({
      month: '2026-05',
      totals: {
        poundsRecovered: 4,
        eventCount: 2,
        refrigerantTypes: 1,
      },
      byRefrigerant: [
        { refrigerantType: 'R-410A', poundsRecovered: 4, eventCount: 2 },
      ],
      rows: [
        {
          eventDate: '2026-05-02',
          assetName: 'RTU-1',
          jobPublicId: 'J-1001',
          refrigerantType: 'R-410A',
          poundsRecovered: 2.25,
          cylinderTag: 'CYL-1',
          transferRecipient: 'Certified reclaimer',
          disposalLocation: '',
          notes: 'Recovered during repair',
        },
      ],
    });

    assert.match(csv, /^Month,2026-05/m);
    assert.match(csv, /^R-410A,4.000,2/m);
    assert.match(csv, /^2026-05-02,RTU-1,J-1001,R-410A,2.250,CYL-1,Certified reclaimer,,Recovered during repair/m);
  });
});
