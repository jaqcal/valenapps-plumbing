const PDFDocument = require('pdfkit');
const { industryConfig } = require('./industry');

function money(value) {
  const numericValue = Number(
    String(value ?? '')
      .replace(/,/g, '')
      .replace(/[^0-9.-]/g, ''),
  );

  if (!Number.isFinite(numericValue)) {
    return '$0.00';
  }

  return `$${numericValue.toFixed(2)}`;
}

function imageBufferFromDataUrl(dataUrl) {
  const match = String(dataUrl || '').match(/^data:image\/(?:png|jpeg);base64,(.+)$/);
  if (!match) return null;

  return Buffer.from(match[1], 'base64');
}

function collectPdf(doc) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    doc.on('data', (chunk) => chunks.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);
  });
}

async function createEstimatePdf(estimate, settings = {}) {
  const doc = new PDFDocument({ margin: 48, size: 'LETTER' });
  const done = collectPdf(doc);
  const accent = settings.invoiceAccentColor || '#2563eb';
  const estimateNumber = estimate.publicId || estimate.id;
  const customerName = estimate.customerName || industryConfig.customerLabel;
  const value = money(estimate.value);
  const logo = imageBufferFromDataUrl(settings.invoiceLogoDataUrl);
  const companyContact = [settings.replyToEmail, settings.phone, settings.serviceArea]
    .filter(Boolean)
    .join(' | ');

  doc.rect(0, 0, doc.page.width, 10).fill(accent);

  if (logo) {
    try {
      doc.image(logo, 48, 36, { fit: [110, 48] });
    } catch {
      doc.fontSize(18).fillColor('#0f172a').text(settings.companyName || industryConfig.appName, 48, 50);
    }
  } else {
    doc.fontSize(18).fillColor('#0f172a').text(settings.companyName || industryConfig.appName, 48, 50);
  }

  if (companyContact) {
    doc.fontSize(9).fillColor('#64748b').text(companyContact, 48, 86, { width: 270 });
  }

  doc
    .fontSize(28)
    .fillColor('#0f172a')
    .text('Estimate', 408, 48, { width: 156, align: 'left' })
    .fontSize(10)
    .font('Helvetica')
    .text(`EST ${estimateNumber || ''}`, 408, 78)
    .text(`Status: ${estimate.status || 'Draft'}`, 408, 94);

  doc.moveTo(48, 118).lineTo(564, 118).strokeColor('#e2e8f0').stroke();

  doc
    .fontSize(11)
    .fillColor('#0f172a')
    .font('Helvetica-Bold')
    .text('Prepared For', 48, 150)
    .font('Helvetica')
    .text(customerName, 48, 168)
    .font('Helvetica-Bold')
    .text('Valid For', 408, 150)
    .font('Helvetica')
    .text(estimate.validUntil || settings.estimateExpiration || '30 days', 408, 168);

  doc.roundedRect(48, 215, 516, 108, 10).fill('#f8fafc');
  doc
    .fillColor('#0f172a')
    .fontSize(10)
    .font('Helvetica-Bold')
    .text('Estimate Name', 72, 242)
    .text('Amount', 476, 242);
  doc.moveTo(72, 258).lineTo(540, 258).strokeColor('#e2e8f0').stroke();
  doc
    .font('Helvetica')
    .text(estimate.name || industryConfig.estimateDefaultName, 72, 278, { width: 340 })
    .font('Helvetica-Bold')
    .text(value, 476, 278);

  let y = 360;
  const sections = [
    ['Plumbing System', estimate.equipment],
    ['Problem Description', estimate.problemDescription || estimate.note],
    ['Recommended Work', estimate.recommendedWork],
    ['Notes', estimate.notes],
    ['Estimate Terms', settings.estimateTerms],
  ].filter(([, content]) => content);

  sections.forEach(([title, content]) => {
    doc
      .fontSize(11)
      .fillColor('#0f172a')
      .font('Helvetica-Bold')
      .text(title, 48, y)
      .font('Helvetica')
      .text(String(content), 48, y + 18, { width: 516, lineGap: 3 });

    y = doc.y + 20;
  });

  doc
    .fontSize(9)
    .fillColor('#64748b')
    .text(settings.invoiceFooterText || '', 48, 742, { width: 516 });

  doc.end();
  return done;
}

module.exports = { createEstimatePdf };
