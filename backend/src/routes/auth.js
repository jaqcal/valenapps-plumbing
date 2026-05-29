const crypto = require('crypto');
const express = require('express');
const jwt = require('jsonwebtoken');
const { Prisma } = require('@prisma/client');
const jwtAuth = require('../middleware/jwtAuth');
const bcrypt = require('bcryptjs');
const { config } = require('../lib/config');
const { authRateLimiters } = require('../middleware/security');
const { logger } = require('../lib/logger');
const { captureException } = require('../../instrument');
const { prisma } = require('../lib/prisma');
const { getCompanyFeatureSummary } = require('../lib/features');
const { notifySuperAdminsOfPendingCompany } = require('../lib/approval-notifications');
const {
  billingPlanConfigured,
  companyBillingApprovalReady,
  createPendingCheckoutSession,
} = require('../lib/billing');
const {
  decryptTotpSecret,
  encryptTotpSecret,
  generateTotpSecret,
  totpAuthUrl,
  verifyTotpCode,
} = require('../lib/totp');

const router = express.Router();
const refreshCookieName = config.REFRESH_COOKIE_NAME;
const authActionHeader = 'x-valen-auth-action';
const accessTokenTtl = '15m';
const refreshTokenDays = 30;
const registrationTransactionRetries = 3;

function captureAuthError(error, operation) {
  captureException(error, { route: `auth.${operation}` });
}

function normalizeEmail(email) {
  return String(email || '').trim().toLowerCase();
}

function hashToken(token) {
  return crypto.createHash('sha256').update(token).digest('hex');
}

function refreshCookieOptions(rememberMe) {
  return {
    httpOnly: true,
    secure: config.REFRESH_COOKIE_SECURE,
    sameSite: config.REFRESH_COOKIE_SAMESITE_NONE ? 'none' : 'lax',
    path: '/api/auth',
    ...(rememberMe ? { maxAge: refreshTokenDays * 24 * 60 * 60 * 1000 } : {}),
  };
}

function clearRefreshCookie(res) {
  res.clearCookie(refreshCookieName, {
    httpOnly: true,
    secure: config.REFRESH_COOKIE_SECURE,
    sameSite: config.REFRESH_COOKIE_SAMESITE_NONE ? 'none' : 'lax',
    path: '/api/auth',
  });
}

function refreshTokenFromCookie(req) {
  const cookies = String(req.headers.cookie || '').split(';');
  const cookie = cookies.find((item) => item.trim().startsWith(`${refreshCookieName}=`));

  if (!cookie) return '';

  return decodeURIComponent(cookie.split('=').slice(1).join('='));
}

async function publicUser(user) {
  const entitlements = await getCompanyFeatureSummary(user.companyId);

  return {
    id: user.id,
    companyId: user.companyId,
    companyName: user.company?.name || '',
    email: user.email,
    firstName: user.firstName || '',
    lastName: user.lastName || '',
    role: user.role || 'TECHNICIAN',
    status: user.status || 'ACTIVE',
    twoFactorEnabled: Boolean(user.twoFactorEnabledAt),
    entitlements,
  };
}

function signAccessToken(user) {
  return jwt.sign(
    {
      userId: user.id,
    },
    config.JWT_SECRET,
    { expiresIn: accessTokenTtl },
  );
}

async function issueRefreshToken(userId, rememberMe, client = prisma) {
  const token = crypto.randomBytes(48).toString('base64url');
  const expiresAt = new Date(Date.now() + refreshTokenDays * 24 * 60 * 60 * 1000);

  await client.refreshToken.create({
    data: {
      tokenHash: hashToken(token),
      userId,
      rememberMe,
      expiresAt,
    },
  });

  return { token, expiresAt, cookieOptions: refreshCookieOptions(rememberMe) };
}

function requireAuthAction(action) {
  return (req, res, next) => {
    if (req.get(authActionHeader) !== action) {
      res.status(403).json({ error: 'Invalid auth action' });
      return;
    }

    next();
  };
}

async function rotateRefreshToken(req, res) {
  const refreshToken = refreshTokenFromCookie(req);

  if (!refreshToken) {
    res.status(401).json({ error: 'Missing refresh token' });
    return null;
  }

  const tokenHash = hashToken(refreshToken);
  const now = new Date();
  const storedToken = await prisma.refreshToken.findUnique({
    where: { tokenHash },
    include: { user: { include: { company: true } } },
  });

  if (
    !storedToken ||
    storedToken.revokedAt ||
    storedToken.expiresAt <= now ||
    !storedToken.user ||
    storedToken.user.status !== 'ACTIVE'
  ) {
    clearRefreshCookie(res);
    res.status(401).json({ error: 'Invalid refresh token' });
    return null;
  }

  const replacement = await prisma.$transaction(async (tx) => {
    const revoked = await tx.refreshToken.updateMany({
      where: {
        id: storedToken.id,
        revokedAt: null,
        expiresAt: { gt: now },
      },
      data: { revokedAt: now },
    });

    if (revoked.count !== 1) {
      return null;
    }

    return issueRefreshToken(storedToken.userId, storedToken.rememberMe, tx);
  });

  if (!replacement) {
    clearRefreshCookie(res);
    res.status(401).json({ error: 'Invalid refresh token' });
    return null;
  }

  res.cookie(refreshCookieName, replacement.token, replacement.cookieOptions);

  return {
    user: storedToken.user,
    token: signAccessToken(storedToken.user),
  };
}

function userAlreadyExistsError() {
  const error = new Error('User already exists');
  error.status = 400;
  error.field = 'email';
  error.code = 'USER_ALREADY_EXISTS';
  return error;
}

function companyNameRequiredError() {
  const error = new Error('Company name is required.');
  error.status = 400;
  error.field = 'companyName';
  error.code = 'MISSING_COMPANY_NAME';
  return error;
}

function invalidInviteError() {
  const error = new Error('Invite link is invalid or expired.');
  error.status = 400;
  error.field = 'inviteToken';
  error.code = 'INVALID_INVITE';
  return error;
}

function normalizeBillingPlan(value) {
  const plan = String(value || 'basic').toLowerCase().trim();
  return plan === 'pro' ? 'pro' : 'basic';
}

async function pendingBillingPayload(user, requestedPlan = '') {
  if (!user?.companyId || user.status !== 'PENDING') return {};

  const company = user.company || await prisma.company.findUnique({
    where: { id: user.companyId },
    select: {
      stripePlan: true,
      stripeSubscriptionStatus: true,
      stripePriceId: true,
      stripeCurrentPeriodEnd: true,
    },
  });
  const basicPaid = companyBillingApprovalReady(company);
  const billingPlan = normalizeBillingPlan(
    requestedPlan || (['basic', 'pro'].includes(company?.stripePlan) ? company.stripePlan : 'basic'),
  );
  const billingConfigured = billingPlanConfigured(billingPlan);

  if (basicPaid || !billingConfigured) {
    return {
      billingRequired: !basicPaid,
      billingConfigured,
      basicPaid,
      billingPlan,
    };
  }

  try {
    const checkout = await createPendingCheckoutSession(user, billingPlan);
    return {
      billingRequired: true,
      billingConfigured: true,
      basicPaid: false,
      billingPlan,
      billingCheckoutUrl: checkout.url,
    };
  } catch (error) {
    captureException(error, { route: 'auth.pending-billing' });
    logger.error({ err: error }, 'Pending company billing checkout creation failed');
    return {
      billingRequired: true,
      billingConfigured: true,
      basicPaid: false,
      billingPlan,
    };
  }
}

async function createRegisteredUser(data) {
  for (let attempt = 1; attempt <= registrationTransactionRetries; attempt += 1) {
    try {
      return await prisma.$transaction(
        async (tx) => {
          const existingUser = await tx.user.findFirst({
            where: {
              email: {
                equals: data.email,
                mode: 'insensitive',
              },
            },
            select: { id: true },
          });

          if (existingUser) {
            throw userAlreadyExistsError();
          }

          if (data.inviteToken) {
            const invite = await tx.userInvite.findUnique({
              where: { tokenHash: hashToken(data.inviteToken) },
            });

            if (
              !invite ||
              invite.acceptedAt ||
              invite.revokedAt ||
              invite.expiresAt <= new Date() ||
              invite.email.toLowerCase() !== data.email.toLowerCase()
            ) {
              throw invalidInviteError();
            }

            const user = await tx.user.create({
              data: {
                email: data.email,
                password: data.password,
                firstName: data.firstName,
                lastName: data.lastName,
                companyId: invite.companyId,
                role: invite.role,
                status: 'ACTIVE',
                approvedAt: new Date(),
                approvedById: invite.createdById,
              },
            });

            if (invite.role === 'TECHNICIAN') {
              await tx.technician.create({
                data: {
                  companyId: invite.companyId,
                  userId: user.id,
                  name: [data.firstName, data.lastName].filter(Boolean).join(' ').trim() || data.email,
                  email: data.email,
                  notes: 'Created from accepted technician invite.',
                },
              });
            }

            await tx.userInvite.update({
              where: { id: invite.id },
              data: { acceptedAt: new Date() },
            });

            return user;
          }

          if (!data.companyName) {
            throw companyNameRequiredError();
          }

          const company = await tx.company.create({
            data: {
              name: data.companyName,
              stripePlan: data.billingPlan,
            },
          });

          return tx.user.create({
            data: {
              email: data.email,
              password: data.password,
              firstName: data.firstName,
              lastName: data.lastName,
              companyId: company.id,
              role: 'ADMIN',
              status: 'PENDING',
            },
          });
        },
        { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
      );
    } catch (error) {
      if (error?.code === 'P2034' && attempt < registrationTransactionRetries) {
        continue;
      }

      throw error;
    }
  }
}

// Register user and save to database
router.post('/register', authRateLimiters, async (req, res) => {
  try {
    const {
      email: rawEmail,
      password,
      firstName = '',
      lastName = '',
      companyName = '',
      inviteToken: rawInviteToken = '',
      billingPlan: rawBillingPlan = 'basic',
    } = req.body;
    const email = normalizeEmail(rawEmail);
    const inviteToken = String(rawInviteToken || '').trim();
    const billingPlan = normalizeBillingPlan(rawBillingPlan);

    if (!email || !password || !firstName.trim() || !lastName.trim() || (!companyName.trim() && !inviteToken)) {
      return res.status(400).json({
        field: !email
          ? 'email'
          : !password
          ? 'password'
          : !firstName.trim()
          ? 'firstName'
          : !lastName.trim()
          ? 'lastName'
          : inviteToken
          ? 'companyName'
          : 'companyName',
        code: 'MISSING_REQUIRED_FIELD',
        error: 'Missing required account information',
      });
    }

    if (password.length < 8) {
      return res.status(400).json({
        field: 'password',
        code: 'PASSWORD_TOO_SHORT',
        error: 'Password must be at least 8 characters.',
      });
    }

    if (!/[A-Z]/.test(password)) {
      return res.status(400).json({
        field: 'password',
        code: 'PASSWORD_MISSING_UPPERCASE',
        error: 'Password must include at least one uppercase letter.',
      });
    }

    if (!/[0-9]/.test(password)) {
      return res.status(400).json({
        field: 'password',
        code: 'PASSWORD_MISSING_NUMBER',
        error: 'Password must include at least one number.',
      });
    }

    const hashedPassword = await bcrypt.hash(password, 10);

    const user = await createRegisteredUser({
      email,
      password: hashedPassword,
      firstName: firstName.trim(),
      lastName: lastName.trim(),
      companyName: companyName.trim(),
      inviteToken,
      billingPlan,
    });

    if (user.status === 'PENDING') {
      try {
        await notifySuperAdminsOfPendingCompany({
          companyId: user.companyId,
          companyName: companyName.trim(),
          email: user.email,
          firstName: user.firstName || '',
          lastName: user.lastName || '',
        });
      } catch (notificationError) {
        captureException(notificationError, { route: 'auth.register.approval-notification' });
        logger.error({ err: notificationError }, 'Super admin approval notification failed');
      }
    }

    const billing = await pendingBillingPayload(user, billingPlan);

    res.json({
      message: user.status === 'PENDING'
        ? 'Account created and pending approval'
        : 'User created',
      status: user.status,
      ...billing,
    });
  } catch (error) {
    if (error?.code === 'USER_ALREADY_EXISTS' || error?.code === 'P2002') {
      return res.status(400).json({
        field: 'email',
        code: 'USER_ALREADY_EXISTS',
        error: 'User already exists',
      });
    }

    if (error?.status) {
      return res.status(error.status).json({
        field: error.field,
        code: error.code,
        error: error.message,
      });
    }

    captureAuthError(error, 'register');
    logger.error({ err: error }, 'Register error');
    res.status(500).json({ error: 'Registration failed' });
  }
});

// Login user from database
router.post('/login', authRateLimiters, async (req, res) => {
  try {
    const { email, password, rememberMe = false, twoFactorCode = '' } = req.body;
    const loginEmail = normalizeEmail(email);

    if (!loginEmail || typeof password !== 'string') {
      return res.status(401).json({ error: 'Invalid credentials' });
    }

    const user = await prisma.user.findFirst({
      where: {
        email: {
          equals: loginEmail,
          mode: 'insensitive',
        },
      },
      include: { company: true },
    });

    if (!user) {
      return res.status(401).json({ error: 'Invalid credentials' });
    }

    const passwordIsValid = await bcrypt.compare(password, user.password);

    if (!passwordIsValid) {
      return res.status(401).json({ error: 'Invalid credentials' });
    }

    if (user.status !== 'ACTIVE') {
      const billing = await pendingBillingPayload(user);
      return res.status(403).json({
        code: 'ACCOUNT_PENDING_APPROVAL',
        error:
          user.status === 'PENDING'
            ? billing.basicPaid
              ? 'Your payment is active and your account is pending platform approval.'
              : `Your account is pending admin approval. Complete ${billing.billingPlan === 'pro' ? 'Pro' : 'Basic'} Plan billing to continue.`
            : 'Your account is suspended. Please contact an admin.',
        ...billing,
      });
    }

    if (user.role === 'SUPER_ADMIN' && user.twoFactorEnabledAt) {
      const twoFactorValid = verifyTotpCode(
        decryptTotpSecret(user.twoFactorSecret),
        twoFactorCode,
      );

      if (!twoFactorValid) {
        return res.status(401).json({
          code: 'TWO_FACTOR_REQUIRED',
          error: twoFactorCode ? 'Invalid authentication code' : 'Authentication code required',
          twoFactorRequired: true,
        });
      }
    }

    await prisma.user.update({
      where: { id: user.id },
      data: { lastSignedInAt: new Date() },
    });

    const refreshToken = await issueRefreshToken(user.id, Boolean(rememberMe));
    res.cookie(refreshCookieName, refreshToken.token, refreshToken.cookieOptions);
    res.json({ token: signAccessToken(user), user: await publicUser(user) });
  } catch (error) {
    captureAuthError(error, 'login');
    logger.error({ err: error }, 'Login error');
    res.status(500).json({ error: 'Login failed' });
  }
});

router.get('/2fa', jwtAuth, async (req, res) => {
  try {
    const user = await prisma.user.findUnique({
      where: { id: req.user.userId },
      select: {
        role: true,
        twoFactorEnabledAt: true,
        twoFactorSecret: true,
      },
    });

    if (!user || user.role !== 'SUPER_ADMIN') {
      res.status(403).json({ error: 'Super admin access required' });
      return;
    }

    res.json({
      enabled: Boolean(user.twoFactorEnabledAt),
      pendingSetup: Boolean(user.twoFactorSecret && !user.twoFactorEnabledAt),
      enabledAt: user.twoFactorEnabledAt,
    });
  } catch (error) {
    captureAuthError(error, '2fa.status');
    logger.error({ err: error }, '2FA status error');
    res.status(500).json({ error: 'Failed to load two-factor settings' });
  }
});

router.post('/2fa/setup', jwtAuth, async (req, res) => {
  try {
    const user = await prisma.user.findUnique({
      where: { id: req.user.userId },
      select: {
        id: true,
        email: true,
        role: true,
        twoFactorEnabledAt: true,
      },
    });

    if (!user || user.role !== 'SUPER_ADMIN') {
      res.status(403).json({ error: 'Super admin access required' });
      return;
    }

    if (user.twoFactorEnabledAt) {
      res.status(400).json({ error: 'Two-factor authentication is already enabled' });
      return;
    }

    const secret = generateTotpSecret();
    await prisma.user.update({
      where: { id: user.id },
      data: {
        twoFactorSecret: encryptTotpSecret(secret),
        twoFactorEnabledAt: null,
      },
    });

    res.json({
      secret,
      otpauthUrl: totpAuthUrl(user.email, secret),
    });
  } catch (error) {
    captureAuthError(error, '2fa.setup');
    logger.error({ err: error }, '2FA setup error');
    res.status(500).json({ error: 'Failed to start two-factor setup' });
  }
});

router.post('/2fa/enable', jwtAuth, async (req, res) => {
  try {
    const { code = '' } = req.body || {};
    const user = await prisma.user.findUnique({
      where: { id: req.user.userId },
      select: {
        id: true,
        role: true,
        twoFactorSecret: true,
        twoFactorEnabledAt: true,
      },
    });

    if (!user || user.role !== 'SUPER_ADMIN') {
      res.status(403).json({ error: 'Super admin access required' });
      return;
    }

    if (user.twoFactorEnabledAt) {
      res.status(400).json({ error: 'Two-factor authentication is already enabled' });
      return;
    }

    if (!user.twoFactorSecret) {
      res.status(400).json({ error: 'Start two-factor setup first' });
      return;
    }

    const valid = verifyTotpCode(decryptTotpSecret(user.twoFactorSecret), code);
    if (!valid) {
      res.status(400).json({ error: 'Invalid authentication code' });
      return;
    }

    const enabledAt = new Date();
    await prisma.user.update({
      where: { id: user.id },
      data: { twoFactorEnabledAt: enabledAt },
    });

    res.json({ enabled: true, enabledAt });
  } catch (error) {
    captureAuthError(error, '2fa.enable');
    logger.error({ err: error }, '2FA enable error');
    res.status(500).json({ error: 'Failed to enable two-factor authentication' });
  }
});

router.post('/2fa/disable', jwtAuth, async (req, res) => {
  try {
    const { password = '', code = '' } = req.body || {};
    const user = await prisma.user.findUnique({
      where: { id: req.user.userId },
      select: {
        id: true,
        password: true,
        role: true,
        twoFactorSecret: true,
        twoFactorEnabledAt: true,
      },
    });

    if (!user || user.role !== 'SUPER_ADMIN') {
      res.status(403).json({ error: 'Super admin access required' });
      return;
    }

    if (!user.twoFactorEnabledAt || !user.twoFactorSecret) {
      res.status(400).json({ error: 'Two-factor authentication is not enabled' });
      return;
    }

    const passwordIsValid = await bcrypt.compare(password, user.password);
    const codeIsValid = verifyTotpCode(decryptTotpSecret(user.twoFactorSecret), code);

    if (!passwordIsValid || !codeIsValid) {
      res.status(400).json({ error: 'Password or authentication code is invalid' });
      return;
    }

    await prisma.user.update({
      where: { id: user.id },
      data: {
        twoFactorSecret: null,
        twoFactorEnabledAt: null,
      },
    });

    res.json({ enabled: false });
  } catch (error) {
    captureAuthError(error, '2fa.disable');
    logger.error({ err: error }, '2FA disable error');
    res.status(500).json({ error: 'Failed to disable two-factor authentication' });
  }
});

router.post('/refresh', requireAuthAction('refresh'), async (req, res) => {
  try {
    const session = await rotateRefreshToken(req, res);
    if (!session) return;

    res.json({ token: session.token, user: await publicUser(session.user) });
  } catch (error) {
    captureAuthError(error, 'refresh');
    logger.error({ err: error }, 'Refresh error');
    res.status(500).json({ error: 'Refresh failed' });
  }
});

router.post('/logout', requireAuthAction('logout'), async (req, res) => {
  try {
    const refreshToken = refreshTokenFromCookie(req);

    if (refreshToken) {
      await prisma.refreshToken.updateMany({
        where: { tokenHash: hashToken(refreshToken), revokedAt: null },
        data: { revokedAt: new Date() },
      });
    }

    clearRefreshCookie(res);
    res.json({ success: true });
  } catch (error) {
    captureAuthError(error, 'logout');
    logger.error({ err: error }, 'Logout error');
    res.status(500).json({ error: 'Logout failed' });
  }
});

router.get('/me', jwtAuth, async (req, res) => {
  try {
    const user = await prisma.user.findUnique({
      where: { id: req.user.userId },
      include: { company: true },
    });

    if (!user) {
      return res.status(404).json({ error: 'User not found' });
    }

    res.json({ user: await publicUser(user) });
  } catch (error) {
    captureAuthError(error, 'me');
    logger.error({ err: error }, 'Auth me error');
    res.status(500).json({ error: 'Failed to verify user' });
  }
});

module.exports = router;
