const { config } = require('./config');
const { logger } = require('./logger');
const { appEmailProvider, sendAppEmail } = require('./mailer');
const { prisma } = require('./prisma');

function commaList(value) {
  return String(value || '')
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);
}

function uniqueList(items) {
  return [...new Set(items.map((item) => String(item || '').trim()).filter(Boolean))];
}

function publicFailure(error) {
  return {
    message: error?.message || String(error),
    status: error?.status || null,
    responseText: error?.responseText || '',
  };
}

async function superAdminEmailRecipients() {
  const configuredRecipients = commaList(config.SUPER_ADMIN_NOTIFICATION_EMAILS);
  const seededSuperAdminEmail = commaList(config.SUPER_ADMIN_EMAIL);

  const activeSuperAdmins = await prisma.user.findMany({
    where: {
      role: 'SUPER_ADMIN',
      status: 'ACTIVE',
    },
    select: { email: true },
  });

  return uniqueList([
    ...configuredRecipients,
    ...seededSuperAdminEmail,
    ...activeSuperAdmins.map((user) => user.email),
  ]);
}

function superAdminApprovalUrl() {
  const baseUrl = String(config.FRONTEND_APP_URL || '').replace(/\/+$/g, '');
  return baseUrl || 'the Valen Apps dashboard';
}

function notificationDetails(registration) {
  const adminName = [registration.firstName, registration.lastName]
    .filter(Boolean)
    .join(' ')
    .trim();
  const displayName = adminName || registration.email;
  const approvalUrl = superAdminApprovalUrl();

  return {
    subject: `New company pending approval: ${registration.companyName}`,
    emailText: [
      'A new company registration is waiting for super admin approval.',
      '',
      `Company: ${registration.companyName}`,
      `Admin: ${displayName}`,
      `Admin email: ${registration.email}`,
      `Company ID: ${registration.companyId}`,
      `Registered: ${new Date().toISOString()}`,
      '',
      `Review it in Valen Apps: ${approvalUrl}`,
    ].join('\n'),
    smsText: `Valen Apps approval needed: ${registration.companyName} registered with admin ${displayName} (${registration.email}). Review: ${approvalUrl}`,
  };
}

function twilioConfigured() {
  return Boolean(
    config.TWILIO_ACCOUNT_SID &&
    config.TWILIO_AUTH_TOKEN &&
    config.TWILIO_FROM_NUMBER,
  );
}

function approvalNotificationConfigStatus() {
  const emailRecipients = uniqueList([
    ...commaList(config.SUPER_ADMIN_NOTIFICATION_EMAILS),
    ...commaList(config.SUPER_ADMIN_EMAIL),
  ]);
  const textRecipients = commaList(config.SUPER_ADMIN_NOTIFICATION_TEXT_NUMBERS);

  return {
    emailProvider: appEmailProvider(),
    emailRecipientCount: emailRecipients.length,
    activeSuperAdminEmailFallback: true,
    textRecipientCount: textRecipients.length,
    twilioConfigured: twilioConfigured(),
  };
}

async function sendSmsWithTwilio(to, body) {
  if (!twilioConfigured()) {
    const error = new Error('Twilio SMS is not configured');
    error.code = 'TWILIO_NOT_CONFIGURED';
    throw error;
  }

  const url = `https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(config.TWILIO_ACCOUNT_SID)}/Messages.json`;
  const auth = Buffer.from(`${config.TWILIO_ACCOUNT_SID}:${config.TWILIO_AUTH_TOKEN}`).toString('base64');
  const params = new URLSearchParams({
    To: to,
    From: config.TWILIO_FROM_NUMBER,
    Body: body,
  });

  const response = await fetch(url, {
    method: 'POST',
    headers: {
      Authorization: `Basic ${auth}`,
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: params,
  });

  if (!response.ok) {
    const responseText = await response.text();
    const error = new Error(`Twilio SMS failed with ${response.status}`);
    error.status = response.status;
    error.responseText = responseText.slice(0, 500);
    throw error;
  }

  return response.json();
}

async function notifySuperAdminsOfPendingCompany(registration) {
  const emailRecipients = await superAdminEmailRecipients();
  const textRecipients = commaList(config.SUPER_ADMIN_NOTIFICATION_TEXT_NUMBERS);
  const status = approvalNotificationConfigStatus();
  status.emailRecipientCount = emailRecipients.length;

  if (!emailRecipients.length && !textRecipients.length) {
    logger.info(
      { companyId: registration.companyId, ...status },
      'No super admin approval notification recipients configured',
    );
    return { ...status, sent: 0, failed: 0 };
  }

  logger.info(
    { companyId: registration.companyId, ...status },
    'Sending super admin approval notifications',
  );

  const details = notificationDetails(registration);
  const results = await Promise.allSettled([
    ...emailRecipients.map((to) =>
      sendAppEmail({
        to,
        subject: details.subject,
        text: details.emailText,
      }),
    ),
    ...textRecipients.map((to) => sendSmsWithTwilio(to, details.smsText)),
  ]);
  const failed = results.filter((result) => result.status === 'rejected');
  const sent = results.length - failed.length;
  const failures = failed.map((result) => publicFailure(result.reason));

  if (failed.length) {
    logger.error(
      {
        companyId: registration.companyId,
        failed: failed.length,
        errors: failures,
      },
      'One or more super admin approval notifications failed',
    );
  }

  logger.info(
    {
      companyId: registration.companyId,
      sent,
      failed: failed.length,
      ...status,
    },
    'Finished super admin approval notifications',
  );

  return { ...status, sent, failed: failed.length, failures };
}

module.exports = {
  _test: {
    approvalNotificationConfigStatus,
    commaList,
    notificationDetails,
    publicFailure,
    uniqueList,
    twilioConfigured,
  },
  approvalNotificationConfigStatus,
  notifySuperAdminsOfPendingCompany,
  sendSmsWithTwilio,
};
