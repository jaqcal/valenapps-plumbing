const express = require('express');
const { z } = require('zod');
const { prisma } = require('../lib/prisma');
const { encryptSecret, decryptSecret } = require('../lib/secret-box');
const { testSmtpSettings } = require('../lib/mailer');

const router = express.Router();

const emailSettingsSchema = z.object({
  smtpHost: z.string().trim().min(1).max(160),
  smtpPort: z.coerce.number().int().positive().max(65535).default(587),
  smtpSecure: z.boolean().default(false),
  smtpUsername: z.string().trim().min(1).max(160),
  smtpPassword: z.string().min(1).max(500).optional(),
  smtpFrom: z.string().email().max(160),
});

function publicSettings(settings) {
  if (!settings) {
    return {
      smtpHost: '',
      smtpPort: 587,
      smtpSecure: false,
      smtpUsername: '',
      smtpFrom: '',
      hasPassword: false,
    };
  }

  return {
    smtpHost: settings.smtpHost,
    smtpPort: settings.smtpPort,
    smtpSecure: settings.smtpSecure,
    smtpUsername: decryptSecret(settings.smtpUsername),
    smtpFrom: settings.smtpFrom,
    hasPassword: Boolean(settings.smtpPassword),
  };
}

async function savedSmtpSettings(userId, companyId) {
  const settings = await prisma.emailSettings.findFirst({
    where: { userId, ...(companyId ? { companyId } : {}) },
  });

  if (!settings) return null;

  return {
    host: settings.smtpHost,
    port: settings.smtpPort,
    secure: settings.smtpSecure,
    username: decryptSecret(settings.smtpUsername),
    password: decryptSecret(settings.smtpPassword),
    from: settings.smtpFrom,
  };
}

router.get('/', async (req, res, next) => {
  try {
    const settings = await prisma.emailSettings.findFirst({
      where: { userId: req.user.userId, companyId: req.user.companyId },
    });

    res.json(publicSettings(settings));
  } catch (err) {
    next(err);
  }
});

router.put('/', async (req, res, next) => {
  try {
    const current = await prisma.emailSettings.findFirst({
      where: { userId: req.user.userId, companyId: req.user.companyId },
    });
    const data = emailSettingsSchema.parse(req.body || {});

    if (!data.smtpPassword && !current?.smtpPassword) {
      res.status(400).json({ error: 'SMTP password is required' });
      return;
    }

    const saved = current
      ? await prisma.emailSettings.update({
          where: { id: current.id },
          data: {
            smtpHost: data.smtpHost,
            smtpPort: data.smtpPort,
            smtpSecure: data.smtpSecure,
            smtpUsername: encryptSecret(data.smtpUsername),
            ...(data.smtpPassword
              ? { smtpPassword: encryptSecret(data.smtpPassword) }
              : {}),
            smtpFrom: data.smtpFrom,
          },
        })
      : await prisma.emailSettings.create({
          data: {
            userId: req.user.userId,
            companyId: req.user.companyId,
            smtpHost: data.smtpHost,
            smtpPort: data.smtpPort,
            smtpSecure: data.smtpSecure,
            smtpUsername: encryptSecret(data.smtpUsername),
            smtpPassword: encryptSecret(data.smtpPassword),
            smtpFrom: data.smtpFrom,
          },
        });

    res.json(publicSettings(saved));
  } catch (err) {
    next(err);
  }
});

router.post('/test', async (req, res, next) => {
  try {
    const data = emailSettingsSchema.partial().parse(req.body || {});
    const saved = await savedSmtpSettings(req.user.userId, req.user.companyId);
    const settings = {
      host: data.smtpHost || saved?.host,
      port: data.smtpPort || saved?.port || 587,
      secure: data.smtpSecure ?? saved?.secure ?? false,
      username: data.smtpUsername || saved?.username,
      password: data.smtpPassword || saved?.password,
      from: data.smtpFrom || saved?.from,
    };

    if (!settings.host || !settings.username || !settings.password || !settings.from) {
      res.status(400).json({ error: 'Complete SMTP settings are required before testing' });
      return;
    }

    await testSmtpSettings(settings);
    res.json({ success: true });
  } catch (err) {
    next(err);
  }
});

module.exports = { router, savedSmtpSettings };
