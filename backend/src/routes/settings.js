const express = require('express');
const { z } = require('zod');
const { prisma } = require('../lib/prisma');

const router = express.Router();

const settingsSchema = z
  .object({
    theme: z.string().max(40).optional(),
    density: z.string().max(40).optional(),
    defaultLandingPage: z.string().max(80).optional(),
    companyName: z.string().max(160).optional(),
    replyToEmail: z.string().max(160).optional(),
    phone: z.string().max(80).optional(),
    serviceArea: z.string().max(160).optional(),
    emailSignature: z.string().max(2000).optional(),
    estimateExpiration: z.string().max(80).optional(),
    estimateTerms: z.string().max(2000).optional(),
    invoiceTerms: z.string().max(160).optional(),
    invoiceNote: z.string().max(2000).optional(),
    invoiceLogoDataUrl: z.string().max(1500000).optional(),
    invoiceLogoName: z.string().max(255).optional(),
    invoiceTemplate: z.string().max(40).optional(),
    invoiceHeading: z.string().max(120).optional(),
    invoiceNumberPrefix: z.string().max(30).optional(),
    invoiceAccentColor: z.string().max(30).optional(),
    invoicePaymentInstructions: z.string().max(2000).optional(),
    invoiceFooterText: z.string().max(2000).optional(),
    defaultTechnician: z.string().max(160).optional(),
    defaultWindow: z.string().max(80).optional(),
    routeStartAddress: z.string().max(255).optional(),
  })
  .passthrough();

router.get('/', async (req, res, next) => {
  try {
    const record = await prisma.appSettings.findFirst({
      where: { userId: req.user.userId, companyId: req.user.companyId },
    });

    res.json(record?.settings || {});
  } catch (err) {
    next(err);
  }
});

router.put('/', async (req, res, next) => {
  try {
    const settings = settingsSchema.parse(req.body || {});
    const current = await prisma.appSettings.findFirst({
      where: { userId: req.user.userId, companyId: req.user.companyId },
    });
    const record = current
      ? await prisma.appSettings.update({
          where: { id: current.id },
          data: { settings },
        })
      : await prisma.appSettings.create({
          data: {
            userId: req.user.userId,
            companyId: req.user.companyId,
            settings,
          },
        });

    res.json(record.settings);
  } catch (err) {
    next(err);
  }
});

module.exports = router;
