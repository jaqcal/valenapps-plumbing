const crypto = require('crypto');
const express = require('express');
const { z } = require('zod');
const { prisma } = require('../lib/prisma');

const router = express.Router();

const roleSchema = z.object({
  role: z.enum(['ADMIN', 'BOOKKEEPER', 'SERVICE_MANAGER', 'TECHNICIAN']),
});

const userUpdateSchema = z.object({
  email: z.string().trim().email().optional(),
  firstName: z.string().trim().max(80).optional().nullable(),
  lastName: z.string().trim().max(80).optional().nullable(),
  role: z.enum(['ADMIN', 'BOOKKEEPER', 'SERVICE_MANAGER', 'TECHNICIAN']).optional(),
  status: z.enum(['PENDING', 'ACTIVE', 'SUSPENDED']).optional(),
});

const inviteSchema = z.object({
  email: z.string().trim().toLowerCase().email(),
  role: z.enum(['ADMIN', 'BOOKKEEPER', 'SERVICE_MANAGER', 'TECHNICIAN']).default('TECHNICIAN'),
});

function hashToken(token) {
  return crypto.createHash('sha256').update(token).digest('hex');
}

function publicUser(user) {
  return {
    id: user.id,
    companyId: user.companyId,
    email: user.email,
    firstName: user.firstName || '',
    lastName: user.lastName || '',
    role: user.role || 'TECHNICIAN',
    status: user.status || 'ACTIVE',
    approvedAt: user.approvedAt,
    approvedById: user.approvedById,
    createdAt: user.createdAt,
  };
}

function publicInvite(invite) {
  const now = new Date();
  const status = invite.revokedAt
    ? 'REVOKED'
    : invite.acceptedAt
    ? 'ACCEPTED'
    : invite.expiresAt <= now
    ? 'EXPIRED'
    : 'PENDING';

  return {
    id: invite.id,
    email: invite.email,
    role: invite.role,
    status,
    expiresAt: invite.expiresAt,
    acceptedAt: invite.acceptedAt,
    revokedAt: invite.revokedAt,
    createdAt: invite.createdAt,
    createdById: invite.createdById,
  };
}

function fullNameForUser(user) {
  return [user.firstName, user.lastName].filter(Boolean).join(' ').trim() || user.email;
}

async function ensureUserTechnicianProfile(user) {
  if (user.role !== 'TECHNICIAN' || user.status !== 'ACTIVE') return;

  await prisma.technician.upsert({
    where: { userId: user.id },
    create: {
      companyId: user.companyId,
      userId: user.id,
      name: fullNameForUser(user),
      email: user.email,
      notes: 'Created from technician user.',
    },
    update: {
      name: fullNameForUser(user),
      email: user.email,
    },
  });
}

async function requireAdmin(req, res, next) {
  try {
    const user = await prisma.user.findUnique({
      where: { id: req.user.userId },
      select: { role: true, status: true, companyId: true },
    });

    if (user?.role !== 'ADMIN' || user?.status !== 'ACTIVE') {
      res.status(403).json({ error: 'Admin access required' });
      return;
    }

    req.user.companyId = user.companyId;
    next();
  } catch (err) {
    next(err);
  }
}

router.get('/technicians', async (req, res, next) => {
  try {
    const technicians = await prisma.user.findMany({
      where: {
        companyId: req.user.companyId,
        role: 'TECHNICIAN',
        status: 'ACTIVE',
      },
      orderBy: [{ firstName: 'asc' }, { lastName: 'asc' }, { email: 'asc' }],
    });

    res.json({ items: technicians.map(publicUser) });
  } catch (err) {
    next(err);
  }
});

router.use(requireAdmin);

router.get('/', async (req, res, next) => {
  try {
    const users = await prisma.user.findMany({
      where: { companyId: req.user.companyId },
      orderBy: [{ createdAt: 'asc' }],
    });

    res.json({ items: users.map(publicUser) });
  } catch (err) {
    next(err);
  }
});

router.post('/invites', async (req, res, next) => {
  try {
    const data = inviteSchema.parse(req.body || {});
    const existingUser = await prisma.user.findFirst({
      where: {
        email: {
          equals: data.email,
          mode: 'insensitive',
        },
      },
      select: { id: true },
    });

    if (existingUser) {
      res.status(400).json({ error: 'A user with that email already exists' });
      return;
    }

    const token = crypto.randomBytes(32).toString('base64url');
    const invite = await prisma.userInvite.create({
      data: {
        companyId: req.user.companyId,
        email: data.email,
        role: data.role,
        tokenHash: hashToken(token),
        expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
        createdById: req.user.userId,
      },
    });

    res.status(201).json({
      id: invite.id,
      email: invite.email,
      role: invite.role,
      expiresAt: invite.expiresAt,
      inviteToken: token,
      invitePath: `/login?invite=${encodeURIComponent(token)}`,
    });
  } catch (err) {
    next(err);
  }
});

router.get('/invites', async (req, res, next) => {
  try {
    const includeAll = String(req.query.all || '').toLowerCase() === 'true';
    const where = {
      companyId: req.user.companyId,
      ...(includeAll
        ? {}
        : {
            acceptedAt: null,
            revokedAt: null,
            expiresAt: { gt: new Date() },
          }),
    };

    const invites = await prisma.userInvite.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      take: Math.min(100, Math.max(1, Number(req.query.limit || 50))),
    });

    res.json({ items: invites.map(publicInvite) });
  } catch (err) {
    next(err);
  }
});

router.delete('/invites/:id', async (req, res, next) => {
  try {
    const revoked = await prisma.userInvite.updateMany({
      where: {
        id: req.params.id,
        companyId: req.user.companyId,
        acceptedAt: null,
        revokedAt: null,
      },
      data: { revokedAt: new Date() },
    });

    if (revoked.count === 0) {
      res.status(404).json({ error: 'Pending invite not found' });
      return;
    }

    res.json({ success: true });
  } catch (err) {
    next(err);
  }
});

router.patch('/:id/role', async (req, res, next) => {
  try {
    const data = roleSchema.parse(req.body || {});
    const target = await prisma.user.findUnique({
      where: { id: req.params.id },
    });

    if (!target || target.companyId !== req.user.companyId) {
      res.status(404).json({ error: 'User not found' });
      return;
    }

    if (target.role === 'ADMIN' && data.role !== 'ADMIN' && target.status === 'ACTIVE') {
      const activeAdminCount = await prisma.user.count({
        where: { companyId: req.user.companyId, role: 'ADMIN', status: 'ACTIVE' },
      });

      if (activeAdminCount <= 1) {
        res.status(400).json({ error: 'At least one active admin is required' });
        return;
      }
    }

    const updated = await prisma.user.update({
      where: { id: req.params.id },
      data: { role: data.role },
    });

    await ensureUserTechnicianProfile(updated);

    res.json(publicUser(updated));
  } catch (err) {
    next(err);
  }
});

router.patch('/:id', async (req, res, next) => {
  try {
    const data = userUpdateSchema.parse(req.body || {});
    const target = await prisma.user.findUnique({
      where: { id: req.params.id },
    });

    if (!target || target.companyId !== req.user.companyId) {
      res.status(404).json({ error: 'User not found' });
      return;
    }

    if (data.role && target.role === 'ADMIN' && data.role !== 'ADMIN' && target.status === 'ACTIVE') {
      const activeAdminCount = await prisma.user.count({
        where: { companyId: req.user.companyId, role: 'ADMIN', status: 'ACTIVE' },
      });

      if (activeAdminCount <= 1) {
        res.status(400).json({ error: 'At least one active admin is required' });
        return;
      }
    }

    if (
      data.status &&
      target.role === 'ADMIN' &&
      target.status === 'ACTIVE' &&
      data.status !== 'ACTIVE'
    ) {
      const activeAdminCount = await prisma.user.count({
        where: { companyId: req.user.companyId, role: 'ADMIN', status: 'ACTIVE' },
      });

      if (activeAdminCount <= 1) {
        res.status(400).json({ error: 'At least one active admin is required' });
        return;
      }
    }

    const updateData = { ...data };
    if (updateData.email) {
      const existingUser = await prisma.user.findFirst({
        where: {
          id: { not: target.id },
          email: {
            equals: updateData.email,
            mode: 'insensitive',
          },
        },
        select: { id: true },
      });

      if (existingUser) {
        res.status(400).json({ error: 'Email is already in use' });
        return;
      }

      updateData.email = updateData.email.toLowerCase();
    }
    if (data.status === 'ACTIVE' && target.status !== 'ACTIVE') {
      updateData.approvedAt = new Date();
      updateData.approvedById = req.user.userId;
    }

    const updated = await prisma.user.update({
      where: { id: req.params.id },
      data: updateData,
    });

    await ensureUserTechnicianProfile(updated);

    res.json(publicUser(updated));
  } catch (err) {
    if (err?.code === 'P2002') {
      res.status(400).json({ error: 'Email is already in use' });
      return;
    }

    next(err);
  }
});

router.delete('/:id', async (req, res, next) => {
  try {
    if (req.params.id === req.user.userId) {
      res.status(400).json({ error: 'You cannot delete your own account' });
      return;
    }

    const target = await prisma.user.findUnique({
      where: { id: req.params.id },
    });

    if (!target || target.companyId !== req.user.companyId) {
      res.status(404).json({ error: 'User not found' });
      return;
    }

    if (target.role === 'ADMIN' && target.status === 'ACTIVE') {
      const activeAdminCount = await prisma.user.count({
        where: { companyId: req.user.companyId, role: 'ADMIN', status: 'ACTIVE' },
      });

      if (activeAdminCount <= 1) {
        res.status(400).json({ error: 'At least one active admin is required' });
        return;
      }
    }

    await prisma.user.delete({
      where: { id: req.params.id },
    });

    res.json({ success: true });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
