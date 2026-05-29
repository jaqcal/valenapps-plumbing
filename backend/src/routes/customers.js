const express = require('express');
const { z } = require('zod');
const { prisma } = require('../lib/prisma');
const { getCache, setCache, deleteCacheByPrefix } = require('../lib/cache');

const router = express.Router();
function requireCustomerManager(req, res, next) {
  if (['ADMIN', 'SERVICE_MANAGER', 'BOOKKEEPER'].includes(req.user?.role)) {
    next();
    return;
  }

  res.status(403).json({ error: 'Forbidden' });
}

const customerSchema = z.object({
  name: z.string().trim().min(1).max(120),
  contactName: z.string().trim().max(120).optional().nullable(),
  email: z.preprocess(
    (value) => (String(value || '').trim() ? value : null),
    z.string().trim().email().optional().nullable(),
  ),
  phone: z.string().trim().max(40).optional().nullable(),
  address: z.string().trim().max(240).optional().nullable(),
  city: z.string().trim().max(120).optional().nullable(),
  state: z.string().trim().max(40).optional().nullable(),
  zip: z.string().trim().max(20).optional().nullable(),
  notes: z.string().trim().max(1000).optional().nullable(),
  plan: z.string().trim().max(80).default('None'),
  equipment: z.string().trim().max(240).optional().nullable(),
  lastVisit: z.string().trim().max(80).optional().nullable(),
  balance: z.string().trim().max(40).default('$0'),
  rating: z.string().trim().max(20).default('A'),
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

function customerServiceAddress(customer) {
  return [customer.address, customer.city, customer.state, customer.zip]
    .filter(Boolean)
    .join(', ');
}

router.get('/', async (req, res, next) => {
  try {
    const page = Math.max(1, Number(req.query.page || 1));
    const limit = Math.min(100, Math.max(1, Number(req.query.limit || 25)));
    const q = String(req.query.q || '').trim();
    const cacheKey = `customers:${req.user.companyId}:${page}:${limit}:${q}`;
    const cached = await getCache(cacheKey);
    if (cached) return res.json({ ...cached, cached: true });
    const where = {
      companyId: req.user.companyId,
      ...(q ? { name: { contains: q, mode: 'insensitive' } } : {}),
    };
    const [items, total] = await Promise.all([
      prisma.customer.findMany({ where, orderBy: { updatedAt: 'desc' }, skip: (page - 1) * limit, take: limit }),
      prisma.customer.count({ where }),
    ]);
    const payload = { items, page, limit, total };
    await setCache(cacheKey, payload);
    res.json(payload);
  } catch (err) { next(err); }
});

router.post('/', requireCustomerManager, async (req, res, next) => {
  try {
    const data = customerSchema.parse(req.body);
    const created = await prisma.customer.create({
      data: { ...data, companyId: req.user.companyId },
    });
    await deleteCacheByPrefix('customers:');
    res.status(201).json(created);
  } catch (err) { next(err); }
});

router.patch('/:id', requireCustomerManager, async (req, res, next) => {
  try {
    const data = removeOmittedDefaults(
      customerSchema.partial().parse(req.body),
      req.body,
      ['plan', 'balance', 'rating'],
    );
    const updated = await prisma.customer.updateMany({
      where: { id: req.params.id, companyId: req.user.companyId },
      data,
    });
    if (updated.count === 0) {
      res.status(404).json({ error: 'Customer not found' });
      return;
    }
    const customer = await prisma.customer.findFirst({
      where: { id: req.params.id, companyId: req.user.companyId },
    });
    await prisma.job.updateMany({
      where: { customerId: customer.id, companyId: req.user.companyId },
      data: {
        customerName: customer.name,
        address: customerServiceAddress(customer),
      },
    });
    await deleteCacheByPrefix('customers:');
    res.json(customer);
  } catch (err) { next(err); }
});

router.delete('/:id', requireCustomerManager, async (req, res, next) => {
  try {
    const deleted = await prisma.customer.deleteMany({
      where: { id: req.params.id, companyId: req.user.companyId },
    });
    if (deleted.count === 0) {
      res.status(404).json({ error: 'Customer not found' });
      return;
    }
    await deleteCacheByPrefix('customers:');
    res.json({ success: true });
  } catch (err) { next(err); }
});

module.exports = router;
