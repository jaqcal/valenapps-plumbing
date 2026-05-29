const nodemailer = require('nodemailer');
const { config } = require('./config');

function requireSmtpConfig() {
  const missing = [];

  if (!config.SMTP_HOST) missing.push('SMTP_HOST');
  if (!config.SMTP_USER) missing.push('SMTP_USER');
  if (!config.SMTP_PASS) missing.push('SMTP_PASS');
  if (!config.SMTP_FROM) missing.push('SMTP_FROM');

  if (missing.length) {
    const error = new Error(`SMTP is not configured: ${missing.join(', ')}`);
    error.status = 501;
    throw error;
  }
}

function smtpConfigured() {
  return Boolean(config.SMTP_HOST && config.SMTP_USER && config.SMTP_PASS && config.SMTP_FROM);
}

function resendConfigured() {
  return Boolean(config.RESEND_API_KEY && config.RESEND_FROM);
}

function appEmailProvider() {
  if (resendConfigured()) return 'resend';
  if (smtpConfigured()) return 'smtp';
  return 'none';
}

function smtpTransport() {
  requireSmtpConfig();

  return smtpTransportFromSettings({
    host: config.SMTP_HOST,
    port: config.SMTP_PORT,
    secure: config.SMTP_SECURE,
    username: config.SMTP_USER,
    password: config.SMTP_PASS,
  });
}

function smtpTransportFromSettings(settings) {
  return nodemailer.createTransport({
    host: settings.host,
    port: settings.port,
    secure: settings.secure,
    connectionTimeout: 45000,
    greetingTimeout: 45000,
    socketTimeout: 45000,
    auth: {
      user: settings.username,
      pass: settings.password,
    },
  });
}

async function sendResendEmail({ to, subject, text }) {
  const response = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${config.RESEND_API_KEY}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      from: config.RESEND_FROM,
      to: Array.isArray(to) ? to : [to],
      subject,
      text,
    }),
  });

  if (!response.ok) {
    const responseText = await response.text();
    const error = new Error(`Resend email failed with ${response.status}`);
    error.status = response.status;
    error.responseText = responseText.slice(0, 500);
    throw error;
  }

  return response.json();
}

async function sendInvoicePdfEmail({
  to,
  subject,
  text,
  pdf,
  fileName,
  smtpSettings,
}) {
  const transporter = smtpSettings
    ? smtpTransportFromSettings(smtpSettings)
    : smtpTransport();

  return transporter.sendMail({
    from: smtpSettings?.from || config.SMTP_FROM,
    to,
    subject,
    text,
    attachments: [
      {
        filename: fileName,
        content: pdf,
        contentType: 'application/pdf',
      },
    ],
  });
}

async function sendEmailWithAttachments({
  to,
  subject,
  text,
  attachments,
  smtpSettings,
}) {
  const transporter = smtpSettings
    ? smtpTransportFromSettings(smtpSettings)
    : smtpTransport();

  return transporter.sendMail({
    from: smtpSettings?.from || config.SMTP_FROM,
    to,
    subject,
    text,
    attachments,
  });
}

async function sendAppEmail({ to, subject, text }) {
  if (resendConfigured()) {
    return sendResendEmail({ to, subject, text });
  }

  if (!smtpConfigured()) {
    const error = new Error(
      'Platform email is not configured: set RESEND_API_KEY and RESEND_FROM, or SMTP_HOST, SMTP_USER, SMTP_PASS, and SMTP_FROM',
    );
    error.status = 501;
    throw error;
  }

  const transporter = smtpTransport();

  return transporter.sendMail({
    from: config.SMTP_FROM,
    to,
    subject,
    text,
  });
}

async function testSmtpSettings(settings) {
  const transporter = smtpTransportFromSettings(settings);
  const timeout = new Promise((_, reject) => {
    setTimeout(() => {
      const error = new Error('SMTP test timed out');
      error.status = 408;
      reject(error);
    }, 50000);
  });

  try {
    await Promise.race([transporter.verify(), timeout]);
  } catch (err) {
    if (err.status) {
      throw err;
    }
    const error = new Error(`Could not connect to SMTP server${err.code ? ` (${err.code})` : ''}`);
    error.status = 400;
    throw error;
  } finally {
    transporter.close();
  }
}

module.exports = {
  _test: {
    appEmailProvider,
    resendConfigured,
    smtpConfigured,
  },
  appEmailProvider,
  sendAppEmail,
  sendEmailWithAttachments,
  sendInvoicePdfEmail,
  testSmtpSettings,
};
