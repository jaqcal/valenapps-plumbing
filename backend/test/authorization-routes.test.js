const assert = require('node:assert/strict');
const http = require('node:http');
const { afterEach, describe, test } = require('node:test');
const express = require('express');

process.env.NODE_ENV = 'test';

const { prisma } = require('../src/lib/prisma');
const customerRoutes = require('../src/routes/customers');
const featureRoutes = require('../src/routes/features');
const jobRoutes = require('../src/routes/jobs');
const quickBooksRoutes = require('../src/routes/quickbooks');
const settingsRoutes = require('../src/routes/settings');
const superAdminRoutes = require('../src/routes/super-admin');
const technicianRoutes = require('../src/routes/technicians');
const requireRoles = require('../src/middleware/requireRoles');

const originalPrisma = new Map();

function replacePrismaModel(modelName, mock) {
  if (!originalPrisma.has(modelName)) {
    originalPrisma.set(modelName, prisma[modelName]);
  }

  prisma[modelName] = mock;
}

afterEach(() => {
  for (const [modelName, original] of originalPrisma) {
    prisma[modelName] = original;
  }
  originalPrisma.clear();
});

function jsonErrorHandler(err, req, res, next) {
  if (res.headersSent) {
    next(err);
    return;
  }

  res.status(err.status || 500).json({ error: err.message || 'Internal server error' });
}

function appFor(user, routes) {
  const app = express();
  app.use(express.json());
  app.use((req, res, next) => {
    req.user = user;
    next();
  });

  for (const [path, ...handlers] of routes) {
    app.use(path, ...handlers);
  }

  app.use(jsonErrorHandler);
  return app;
}

async function request(app, method, path, body) {
  const server = http.createServer(app);

  return new Promise((resolve, reject) => {
    server.listen(0, '127.0.0.1', async () => {
      const { port } = server.address();

      try {
        const response = await fetch(`http://127.0.0.1:${port}${path}`, {
          method,
          headers: body ? { 'Content-Type': 'application/json' } : {},
          body: body ? JSON.stringify(body) : undefined,
        });
        const text = await response.text();
        const data = text ? JSON.parse(text) : null;
        resolve({ status: response.status, data });
      } catch (error) {
        reject(error);
      } finally {
        server.close();
      }
    });
  });
}

describe('route authorization and tenant scoping', () => {
  test('customers are read and mutated only within the current company', async () => {
    const calls = [];
    replacePrismaModel('customer', {
      async findMany(args) {
        calls.push(['findMany', args]);
        return [];
      },
      async count(args) {
        calls.push(['count', args]);
        return 0;
      },
      async updateMany(args) {
        calls.push(['updateMany', args]);
        return { count: 0 };
      },
    });

    const app = appFor(
      { userId: 'admin-1', companyId: 'company-1', role: 'ADMIN' },
      [['/api/customers', customerRoutes]],
    );

    const list = await request(app, 'GET', '/api/customers?page=1&limit=10');
    assert.equal(list.status, 200);
    assert.deepEqual(calls[0], [
      'findMany',
      {
        where: { companyId: 'company-1' },
        orderBy: { updatedAt: 'desc' },
        skip: 0,
        take: 10,
      },
    ]);
    assert.deepEqual(calls[1], ['count', { where: { companyId: 'company-1' } }]);

    const patch = await request(app, 'PATCH', '/api/customers/customer-other', {
      name: 'Other Company Customer',
    });
    assert.equal(patch.status, 404);
    assert.deepEqual(calls[2], [
      'updateMany',
      {
        where: { id: 'customer-other', companyId: 'company-1' },
        data: {
          name: 'Other Company Customer',
        },
      },
    ]);
  });

  test('jobs are read and mutated only within the current company and technician assignment', async () => {
    const calls = [];
    replacePrismaModel('job', {
      async findMany(args) {
        calls.push(['findMany', args]);
        return [];
      },
      async updateMany(args) {
        calls.push(['updateMany', args]);
        return { count: 0 };
      },
      async findFirst(args) {
        calls.push(['findFirst', args]);
        return null;
      },
    });

    const app = appFor(
      { userId: 'tech-1', companyId: 'company-1', role: 'TECHNICIAN' },
      [['/api/jobs', jobRoutes]],
    );

    const list = await request(app, 'GET', '/api/jobs?limit=25');
    assert.equal(list.status, 200);
    assert.deepEqual(calls[0], [
      'findMany',
      {
        where: { companyId: 'company-1', assignedUserId: 'tech-1' },
        include: {
          attachments: {
            select: {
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
            },
            orderBy: { createdAt: 'desc' },
          },
        },
        orderBy: { updatedAt: 'desc' },
        take: 25,
      },
    ]);

    const patch = await request(app, 'PATCH', '/api/jobs/job-other', {
      status: 'Ready to Invoice',
      closeoutNotes: 'Done',
    });
    assert.equal(patch.status, 404);
    assert.deepEqual(calls[1], [
      'updateMany',
      {
        where: { companyId: 'company-1', id: 'job-other', assignedUserId: 'tech-1' },
        data: { status: 'Ready to Invoice', closeoutNotes: 'Done' },
      },
    ]);
  });

  test('settings are scoped to the current user and company', async () => {
    const calls = [];
    replacePrismaModel('appSettings', {
      async findFirst(args) {
        calls.push(['findFirst', args]);
        return null;
      },
      async create(args) {
        calls.push(['create', args]);
        return { settings: args.data.settings };
      },
    });

    const app = appFor(
      { userId: 'user-1', companyId: 'company-1', role: 'ADMIN' },
      [['/api/settings', settingsRoutes]],
    );

    const get = await request(app, 'GET', '/api/settings');
    assert.equal(get.status, 200);
    assert.deepEqual(calls[0], [
      'findFirst',
      { where: { userId: 'user-1', companyId: 'company-1' } },
    ]);

    const put = await request(app, 'PUT', '/api/settings', { theme: 'dark' });
    assert.equal(put.status, 200);
    assert.deepEqual(calls[1], [
      'findFirst',
      { where: { userId: 'user-1', companyId: 'company-1' } },
    ]);
    assert.deepEqual(calls[2], [
      'create',
      {
        data: {
          userId: 'user-1',
          companyId: 'company-1',
          settings: { theme: 'dark' },
        },
      },
    ]);
  });

  test('technicians cannot mutate manager-only job or customer data', async () => {
    const app = appFor(
      { userId: 'tech-1', companyId: 'company-1', role: 'TECHNICIAN' },
      [
        ['/api/customers', customerRoutes],
        ['/api/jobs', jobRoutes],
      ],
    );

    const createCustomer = await request(app, 'POST', '/api/customers', { name: 'Blocked' });
    assert.equal(createCustomer.status, 403);
    assert.equal(createCustomer.data.error, 'Forbidden');

    const createJob = await request(app, 'POST', '/api/jobs', {
      customerName: 'Blocked',
      type: 'Repair',
    });
    assert.equal(createJob.status, 403);
    assert.equal(createJob.data.error, 'Forbidden');

    const deleteJob = await request(app, 'DELETE', '/api/jobs/job-1');
    assert.equal(deleteJob.status, 403);
    assert.equal(deleteJob.data.error, 'Forbidden');
  });

  test('partial technician updates do not clear omitted optional fields', async () => {
    const calls = [];
    replacePrismaModel('technician', {
      async updateMany(args) {
        calls.push(['updateMany', args]);
        return { count: 1 };
      },
      async findFirst(args) {
        calls.push(['findFirst', args]);
        return {
          id: 'tech-1',
          userId: null,
          name: 'Jane Tech',
          role: 'Technician',
          email: 'jane@example.com',
          phone: '555-0100',
          availability: 'Mon-Fri',
          serviceArea: 'North',
          score: args.where.id === 'tech-1' ? 92 : 0,
          defaultWindow: 'AM',
          routeStartAddress: '10 Main St',
          certificationType: 'EPA 608',
          certificationNumber: 'EPA-123',
          certificationExpiresAt: null,
          certificationDocumentName: 'cert.pdf',
          certificationDocumentStorageKey: 'companies/company-1/technicians/tech-1/certifications/cert.pdf',
          certificationDocumentMimeType: 'application/pdf',
          certificationDocumentSize: 2048,
          notes: 'Existing notes',
          createdAt: new Date('2026-05-01T00:00:00.000Z'),
          updatedAt: new Date('2026-05-02T00:00:00.000Z'),
        };
      },
    });

    const app = appFor(
      { userId: 'manager-1', companyId: 'company-1', role: 'SERVICE_MANAGER' },
      [['/api/technicians', technicianRoutes]],
    );

    const response = await request(app, 'PATCH', '/api/technicians/tech-1', {
      score: 92,
    });

    assert.equal(response.status, 200);
    assert.deepEqual(calls[0], [
      'updateMany',
      {
        where: {
          id: 'tech-1',
          companyId: 'company-1',
        },
        data: { score: 92 },
      },
    ]);
  });

  test('bookkeepers cannot access admin-only integrations and feature management', async () => {
    const app = appFor(
      { userId: 'bookkeeper-1', companyId: 'company-1', role: 'BOOKKEEPER' },
      [
        ['/api/features', requireRoles('ADMIN'), featureRoutes],
        ['/api/quickbooks', requireRoles('ADMIN'), quickBooksRoutes.router],
      ],
    );

    const features = await request(app, 'GET', '/api/features');
    assert.equal(features.status, 403);
    assert.equal(features.data.error, 'Role access required');

    const quickBooks = await request(app, 'GET', '/api/quickbooks/status');
    assert.equal(quickBooks.status, 403);
    assert.equal(quickBooks.data.error, 'Role access required');
  });

  test('admins cannot manually activate premium features', async () => {
    const app = appFor(
      { userId: 'admin-1', companyId: 'company-1', role: 'ADMIN' },
      [['/api/features', requireRoles('ADMIN'), featureRoutes]],
    );

    const response = await request(app, 'PUT', '/api/features/quickbooks', {
      status: 'ACTIVE',
      source: 'manual',
    });

    assert.equal(response.status, 403);
    assert.equal(response.data.error, 'Premium features are managed through billing');
  });

  test('super-admin routes reject normal admins', async () => {
    const app = appFor(
      { userId: 'admin-1', companyId: 'company-1', role: 'ADMIN' },
      [['/api/super-admin', superAdminRoutes]],
    );

    const stats = await request(app, 'GET', '/api/super-admin/stats');
    assert.equal(stats.status, 403);
    assert.equal(stats.data.error, 'Super admin access required');
  });

  test('super-admin cannot approve company before Basic payment is active', async () => {
    replacePrismaModel('company', {
      async findUnique() {
        return {
          id: 'company-1',
          name: 'Pending Co',
          stripePlan: null,
          stripeSubscriptionStatus: null,
          users: [{ id: 'admin-1' }],
        };
      },
    });

    const app = appFor(
      { userId: 'super-1', companyId: 'valen-internal', role: 'SUPER_ADMIN' },
      [['/api/super-admin', superAdminRoutes]],
    );

    const response = await request(app, 'POST', '/api/super-admin/companies/company-1/approve');
    assert.equal(response.status, 402);
    assert.equal(response.data.error, 'Plan payment is required before company approval');
  });

  test('super-admin can intentionally approve company without payment', async () => {
    const updates = [];
    replacePrismaModel('company', {
      async findUnique() {
        return {
          id: 'company-1',
          name: 'Pending Co',
          stripePlan: null,
          stripeSubscriptionStatus: null,
          users: [{ id: 'admin-1' }],
        };
      },
      update(args) {
        updates.push(args);
        return { id: args.where.id, ...args.data };
      },
    });
    replacePrismaModel('user', {
      async updateMany() {
        return { count: 1 };
      },
    });

    const app = appFor(
      { userId: 'super-1', companyId: 'valen-internal', role: 'SUPER_ADMIN' },
      [['/api/super-admin', superAdminRoutes]],
    );

    const response = await request(app, 'POST', '/api/super-admin/companies/company-1/approve', {
      billingOverride: true,
    });

    assert.equal(response.status, 200);
    assert.equal(response.data.billingOverride, true);
    assert.equal(response.data.approvedAdminCount, 1);
    assert.equal(updates.length, 1);
    assert.equal(updates[0].data.stripePlan, 'basic');
    assert.equal(updates[0].data.stripeSubscriptionStatus, 'comped');
  });
});
