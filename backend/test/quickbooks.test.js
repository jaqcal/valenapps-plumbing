const assert = require('node:assert/strict');
const { afterEach, describe, test } = require('node:test');

process.env.NODE_ENV = 'test';

const quickbooks = require('../src/lib/quickbooks');
const {
  setQuickBooksTestOverrides,
  resetQuickBooksTestOverrides,
  buildQuickBooksInvoicePayload,
  paymentStatusFromQuickBooksInvoice,
  quickBooksPaymentData,
  localStatusFromQuickBooksInvoice,
  persistQuickBooksPaymentInvoiceLinks,
  handleQuickBooksPaymentWebhookEvent,
  mapQuickBooksCustomerToValen,
  quickBooksImportAction,
  nameSimilarity,
  selectedQuickBooksCustomerIdSet,
  mapQuickBooksInvoiceToValen,
  quickBooksInvoiceImportAction,
  selectedQuickBooksInvoiceIdSet,
  webhookStaleProcessingMs,
} = quickbooks._test;

afterEach(() => {
  resetQuickBooksTestOverrides();
});

function clone(value) {
  return JSON.parse(JSON.stringify(value));
}

function makeWebhookPrisma(events) {
  const byId = new Map(events.map((event) => [event.id, { ...event }]));

  function matchesProcessable(event) {
    if (event.attempts >= 5) return false;
    if (['PENDING', 'FAILED'].includes(event.status)) return true;
    if (event.status !== 'PROCESSING') return false;
    return new Date(event.processingAt).getTime() < Date.now() - webhookStaleProcessingMs;
  }

  function applyData(event, data) {
    for (const [key, value] of Object.entries(data)) {
      if (value && typeof value === 'object' && 'increment' in value) {
        event[key] = Number(event[key] || 0) + value.increment;
      } else {
        event[key] = value;
      }
    }
  }

  return {
    store: byId,
    quickBooksWebhookEvent: {
      async findUnique({ where }) {
        const event = byId.get(where.id);
        return event ? { ...event } : null;
      },
      async findMany({ where, orderBy, take }) {
        let rows = [...byId.values()].filter(matchesProcessable);
        if (where?.attempts?.lt !== undefined) {
          rows = rows.filter((event) => event.attempts < where.attempts.lt);
        }
        if (orderBy?.receivedAt === 'asc') {
          rows.sort((a, b) => new Date(a.receivedAt) - new Date(b.receivedAt));
        }
        return rows.slice(0, take).map((event) => ({ ...event }));
      },
      async updateMany({ where, data }) {
        const event = byId.get(where.id);
        if (!event || !matchesProcessable(event)) return { count: 0 };
        applyData(event, data);
        return { count: 1 };
      },
      async update({ where, data }) {
        const event = byId.get(where.id);
        applyData(event, data);
        return { ...event };
      },
    },
  };
}

function makePaymentPrisma({ invoices = [], links = [] } = {}) {
  const invoiceRows = invoices.map((invoice) => ({ ...invoice }));
  const linkRows = links.map((link) => ({ ...link }));

  function linkMatchesWhere(link, where) {
    if (where.companyId && link.companyId !== where.companyId) return false;
    if (where.quickBooksPaymentId && link.quickBooksPaymentId !== where.quickBooksPaymentId) {
      return false;
    }
    if (where.deletedAt === null && link.deletedAt !== null) return false;
    if (where.quickBooksInvoiceId?.notIn?.includes(link.quickBooksInvoiceId)) return false;
    if (where.id?.in && !where.id.in.includes(link.id)) return false;
    return true;
  }

  return {
    links: linkRows,
    invoice: {
      async findFirst({ where, select }) {
        const invoice = invoiceRows.find((item) => {
          if (where.id && item.id !== where.id) return false;
          if (where.companyId && item.companyId !== where.companyId) return false;
          if (where.quickBooksInvoiceId && item.quickBooksInvoiceId !== where.quickBooksInvoiceId) {
            return false;
          }
          return true;
        });
        if (!invoice) return null;
        if (!select) return { ...invoice };
        return Object.fromEntries(
          Object.keys(select).map((key) => [key, invoice[key]]),
        );
      },
    },
    quickBooksPaymentInvoiceLink: {
      async upsert({ where, create, update }) {
        const key = where.companyId_quickBooksPaymentId_quickBooksInvoiceId;
        let link = linkRows.find((item) =>
          item.companyId === key.companyId &&
          item.quickBooksPaymentId === key.quickBooksPaymentId &&
          item.quickBooksInvoiceId === key.quickBooksInvoiceId);

        if (!link) {
          link = {
            id: `link-${linkRows.length + 1}`,
            deletedAt: null,
            lastSeenAt: new Date(),
            ...create,
          };
          linkRows.push(link);
        } else {
          Object.assign(link, update);
        }

        return { ...link };
      },
      async findMany({ where }) {
        return linkRows.filter((link) => linkMatchesWhere(link, where)).map((link) => ({ ...link }));
      },
      async updateMany({ where, data }) {
        const matches = linkRows.filter((link) => linkMatchesWhere(link, where));
        for (const link of matches) {
          Object.assign(link, data);
        }
        return { count: matches.length };
      },
    },
  };
}

describe('QuickBooks invoice payload mapping', () => {
  test('maps Valen invoice data into a QuickBooks invoice payload', () => {
    const payload = buildQuickBooksInvoicePayload(
      {
        id: 'invoice-1',
        publicId: 'INV-1001',
        sourceJobId: 'JOB-55',
        value: '$999.99',
        amountCents: 123457,
        workDone: 'Replaced capacitor and tested system',
        problemDescription: 'No cooling',
        notes: 'Customer prefers email',
      },
      { value: 'qb-customer-1', name: 'Acme Service' },
      { value: 'qb-item-1', name: 'Service' },
    );

    assert.deepEqual(payload.CustomerRef, { value: 'qb-customer-1', name: 'Acme Service' });
    assert.equal(payload.Line[0].Amount, 1234.57);
    assert.equal(payload.Line[0].Description, 'Replaced capacitor and tested system');
    assert.deepEqual(payload.Line[0].SalesItemLineDetail, {
      ItemRef: { value: 'qb-item-1', name: 'Service' },
      Qty: 1,
      UnitPrice: 1234.57,
    });
    assert.match(payload.PrivateNote, /Valen invoice INV-1001/);
    assert.match(payload.PrivateNote, /Source job JOB-55/);
    assert.match(payload.PrivateNote, /Customer prefers email/);
  });

  test('maps itemized invoice rows into QuickBooks invoice lines', () => {
    const payload = buildQuickBooksInvoicePayload(
      {
        id: 'invoice-2',
        publicId: 'INV-1002',
        amountCents: 30000,
        lineItems: [
          { description: 'Capacitor', quantity: 2, unitCost: '$87.50', total: '$175.00' },
          { description: 'Diagnostic labor', quantity: 1, unitCost: '$125.00', total: '$125.00' },
        ],
      },
      { value: 'qb-customer-1', name: 'Acme Service' },
      { value: 'qb-item-1', name: 'Service' },
    );

    assert.equal(payload.Line.length, 2);
    assert.deepEqual(payload.Line.map((line) => line.Description), [
      'Capacitor',
      'Diagnostic labor',
    ]);
    assert.deepEqual(payload.Line.map((line) => line.Amount), [175, 125]);
    assert.deepEqual(payload.Line.map((line) => line.SalesItemLineDetail.Qty), [2, 1]);
    assert.deepEqual(payload.Line.map((line) => line.SalesItemLineDetail.UnitPrice), [87.5, 125]);
  });
});

describe('QuickBooks customer import mapping', () => {
  test('maps QuickBooks customer fields into Valen customer fields', () => {
    const customer = mapQuickBooksCustomerToValen({
      Id: '123',
      SyncToken: '4',
      DisplayName: 'Acme Mechanical',
      GivenName: 'Ava',
      FamilyName: 'Taylor',
      PrimaryEmailAddr: { Address: 'ava@example.com' },
      PrimaryPhone: { FreeFormNumber: '555-444-3333' },
      BillAddr: {
        Line1: '100 State St',
        City: 'San Diego',
        CountrySubDivisionCode: 'CA',
        PostalCode: '92101',
      },
      Notes: 'Prefers morning service',
    });

    assert.equal(customer.name, 'Acme Mechanical');
    assert.equal(customer.contactName, 'Ava Taylor');
    assert.equal(customer.email, 'ava@example.com');
    assert.equal(customer.phone, '555-444-3333');
    assert.equal(customer.address, '100 State St');
    assert.equal(customer.city, 'San Diego');
    assert.equal(customer.state, 'CA');
    assert.equal(customer.zip, '92101');
    assert.equal(customer.notes, 'Prefers morning service');
    assert.equal(customer.quickBooksCustomerId, '123');
    assert.equal(customer.quickBooksSyncToken, '4');
    assert.equal(customer.quickBooksSyncStatus, 'SYNCED');
    assert.ok(customer.quickBooksLastSyncedAt instanceof Date);
  });

  test('flags similar customers as possible duplicates instead of safe creates', () => {
    const action = quickBooksImportAction(
      {
        name: 'Acme Service LLC',
        email: '',
        phone: '555-111-2222',
        address: '123 Main St',
        city: 'San Diego',
        state: 'CA',
        zip: '92101',
        quickBooksCustomerId: 'qb-acme',
      },
      [{
        id: 'valen-acme',
        name: 'Acme Service',
        email: '',
        phone: '5551112222',
        address: '123 Main Street',
        city: 'San Diego',
        state: 'CA',
        zip: '92101',
        quickBooksCustomerId: null,
      }],
    );

    assert.equal(action.action, 'possible_duplicate');
    assert.equal(action.existingCustomer.id, 'valen-acme');
  });

  test('keeps exact email matches as safe updates', () => {
    const action = quickBooksImportAction(
      {
        name: 'Acme Service LLC',
        email: 'billing@acme.example',
        quickBooksCustomerId: 'qb-acme',
      },
      [{
        id: 'valen-acme',
        name: 'Acme Service',
        email: 'billing@acme.example',
        quickBooksCustomerId: null,
      }],
    );

    assert.equal(action.action, 'update');
    assert.equal(action.matchReason, 'email');
  });

  test('scores close customer names above unrelated names', () => {
    assert.ok(nameSimilarity('Acme Service LLC', 'Acme Service') > 0.9);
    assert.ok(nameSimilarity('Acme Service LLC', 'Harbor Coffee') < 0.5);
  });

  test('distinguishes absent import selection from an empty selection', () => {
    assert.equal(selectedQuickBooksCustomerIdSet({}), null);

    const emptySelection = selectedQuickBooksCustomerIdSet({ quickBooksCustomerIds: [] });
    assert.ok(emptySelection instanceof Set);
    assert.equal(emptySelection.size, 0);

    const selected = selectedQuickBooksCustomerIdSet({
      quickBooksCustomerIds: [' qb-1 ', '', null, 'qb-2'],
    });
    assert.deepEqual([...selected], ['qb-1', 'qb-2']);
  });
});

describe('QuickBooks connection realm ownership', () => {
  const tokenResponse = {
    access_token: 'access-token',
    refresh_token: 'refresh-token',
    expires_in: 3600,
    x_refresh_token_expires_in: 86400,
  };

  test('only blocks realms that are already connected to another company', async () => {
    const calls = [];
    const client = {
      quickBooksConnection: {
        async findFirst(query) {
          calls.push(query);
          return null;
        },
        async upsert({ create }) {
          return { id: 'connection-1', ...create };
        },
      },
    };

    const connection = await quickbooks.saveConnectionFromTokenResponse(
      'company-new',
      'realm-1',
      tokenResponse,
      client,
    );

    assert.equal(calls[0].where.status, 'CONNECTED');
    assert.equal(connection.companyId, 'company-new');
    assert.equal(connection.realmId, 'realm-1');
  });

  test('rejects a realm connected to another company', async () => {
    const client = {
      quickBooksConnection: {
        async findFirst() {
          return { companyId: 'company-existing' };
        },
        async upsert() {
          throw new Error('should not upsert');
        },
      },
    };

    await assert.rejects(
      () => quickbooks.saveConnectionFromTokenResponse(
        'company-new',
        'realm-1',
        tokenResponse,
        client,
      ),
      /already connected/,
    );
  });
});

describe('QuickBooks invoice import mapping', () => {
  test('maps QuickBooks invoice fields into Valen invoice fields', () => {
    const invoice = mapQuickBooksInvoiceToValen(
      {
        Id: 'qb-invoice-1',
        SyncToken: '7',
        DocNumber: '1205',
        CustomerRef: { value: 'qb-customer-1', name: 'Acme Service' },
        TotalAmt: 450.5,
        Balance: 0,
        EmailStatus: 'EmailSent',
        SalesTermRef: { name: 'Net 30' },
        PrivateNote: 'QB note',
        Line: [{ Description: 'Replaced blower motor' }],
      },
      { id: 'customer-1', name: 'Acme Service' },
    );

    assert.equal(invoice.publicId, 'QB-1205');
    assert.equal(invoice.customerId, 'customer-1');
    assert.equal(invoice.customerName, 'Acme Service');
    assert.equal(invoice.status, 'Paid');
    assert.equal(invoice.value, '$450.50');
    assert.equal(invoice.amountCents, 45050);
    assert.equal(invoice.terms, 'Net 30');
    assert.equal(invoice.workDone, 'Replaced blower motor');
    assert.equal(invoice.quickBooksInvoiceId, 'qb-invoice-1');
    assert.equal(invoice.quickBooksSyncToken, '7');
    assert.equal(invoice.paymentStatus, 'PAID');
  });

  test('flags existing invoice numbers as possible duplicates', () => {
    const action = quickBooksInvoiceImportAction(
      {
        publicId: 'QB-1205',
        quickBooksInvoiceId: 'qb-invoice-1',
      },
      [{
        id: 'invoice-1',
        publicId: 'QB-1205',
        quickBooksInvoiceId: null,
      }],
    );

    assert.equal(action.action, 'possible_duplicate');
    assert.equal(action.matchReason, 'invoice number');
  });

  test('keeps exact QuickBooks invoice ID matches as safe updates', () => {
    const action = quickBooksInvoiceImportAction(
      {
        publicId: 'QB-1205',
        quickBooksInvoiceId: 'qb-invoice-1',
      },
      [{
        id: 'invoice-1',
        publicId: 'INV-3200',
        quickBooksInvoiceId: 'qb-invoice-1',
      }],
    );

    assert.equal(action.action, 'update');
    assert.equal(action.matchReason, 'QuickBooks ID');
  });

  test('distinguishes absent invoice import selection from an empty selection', () => {
    assert.equal(selectedQuickBooksInvoiceIdSet({}), null);

    const emptySelection = selectedQuickBooksInvoiceIdSet({ quickBooksInvoiceIds: [] });
    assert.ok(emptySelection instanceof Set);
    assert.equal(emptySelection.size, 0);

    const selected = selectedQuickBooksInvoiceIdSet({
      quickBooksInvoiceIds: [' qb-invoice-1 ', '', null, 'qb-invoice-2'],
    });
    assert.deepEqual([...selected], ['qb-invoice-1', 'qb-invoice-2']);
  });
});

describe('QuickBooks invoice status mapping', () => {
  test('maps paid, partial, unpaid, void, and deleted states', () => {
    assert.equal(paymentStatusFromQuickBooksInvoice({ Balance: 0, TotalAmt: 250 }), 'PAID');
    assert.equal(paymentStatusFromQuickBooksInvoice({ Balance: 50, TotalAmt: 250 }), 'PARTIAL');
    assert.equal(paymentStatusFromQuickBooksInvoice({ Balance: 250, TotalAmt: 250 }), 'UNPAID');
    assert.equal(paymentStatusFromQuickBooksInvoice({ TxnStatus: 'Voided', Balance: 0, TotalAmt: 250 }), 'VOID');
    assert.equal(paymentStatusFromQuickBooksInvoice({ TxnStatus: 'Deleted', Balance: 0, TotalAmt: 250 }), 'DELETED');
  });

  test('maps QuickBooks status into local invoice status and payment fields', () => {
    assert.equal(localStatusFromQuickBooksInvoice({ Balance: 0, TotalAmt: 100 }, 'Sent'), 'Paid');
    assert.equal(localStatusFromQuickBooksInvoice({ Balance: 100, TotalAmt: 100 }, 'Paid'), 'Sent');
    assert.equal(localStatusFromQuickBooksInvoice({ TxnStatus: 'Voided' }, 'Paid'), 'Blocked');

    const paidData = quickBooksPaymentData({ Balance: 0, TotalAmt: 100 }, {});
    assert.equal(paidData.paymentStatus, 'PAID');
    assert.equal(paidData.quickBooksBalance, '0.00');
    assert.equal(paidData.quickBooksTotalAmount, '100.00');
    assert.ok(paidData.quickBooksPaidAt instanceof Date);

    const unpaidData = quickBooksPaymentData({ Balance: 100, TotalAmt: 100 }, { quickBooksPaidAt: new Date() });
    assert.equal(unpaidData.paymentStatus, 'UNPAID');
    assert.equal(unpaidData.quickBooksPaidAt, null);
  });
});

describe('QuickBooks webhook queue processing', () => {
  test('records failed attempts and allows retry processing', async () => {
    const prisma = makeWebhookPrisma([
      {
        id: 'event-1',
        status: 'PENDING',
        attempts: 0,
        payload: { eventNotifications: [] },
        receivedAt: new Date().toISOString(),
        processingAt: null,
        lastError: null,
      },
    ]);
    let shouldFail = true;
    setQuickBooksTestOverrides({
      prisma,
      processQuickBooksWebhookPayload: async () => {
        if (shouldFail) throw new Error('temporary QuickBooks failure');
        return { notifications: 1, handled: 1, skipped: 0, results: [] };
      },
    });

    const failed = await quickbooks.processQuickBooksWebhookEvent('event-1');
    assert.equal(failed.status, 'FAILED');
    assert.equal(failed.attempts, 1);
    assert.equal(failed.lastError, 'temporary QuickBooks failure');

    shouldFail = false;
    const retried = await quickbooks.processQuickBooksWebhookEvent('event-1');
    assert.equal(retried.status, 'PROCESSED');
    assert.equal(retried.attempts, 2);
    assert.equal(retried.result.handled, 1);
  });

  test('recovers stale PROCESSING events through the pending worker', async () => {
    const prisma = makeWebhookPrisma([
      {
        id: 'event-stale',
        status: 'PROCESSING',
        attempts: 1,
        payload: { eventNotifications: [] },
        receivedAt: new Date(Date.now() - 10_000).toISOString(),
        processingAt: new Date(Date.now() - webhookStaleProcessingMs - 10_000).toISOString(),
        lastError: null,
      },
    ]);
    setQuickBooksTestOverrides({
      prisma,
      processQuickBooksWebhookPayload: async () => ({
        notifications: 1,
        handled: 1,
        skipped: 0,
        results: [],
      }),
    });

    const results = await quickbooks.processPendingQuickBooksWebhookEvents();
    assert.equal(results.length, 1);
    assert.equal(results[0].status, 'PROCESSED');
    assert.equal(results[0].attempts, 2);
  });
});

describe('QuickBooks payment-to-invoice links', () => {
  test('persists payment links and marks removed links inactive', async () => {
    const prisma = makePaymentPrisma({
      invoices: [
        { id: 'invoice-1', companyId: 'company-1', quickBooksInvoiceId: 'qb-invoice-1' },
        { id: 'invoice-2', companyId: 'company-1', quickBooksInvoiceId: 'qb-invoice-2' },
      ],
      links: [
        {
          id: 'link-old',
          companyId: 'company-1',
          quickBooksPaymentId: 'qb-payment-1',
          quickBooksInvoiceId: 'qb-invoice-2',
          invoiceId: 'invoice-2',
          deletedAt: null,
        },
      ],
    });
    setQuickBooksTestOverrides({ prisma });

    const result = await persistQuickBooksPaymentInvoiceLinks(
      'company-1',
      {
        Id: 'qb-payment-1',
        SyncToken: '4',
        Line: [
          {
            Amount: 75,
            LinkedTxn: [{ TxnType: 'Invoice', TxnId: 'qb-invoice-1' }],
          },
          {
            Amount: 25,
            LinkedTxn: [{ TxnType: 'Invoice', TxnId: 'qb-invoice-1' }],
          },
        ],
      },
      'update',
    );

    assert.equal(result.activeLinks.length, 1);
    assert.equal(result.activeLinks[0].invoiceId, 'invoice-1');
    assert.equal(result.activeLinks[0].amount, '100');
    assert.equal(result.removedLinks.length, 1);

    const removed = prisma.links.find((link) => link.id === 'link-old');
    assert.equal(removed.operation, 'unlink');
    assert.ok(removed.deletedAt instanceof Date);
  });

  test('does not use broad fallback when a payment delete has no saved links', async () => {
    const prisma = makePaymentPrisma();
    setQuickBooksTestOverrides({ prisma });

    const result = await handleQuickBooksPaymentWebhookEvent(
      'company-1',
      'unknown-payment',
      'Delete',
    );

    assert.equal(result.handled, false);
    assert.equal(result.handledCount, 0);
    assert.equal(result.skippedCount, 1);
    assert.equal(result.reason, 'payment_delete_no_linked_invoices_manual_review');
    assert.equal(result.suppressFallback, true);
  });
});
