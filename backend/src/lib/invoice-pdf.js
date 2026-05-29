const PDFDocument = require('pdfkit');
const { industryConfig } = require('./industry');
const { amountDisplayFromInvoice } = require('./money');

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

function templateColors(template, accent) {
  if (template === 'modern') {
    return { header: '#0f172a', panel: '#eef2ff', muted: '#475569', accent };
  }
  if (template === 'service') {
    return { header: accent, panel: '#f0fdf4', muted: '#3f6212', accent: '#16a34a' };
  }

  return { header: accent, panel: '#f8fafc', muted: '#64748b', accent };
}

function invoiceLineItems(invoice) {
  return Array.isArray(invoice?.lineItems)
    ? invoice.lineItems
        .map((item) => ({
          description: String(item.description || '').trim(),
          quantity: Number(item.quantity) || 1,
          unitCost: item.unitCost || '$0.00',
          total: item.total || money((Number(item.quantity) || 1) * Number(String(item.unitCost || '').replace(/[^0-9.-]/g, ''))),
        }))
        .filter((item) => item.description)
    : [];
}

function invoiceGeneratedDate(invoice) {
  const source = invoice?.pdfGeneratedAt || invoice?.pdfSentAt || invoice?.createdAt || new Date();
  const date = new Date(source);
  return Number.isNaN(date.getTime()) ? new Date() : date;
}

function invoiceTermsDays(terms) {
  const text = String(terms || '').trim();
  const netMatch = text.match(/\bnet\s*(\d{1,3})\b/i);
  if (netMatch) return Number(netMatch[1]);

  const dayMatch = text.match(/\b(\d{1,3})\s*days?\b/i);
  if (dayMatch) return Number(dayMatch[1]);

  return 0;
}

function addDays(date, days) {
  const next = new Date(date);
  next.setDate(next.getDate() + days);
  return next;
}

function displayDate(date) {
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(date);
}

async function createInvoicePdf(invoice, settings = {}) {
  const doc = new PDFDocument({ margin: 48, size: 'LETTER' });
  const done = collectPdf(doc);
  const accent = settings.invoiceAccentColor || '#2563eb';
  const template = settings.invoiceTemplate || 'classic';
  const colors = templateColors(template, accent);
  const invoiceNumber = invoice.publicId || invoice.id;
  const customerName = invoice.customerName || industryConfig.customerLabel;
  const amount = Number.isInteger(invoice.amountCents)
    ? amountDisplayFromInvoice(invoice)
    : money(invoice.value);
  const logo = imageBufferFromDataUrl(settings.invoiceLogoDataUrl);
  const description = invoice.workDone || invoice.problemDescription || invoice.note || settings.invoiceNote || 'Plumbing invoice';
  const invoiceNotes = invoice.notes || invoice.note;
  const lineItems = invoiceLineItems(invoice);
  const terms = invoice.terms || settings.invoiceTerms || 'Net 15';
  const dueDate = addDays(invoiceGeneratedDate(invoice), invoiceTermsDays(terms));
  const companyContact = [settings.replyToEmail, settings.phone, settings.serviceArea]
    .filter(Boolean)
    .join(' | ');

  if (template === 'modern') {
    doc.rect(0, 0, doc.page.width, 132).fill(colors.header);
  } else if (template === 'service') {
    doc.rect(0, 0, doc.page.width, 10).fill(colors.header);
    doc.rect(48, 128, 516, 1).fill('#bbf7d0');
  } else {
    doc.rect(0, 0, doc.page.width, 10).fill(colors.header);
  }

  if (logo) {
    try {
      doc.image(logo, 48, 36, { fit: [110, 48] });
    } catch {
      doc
        .fontSize(18)
        .fillColor(template === 'modern' ? '#ffffff' : '#0f172a')
        .text(settings.companyName || industryConfig.appName, 48, 50);
    }
  } else {
    doc
      .fontSize(18)
      .fillColor(template === 'modern' ? '#ffffff' : '#0f172a')
      .text(settings.companyName || industryConfig.appName, 48, 50);
  }

  if (companyContact) {
    doc
      .fontSize(9)
      .fillColor(template === 'modern' ? '#cbd5e1' : colors.muted)
      .text(companyContact, 48, 86, { width: 270 });
  }

  doc
    .fontSize(28)
    .fillColor(template === 'modern' ? '#ffffff' : '#0f172a')
    .text(settings.invoiceHeading || 'Invoice', 408, 48, { width: 156, align: 'left' })
    .fontSize(10)
    .font('Helvetica')
    .text(`${settings.invoiceNumberPrefix || 'INV'} ${invoiceNumber || ''}`, 408, 78)
    .text(`Status: ${invoice.status || 'Ready'}`, 408, 94);

  if (template !== 'modern') {
    doc.moveTo(48, 118).lineTo(564, 118).strokeColor('#e2e8f0').stroke();
  }

  doc
    .fontSize(11)
    .fillColor('#0f172a')
    .font('Helvetica-Bold')
    .text('Bill To', 48, 150)
    .font('Helvetica')
    .text(customerName, 48, 168)
    .font('Helvetica-Bold')
    .text('Terms', 408, 150, { width: 132, align: 'right' })
    .font('Helvetica')
    .text(terms, 408, 168, { width: 132, align: 'right' })
    .font('Helvetica-Bold')
    .text('Due Date', 408, 196, { width: 132, align: 'right' })
    .font('Helvetica')
    .text(displayDate(dueDate), 408, 214, { width: 132, align: 'right' });

  const itemPanelHeight = lineItems.length
    ? Math.max(120, 74 + lineItems.length * 24)
    : template === 'service' ? 112 : 88;
  const itemPanelY = 245;
  const itemHeaderY = itemPanelY + 31;
  const itemDividerY = itemPanelY + 45;
  const itemRowStartY = itemPanelY + 63;
  doc.roundedRect(48, itemPanelY, 516, itemPanelHeight, 10).fill(colors.panel);
  doc
    .fillColor('#0f172a')
    .fontSize(10)
    .font('Helvetica-Bold')
    .text('Description', 72, itemHeaderY)
    .text('Qty', 352, itemHeaderY, { width: 40, align: 'right' })
    .text('Unit', 404, itemHeaderY, { width: 54, align: 'right' })
    .text('Amount', 476, itemHeaderY);
  doc.moveTo(72, itemDividerY).lineTo(540, itemDividerY).strokeColor('#e2e8f0').stroke();
  if (lineItems.length) {
    lineItems.forEach((item, index) => {
      const y = itemRowStartY + index * 24;
      doc
        .font('Helvetica')
        .fontSize(9)
        .fillColor('#0f172a')
        .text(item.description, 72, y, { width: 260 })
        .text(String(item.quantity), 352, y, { width: 40, align: 'right' })
        .text(item.unitCost, 404, y, { width: 54, align: 'right' })
        .font('Helvetica-Bold')
        .text(item.total, 476, y, { width: 64, align: 'left' });
    });
  } else {
    doc
      .font('Helvetica')
      .text(description, 72, itemRowStartY, { width: 260 })
      .font('Helvetica-Bold')
      .text(amount, 476, itemRowStartY);
  }

  if (template === 'service') {
    doc
      .font('Helvetica')
      .fontSize(9)
      .fillColor(colors.muted)
      .text('Includes labor, materials, diagnostics, and closeout documentation.', 72, itemPanelY + itemPanelHeight - 25, {
        width: 360,
      });
  }

  const totalY = Math.max(380, itemPanelY + itemPanelHeight + 23);
  doc
    .fontSize(15)
    .fillColor('#0f172a')
    .font('Helvetica-Bold')
    .text('Total', 408, totalY)
    .fillColor(colors.accent)
    .text(amount, 476, totalY);

  const paymentY = totalY + 55;
  doc
    .fontSize(11)
    .fillColor('#0f172a')
    .font('Helvetica-Bold')
    .text('Payment Instructions', 48, paymentY)
    .font('Helvetica')
    .text(settings.invoicePaymentInstructions || '', 48, paymentY + 20, {
      width: 516,
      lineGap: 3,
    });

  if (invoiceNotes) {
    const notesY = doc.y + 42;
    doc
      .font('Helvetica-Bold')
      .text('Notes', 48, notesY)
      .font('Helvetica')
      .text(invoiceNotes, 48, notesY + 20, { width: 516, lineGap: 3 });
  }

  const safeFooterY = 710;
  const bottomLimitY = doc.page.height - doc.page.margins.bottom - 16;
  let footerY = doc.y + 36 <= safeFooterY ? safeFooterY : doc.y + 36;
  if (footerY > bottomLimitY) {
    doc.addPage();
    footerY = 48;
  }
  doc
    .fontSize(9)
    .fillColor('#64748b')
    .text(settings.invoiceFooterText || '', 48, footerY, { width: 516 });

  doc.end();
  return done;
}

module.exports = { createInvoicePdf };
