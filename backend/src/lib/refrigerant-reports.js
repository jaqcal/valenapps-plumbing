const PDFDocument = require('pdfkit');

const complianceEventTypes = new Set(['LEAK_INSPECTION', 'VERIFICATION_TEST']);
const federalLeakRepairChargeThresholdLbs = 50;
const leakRateMethodLabels = {
  rolling_365: 'Rolling 365-Day Review',
  annualizing: 'Annual Compliance Method',
};

function collectPdf(doc) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    doc.on('data', (chunk) => chunks.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);
  });
}

function dateValue(value) {
  if (!value) return '';
  const dateOnly = typeof value === 'string' ? value.match(/^(\d{4}-\d{2}-\d{2})/)?.[1] : '';
  if (dateOnly) return dateOnly;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return [
    date.getUTCFullYear(),
    String(date.getUTCMonth() + 1).padStart(2, '0'),
    String(date.getUTCDate()).padStart(2, '0'),
  ].join('-');
}

function addMonthsDateValue(value, months) {
  const date = value ? new Date(value) : new Date();
  if (Number.isNaN(date.getTime())) return dateValue(new Date());
  date.setMonth(date.getMonth() + months);
  return dateValue(date);
}

function daysUntilDateValue(value) {
  const today = new Date(dateValue(new Date()));
  const date = new Date(value);
  return Math.ceil((date - today) / 86400000);
}

function csvCell(value) {
  const text = String(value ?? '');
  if (/[",\n\r]/.test(text)) {
    return `"${text.replace(/"/g, '""')}"`;
  }
  return text;
}

function reportFileStamp() {
  return dateValue(new Date()).replace(/-/g, '');
}

function assetCustomerName(asset) {
  return asset.customer?.name || 'Unassigned';
}

function assetSiteName(asset) {
  return asset.siteName || asset.location || 'Unassigned Site';
}

function eventTypeLabel(eventType) {
  const labels = {
    ADDED: 'Refrigerant Added',
    RECOVERED: 'Recovered',
    TRANSFERRED: 'Transferred',
    LEAK_INSPECTION: 'Annual Test',
    REPAIR: 'Repair',
    VERIFICATION_TEST: 'Verification Test',
    DISPOSAL: 'Disposal',
  };
  return labels[eventType] || eventType || '-';
}

function technicianName(user) {
  return (
    user?.technicianProfile?.name ||
    [user?.firstName, user?.lastName].filter(Boolean).join(' ') ||
    user?.email ||
    'Technician'
  );
}

function documentTypeLabel(documentType) {
  const labels = {
    invoice: 'Invoice',
    photo: 'Photo',
    cylinder_receipt: 'Test Kit Record',
    leak_inspection_proof: 'Annual Test Proof',
    other: 'Other',
  };
  return labels[documentType] || documentType || '-';
}

function eventInRange(event, filters = {}) {
  const eventDate = dateValue(event.eventDate);
  if (filters.startDate && eventDate < filters.startDate) return false;
  if (filters.endDate && eventDate > filters.endDate) return false;
  return true;
}

function triggerRateForCategory(category) {
  if (category === 'industrial_process') return 30;
  if (category === 'commercial_refrigeration') return 20;
  return 10;
}

function complianceRuleForAsset(asset) {
  const fullChargeLbs = Number(asset.fullChargeLbs) || 0;
  const containsOds = Boolean(asset.containsOds);
  const federalLeakRepairApplies = containsOds && fullChargeLbs >= federalLeakRepairChargeThresholdLbs;

  return {
    containsOds,
    fullChargeLbs,
    triggerRate: triggerRateForCategory(asset.category),
    triggerRateApplies: federalLeakRepairApplies,
    federalLeakRepairApplies,
    ruleBasis: federalLeakRepairApplies
      ? 'Backflow assembly annual test rule'
      : containsOds
        ? 'Backflow assembly outside annual test threshold'
        : 'Backflow assembly maintenance record',
  };
}

function refrigerantAdded(event) {
  return Number(event.poundsAdded) || 0;
}

function refrigerantRecovered(event) {
  return Number(event.poundsRecovered) || 0;
}

function monthRange(month) {
  const start = new Date(`${month}-01T00:00:00.000Z`);
  const end = new Date(start);
  end.setUTCMonth(end.getUTCMonth() + 1);
  return { start, end };
}

function buildMonthlyRecoveryReport({ events, month }) {
  const { start, end } = monthRange(month);
  const rows = events
    .filter((event) => {
      const eventDate = new Date(event.eventDate);
      return eventDate >= start && eventDate < end && refrigerantRecovered(event) > 0;
    })
    .map((event) => ({
      id: event.id,
      eventDate: dateValue(event.eventDate),
      assetId: event.assetId || '',
      assetName: event.asset?.name || '',
      jobId: event.jobId || '',
      jobPublicId: event.job?.publicId || '',
      refrigerantType: event.refrigerantType,
      poundsRecovered: refrigerantRecovered(event),
      cylinderTag: event.cylinderTag || '',
      transferRecipient: event.transferRecipient || '',
      disposalLocation: event.disposalLocation || '',
      technicianUserId: event.technicianUserId || '',
      notes: event.notes || '',
    }))
    .sort((a, b) => a.refrigerantType.localeCompare(b.refrigerantType) || a.eventDate.localeCompare(b.eventDate));
  const byRefrigerant = rows.reduce((items, row) => {
    const current = items.get(row.refrigerantType) || {
      refrigerantType: row.refrigerantType,
      poundsRecovered: 0,
      eventCount: 0,
    };
    current.poundsRecovered += row.poundsRecovered;
    current.eventCount += 1;
    items.set(row.refrigerantType, current);
    return items;
  }, new Map());
  const totals = [...byRefrigerant.values()]
    .map((item) => ({
      ...item,
      poundsRecovered: Number(item.poundsRecovered.toFixed(3)),
    }))
    .sort((a, b) => a.refrigerantType.localeCompare(b.refrigerantType));

  return {
    generatedAt: new Date().toISOString(),
    month,
    totals: {
      poundsRecovered: Number(rows.reduce((sum, row) => sum + row.poundsRecovered, 0).toFixed(3)),
      eventCount: rows.length,
      refrigerantTypes: totals.length,
    },
    byRefrigerant: totals,
    rows,
  };
}

function monthlyRecoveryReportCsv(report) {
  const summaryRows = [
    ['Month', report.month],
    ['Total Recovered Lbs', report.totals.poundsRecovered.toFixed(3)],
    ['Recovery Events', report.totals.eventCount],
    ['Assembly Types', report.totals.refrigerantTypes],
    [],
    ['Refrigerant', 'Recovered Lbs', 'Events'],
    ...report.byRefrigerant.map((row) => [
      row.refrigerantType,
      row.poundsRecovered.toFixed(3),
      row.eventCount,
    ]),
    [],
    ['Event Date', 'Asset', 'Job', 'Refrigerant', 'Recovered Lbs', 'Cylinder', 'Recipient', 'Disposal Location', 'Notes'],
    ...report.rows.map((row) => [
      row.eventDate,
      row.assetName,
      row.jobPublicId,
      row.refrigerantType,
      row.poundsRecovered.toFixed(3),
      row.cylinderTag,
      row.transferRecipient,
      row.disposalLocation,
      row.notes,
    ]),
  ];

  return `${summaryRows.map((row) => row.map(csvCell).join(',')).join('\n')}\n`;
}

async function monthlyRecoveryReportPdf(report, settings = {}) {
  const doc = new PDFDocument({ margin: 42, size: 'LETTER' });
  const done = collectPdf(doc);
  const companyName = settings.companyName || 'Valen Apps Plumbing';

  doc
    .fontSize(18)
    .fillColor('#0f172a')
    .font('Helvetica-Bold')
    .text('Monthly Refrigerant Recovery Report')
    .fontSize(9)
    .fillColor('#64748b')
    .font('Helvetica')
    .text(`${companyName} | Month ${report.month} | Generated ${dateValue(report.generatedAt)}`);

  const summaryTop = 92;
  const summaryItems = [
    ['Recovered', `${report.totals.poundsRecovered.toFixed(3)} lb`],
    ['Events', report.totals.eventCount],
    ['Refrigerants', report.totals.refrigerantTypes],
  ];
  summaryItems.forEach(([label, value], index) => {
    const x = 42 + index * 170;
    doc
      .roundedRect(x, summaryTop, 150, 58, 8)
      .fill('#f8fafc')
      .fillColor('#64748b')
      .fontSize(8)
      .font('Helvetica-Bold')
      .text(label, x + 12, summaryTop + 12)
      .fillColor('#0f172a')
      .fontSize(15)
      .text(String(value), x + 12, summaryTop + 30);
  });

  let y = 188;
  doc.fillColor('#0f172a').fontSize(11).font('Helvetica-Bold').text('Totals by Refrigerant', 42, y);
  y += 22;
  doc.rect(42, y - 8, 510, 22).fill('#e2e8f0');
  doc.fillColor('#334155').fontSize(8).font('Helvetica-Bold');
  doc.text('Refrigerant', 54, y);
  doc.text('Recovered', 220, y);
  doc.text('Events', 360, y);
  y += 26;

  report.byRefrigerant.forEach((row, index) => {
    if (index % 2 === 0) doc.rect(42, y - 8, 510, 22).fill('#f8fafc');
    doc.fillColor('#0f172a').fontSize(8).font('Helvetica');
    doc.text(row.refrigerantType, 54, y);
    doc.text(`${row.poundsRecovered.toFixed(3)} lb`, 220, y);
    doc.text(String(row.eventCount), 360, y);
    y += 24;
  });

  if (!report.byRefrigerant.length) {
    doc.fillColor('#64748b').fontSize(9).text('No recovery events for this month.', 54, y);
    y += 24;
  }

  y += 18;
  doc.fillColor('#0f172a').fontSize(11).font('Helvetica-Bold').text('Recovery Events', 42, y);
  y += 22;
  doc.rect(42, y - 8, 510, 22).fill('#e2e8f0');
  doc.fillColor('#334155').fontSize(7).font('Helvetica-Bold');
  doc.text('Date', 50, y);
  doc.text('Asset', 100, y);
  doc.text('Refrigerant', 245, y);
  doc.text('Recovered', 330, y);
  doc.text('Cylinder', 410, y);
  y += 24;

  report.rows.slice(0, 18).forEach((row, index) => {
    if (y > 720) {
      doc.addPage();
      y = 54;
    }
    if (index % 2 === 0) doc.rect(42, y - 7, 510, 22).fill('#f8fafc');
    doc.fillColor('#0f172a').fontSize(7).font('Helvetica');
    doc.text(row.eventDate, 50, y, { width: 44 });
    doc.text(row.assetName || '-', 100, y, { width: 130 });
    doc.text(row.refrigerantType, 245, y, { width: 70 });
    doc.text(`${row.poundsRecovered.toFixed(3)} lb`, 330, y, { width: 70 });
    doc.text(row.cylinderTag || '-', 410, y, { width: 110 });
    y += 24;
  });

  if (report.rows.length > 18) {
    doc.fillColor('#64748b').fontSize(8).text(`Showing first 18 of ${report.rows.length} events. Use CSV export for the full table.`, 42, y + 8);
  }

  doc.end();
  return done;
}

function latestAdditionDate(events) {
  return events
    .filter((event) => refrigerantAdded(event) > 0)
    .sort((a, b) => new Date(b.eventDate) - new Date(a.eventDate))[0]?.eventDate;
}

function calculateLeakRate({ asset, events, method }) {
  const fullCharge = Number(asset.fullChargeLbs) || 0;
  if (!fullCharge) return 0;

  const additions = events
    .filter((event) => refrigerantAdded(event) > 0)
    .sort((a, b) => new Date(a.eventDate) - new Date(b.eventDate));

  if (!additions.length) return 0;

  if (method === 'annualizing') {
    const current = additions[additions.length - 1];
    const previous = additions[additions.length - 2];
    const currentDate = new Date(current.eventDate);
    const previousDate = previous ? new Date(previous.eventDate) : null;
    const daysSincePrevious = previousDate
      ? Math.max(1, Math.min(365, Math.ceil((currentDate - previousDate) / 86400000)))
      : 365;

    return (refrigerantAdded(current) / fullCharge) * (365 / daysSincePrevious) * 100;
  }

  const latestDate = new Date(additions[additions.length - 1].eventDate);
  const windowStart = new Date(latestDate);
  windowStart.setDate(windowStart.getDate() - 365);
  const rollingAdded = additions
    .filter((event) => new Date(event.eventDate) >= windowStart && new Date(event.eventDate) <= latestDate)
    .reduce((sum, event) => sum + refrigerantAdded(event), 0);

  return (rollingAdded / fullCharge) * 100;
}

function filterAssemblies(assemblies, filters = {}) {
  return assemblies.filter((asset) => {
    if (filters.customerId && (asset.customerId || 'unassigned') !== filters.customerId) return false;
    if (filters.siteName && assetSiteName(asset) !== filters.siteName) return false;
    if (filters.assetId && asset.id !== filters.assetId) return false;
    return true;
  });
}

function buildComplianceReport({ assemblies, events, filters = {}, leakRateMethod = 'rolling_365' }) {
  const method = leakRateMethodLabels[leakRateMethod] ? leakRateMethod : 'rolling_365';
  const visibleAssemblies = filterAssemblies(assemblies, filters);
  const rows = visibleAssemblies.map((asset) => {
    const rangeEvents = events.filter((event) => event.assetId === asset.id && eventInRange(event, filters));
    const allAssetEvents = events.filter((event) => event.assetId === asset.id);
    const added = rangeEvents.reduce((sum, event) => sum + (Number(event.poundsAdded) || 0), 0);
    const recovered = rangeEvents.reduce((sum, event) => sum + (Number(event.poundsRecovered) || 0), 0);
    const rule = complianceRuleForAsset(asset);
    const fullCharge = rule.fullChargeLbs;
    const leakRate = calculateLeakRate({ asset, events: allAssetEvents, method });
    const triggerRate = rule.triggerRate;
    const lastInspection = allAssetEvents
      .filter((event) => complianceEventTypes.has(event.eventType))
      .sort((a, b) => new Date(b.eventDate) - new Date(a.eventDate))[0];
    const dueDate = addMonthsDateValue(lastInspection?.eventDate || asset.createdAt || asset.updatedAt, 12);
    const daysUntil = daysUntilDateValue(dueDate);
    const exceedsTriggerRate = rule.triggerRateApplies && leakRate >= triggerRate;
    const status = exceedsTriggerRate
      ? 'Trigger Rate Exceeded'
      : daysUntil < 0
        ? 'Overdue'
        : daysUntil <= 30
          ? 'Due Soon'
          : 'Current';

    return {
      assetId: asset.id,
      assetName: asset.name,
      customer: assetCustomerName(asset),
      site: assetSiteName(asset),
      equipmentType: asset.equipmentType,
      refrigerantType: asset.refrigerantType,
      fullChargeLbs: fullCharge,
      added,
      recovered,
      leakRate,
      leakRateMethod: method,
      leakRateMethodLabel: leakRateMethodLabels[method],
      latestAdditionDate: dateValue(latestAdditionDate(allAssetEvents)),
      triggerRate,
      triggerRateApplies: rule.triggerRateApplies,
      exceedsTriggerRate,
      federalLeakRepairApplies: rule.federalLeakRepairApplies,
      ruleBasis: rule.ruleBasis,
      lastInspectionDate: lastInspection ? dateValue(lastInspection.eventDate) : '',
      nextReviewDate: dueDate,
      status,
      containsOds: rule.containsOds,
    };
  }).filter((row) => !filters.status || row.status === filters.status);

  return {
    generatedAt: new Date().toISOString(),
    filters,
    leakRateMethod: method,
    leakRateMethodLabel: leakRateMethodLabels[method],
    totals: {
      assemblies: rows.length,
      odsAssemblies: rows.filter((row) => row.containsOds).length,
      poundsAdded: rows.reduce((sum, row) => sum + row.added, 0),
      complianceRisks: rows.filter((row) => row.status === 'Overdue' || row.exceedsTriggerRate).length,
    },
    rows,
  };
}

function complianceReportCsv(report) {
  const headers = [
    'Asset',
    'Customer',
    'Site',
    'Plumbing System',
    'Refrigerant',
    'Test Interval Months',
    'Pounds Added',
    'Pounds Recovered',
    'Leak Rate %',
    'Leak Rate Method',
    'Trigger Rate %',
    'Trigger Applies',
    'Rule Basis',
    'Last Inspection',
    'Next Review',
    'Status',
    'ODS',
  ];
  const lines = [
    headers.map(csvCell).join(','),
    ...report.rows.map((row) => [
      row.assetName,
      row.customer,
      row.site,
      row.equipmentType,
      row.refrigerantType,
      row.fullChargeLbs.toFixed(3),
      row.added.toFixed(3),
      row.recovered.toFixed(3),
      row.leakRate.toFixed(2),
      row.leakRateMethodLabel,
      row.triggerRate.toFixed(0),
      row.triggerRateApplies ? 'Yes' : 'No',
      row.ruleBasis,
      row.lastInspectionDate,
      row.nextReviewDate,
      row.status,
      row.containsOds ? 'Yes' : 'No',
    ].map(csvCell).join(',')),
  ];

  return `${lines.join('\n')}\n`;
}

async function complianceReportPdf(report, settings = {}) {
  const doc = new PDFDocument({ margin: 42, size: 'LETTER', layout: 'landscape' });
  const done = collectPdf(doc);
  const companyName = settings.companyName || 'Valen Apps Plumbing';
  const pageMargin = 36;
  const tableWidth = doc.page.width - pageMargin * 2;

  doc
    .fontSize(18)
    .fillColor('#0f172a')
    .font('Helvetica-Bold')
    .text('Refrigerant Compliance Report', pageMargin, 36)
    .fontSize(9)
    .fillColor('#64748b')
    .font('Helvetica')
    .text(`${companyName} | Generated ${dateValue(report.generatedAt)} | ${report.leakRateMethodLabel}`, pageMargin, 60);

  const summaryTop = 88;
  const summaryItems = [
    ['Assemblies', report.totals.assemblies],
    ['ODS Assemblies', report.totals.odsAssemblies],
    ['Pounds Added', `${report.totals.poundsAdded.toFixed(3)} lb`],
    ['Compliance Risks', report.totals.complianceRisks],
  ];
  summaryItems.forEach(([label, value], index) => {
    const cardGap = 18;
    const cardWidth = (tableWidth - cardGap * 3) / 4;
    const x = pageMargin + index * (cardWidth + cardGap);
    doc
      .roundedRect(x, summaryTop, cardWidth, 54, 8)
      .fill('#f8fafc')
      .fillColor('#64748b')
      .fontSize(8)
      .font('Helvetica-Bold')
      .text(label, x + 12, summaryTop + 12)
      .fillColor('#0f172a')
      .fontSize(15)
      .text(String(value), x + 12, summaryTop + 28);
  });

  const startY = 170;
  const columnSpecs = [
    ['Asset', 108],
    ['Customer / Site', 122],
    ['Refrig.', 54],
    ['Charge', 46],
    ['Added', 46],
    ['Recovered', 56],
    ['Leak %', 42],
    ['Trigger %', 42],
    ['Last Insp.', 58],
    ['Next Review', 58],
    ['Status', 88],
  ];
  const columns = columnSpecs.reduce((items, [label, width], index) => {
    const previous = items[index - 1];
    const x = previous ? previous.x + previous.width : pageMargin;
    items.push({ label, x, width });
    return items;
  }, []);

  doc.rect(pageMargin, startY - 10, tableWidth, 24).fill('#e2e8f0');
  columns.forEach(({ label, x, width }) => {
    doc.fillColor('#334155').fontSize(6.5).font('Helvetica-Bold').text(label, x, startY - 3, { width });
  });

  let y = startY + 22;
  report.rows.slice(0, 18).forEach((row, index) => {
    if (index % 2 === 0) {
      doc.rect(pageMargin, y - 6, tableWidth, 30).fill('#f8fafc');
    }
    const values = [
      row.assetName,
      `${row.customer}\n${row.site}`,
      row.refrigerantType,
      row.fullChargeLbs.toFixed(3),
      row.added.toFixed(3),
      row.recovered.toFixed(3),
      row.leakRate.toFixed(2),
      row.triggerRate.toFixed(0),
      row.lastInspectionDate || '-',
      row.nextReviewDate,
      row.status,
    ];
    columns.forEach(({ x, width }, columnIndex) => {
      doc
        .fillColor(row.status === 'Overdue' && columnIndex === 10 ? '#b45309' : '#0f172a')
        .fontSize(6.2)
        .font(columnIndex === 0 || columnIndex === 9 || columnIndex === 10 ? 'Helvetica-Bold' : 'Helvetica')
        .text(String(values[columnIndex] ?? ''), x, y, { width, lineGap: 1 });
    });
    y += 32;
  });

  if (report.rows.length > 18) {
    doc
      .fillColor('#64748b')
      .fontSize(8)
      .text(`Showing first 18 of ${report.rows.length} rows. Use CSV export for the full table.`, pageMargin, y + 8);
  }

  doc.end();
  return done;
}

async function complianceAuditPacketPdf(report, events = [], settings = {}) {
  const doc = new PDFDocument({ margin: 42, size: 'LETTER' });
  const done = collectPdf(doc);
  const companyName = settings.companyName || 'Valen Apps Plumbing';
  const riskRows = report.rows.filter((row) => row.status !== 'Current');
  const documents = events.flatMap((event) =>
    (event.attachments || []).map((attachment) => ({
      ...attachment,
      event,
    })),
  );

  const addFooter = () => {
    doc
      .fontSize(7)
      .fillColor('#94a3b8')
      .text('Report audit packet contains filtered compliance rows, event references, and supporting document links. Signed private storage links are short-lived.', 42, 742, {
        width: 510,
        align: 'center',
      });
  };

  doc
    .fontSize(18)
    .fillColor('#0f172a')
    .font('Helvetica-Bold')
    .text('Refrigerant Report Audit Packet')
    .fontSize(9)
    .fillColor('#64748b')
    .font('Helvetica')
    .text(`${companyName} | Generated ${dateValue(report.generatedAt)} | ${report.leakRateMethodLabel}`);

  let y = 92;
  const summaryItems = [
    ['Assemblies', report.totals.assemblies],
    ['ODS Assemblies', report.totals.odsAssemblies],
    ['Added', `${report.totals.poundsAdded.toFixed(3)} lb`],
    ['Risks', report.totals.complianceRisks],
  ];
  summaryItems.forEach(([label, value], index) => {
    const x = 42 + index * 128;
    doc
      .roundedRect(x, y, 112, 54, 8)
      .fill('#f8fafc')
      .fillColor('#64748b')
      .fontSize(8)
      .font('Helvetica-Bold')
      .text(label, x + 10, y + 11)
      .fillColor('#0f172a')
      .fontSize(14)
      .text(String(value), x + 10, y + 28, { width: 92 });
  });
  y += 82;

  doc.fillColor('#0f172a').fontSize(11).font('Helvetica-Bold').text('Compliance Risks', 42, y);
  y += 20;
  if (!riskRows.length) {
    doc.fillColor('#64748b').fontSize(9).font('Helvetica').text('No compliance risks in the selected report scope.', 42, y);
    y += 24;
  } else {
    doc.rect(42, y - 8, 510, 22).fill('#e2e8f0');
    doc.fillColor('#334155').fontSize(7).font('Helvetica-Bold');
    doc.text('Asset', 50, y, { width: 140 });
    doc.text('Leak %', 198, y, { width: 45 });
    doc.text('Trigger', 250, y, { width: 45 });
    doc.text('Next Review', 302, y, { width: 70 });
    doc.text('Status', 382, y, { width: 150 });
    y += 24;

    riskRows.slice(0, 12).forEach((row, index) => {
      if (index % 2 === 0) doc.rect(42, y - 7, 510, 30).fill('#f8fafc');
      doc.fillColor('#0f172a').fontSize(7).font('Helvetica-Bold').text(row.assetName, 50, y, { width: 140 });
      doc.fillColor('#64748b').fontSize(6.5).font('Helvetica').text(`${row.customer}\n${row.site}`, 50, y + 10, { width: 140, height: 18 });
      doc.fillColor('#0f172a').fontSize(7).text(row.leakRate.toFixed(2), 198, y, { width: 45 });
      doc.text(row.triggerRate.toFixed(0), 250, y, { width: 45 });
      doc.text(row.nextReviewDate || '-', 302, y, { width: 70 });
      doc
        .fillColor(row.status === 'Trigger Rate Exceeded' || row.status === 'Overdue' ? '#b45309' : '#2563eb')
        .font('Helvetica-Bold')
        .text(row.status, 382, y, { width: 150 });
      y += 34;
    });
    if (riskRows.length > 12) {
      doc.fillColor('#64748b').fontSize(8).font('Helvetica').text(`Showing first 12 of ${riskRows.length} risk rows. Use CSV export for the full table.`, 42, y + 4);
      y += 24;
    }
  }

  if (y > 585) {
    addFooter();
    doc.addPage();
    y = 54;
  } else {
    y += 12;
  }

  doc.fillColor('#0f172a').fontSize(11).font('Helvetica-Bold').text('Recent Events In Scope', 42, y);
  y += 20;
  if (!events.length) {
    doc.fillColor('#64748b').fontSize(9).font('Helvetica').text('No backflow events match this report scope.', 42, y);
    y += 24;
  } else {
    events.slice(0, 14).forEach((event, index) => {
      if (y > 710) {
        addFooter();
        doc.addPage();
        y = 54;
      }
      if (index % 2 === 0) doc.rect(42, y - 6, 510, 28).fill('#f8fafc');
      doc.fillColor('#0f172a').fontSize(8).font('Helvetica-Bold').text(event.asset?.name || 'Unknown asset', 50, y, { width: 145 });
      doc.fillColor('#64748b').fontSize(7).font('Helvetica').text(`${eventTypeLabel(event.eventType)} | ${dateValue(event.eventDate)}`, 202, y, { width: 150 });
      doc.text(`${event.refrigerantType || event.asset?.refrigerantType || '-'} | +${Number(event.poundsAdded || 0).toFixed(3)} / -${Number(event.poundsRecovered || 0).toFixed(3)} lb`, 360, y, { width: 170 });
      y += 30;
    });
  }

  if (y > 585) {
    addFooter();
    doc.addPage();
    y = 54;
  } else {
    y += 12;
  }

  doc.fillColor('#0f172a').fontSize(11).font('Helvetica-Bold').text('Supporting Documents Index', 42, y);
  y += 22;
  if (!documents.length) {
    doc.fillColor('#64748b').fontSize(9).font('Helvetica').text('No supporting documents are attached to events in this report scope.', 42, y);
  } else {
    doc.rect(42, y - 8, 510, 22).fill('#e2e8f0');
    doc.fillColor('#334155').fontSize(7).font('Helvetica-Bold');
    doc.text('Event / Asset', 50, y, { width: 145 });
    doc.text('Type', 202, y, { width: 95 });
    doc.text('File', 304, y, { width: 125 });
    doc.text('Access', 436, y, { width: 92 });
    y += 24;

    documents.slice(0, 20).forEach((attachment, index) => {
      if (y > 710) {
        addFooter();
        doc.addPage();
        y = 54;
      }
      if (index % 2 === 0) doc.rect(42, y - 7, 510, 32).fill('#f8fafc');
      const accessUrl = attachment.downloadUrl || attachment.url;
      const accessLabel = accessUrl
        ? attachment.downloadUrlExpiresIn
          ? `Signed ${Math.round(Number(attachment.downloadUrlExpiresIn) / 60)} min`
          : 'External'
        : attachment.downloadUrlError
          ? 'Unavailable'
          : 'Stored ref';
      doc.fillColor('#0f172a').fontSize(7).font('Helvetica-Bold').text(attachment.event.asset?.name || 'Unknown asset', 50, y, { width: 145 });
      doc.fillColor('#64748b').fontSize(6.5).font('Helvetica').text(dateValue(attachment.event.eventDate), 50, y + 10, { width: 145 });
      doc.fillColor('#0f172a').fontSize(7).text(documentTypeLabel(attachment.documentType), 202, y, { width: 95 });
      doc.text(attachment.fileName || '-', 304, y, { width: 125, height: 18 });
      if (accessUrl) {
        doc.fillColor('#2563eb').text(accessLabel, 436, y, { width: 92, link: accessUrl, underline: true });
      } else {
        doc.fillColor(attachment.downloadUrlError ? '#b45309' : '#0f172a').text(accessLabel, 436, y, { width: 92 });
      }
      y += 36;
    });
    if (documents.length > 20) {
      doc.fillColor('#64748b').fontSize(8).font('Helvetica').text(`Showing first 20 of ${documents.length} documents.`, 42, y + 4);
    }
  }

  addFooter();
  doc.end();
  return done;
}

async function refrigerantEventAuditPacketPdf(event, settings = {}) {
  const doc = new PDFDocument({ margin: 42, size: 'LETTER' });
  const done = collectPdf(doc);
  const companyName = settings.companyName || 'Valen Apps Plumbing';
  const asset = event.asset || {};
  const job = event.job || {};
  const attachments = event.attachments || [];
  const quantityRows = [
    Number(event.poundsAdded) > 0 && ['Pounds Added', `${Number(event.poundsAdded).toFixed(3)} lb`],
    Number(event.poundsRecovered) > 0 && ['Pounds Recovered', `${Number(event.poundsRecovered).toFixed(3)} lb`],
    Number(event.poundsTransferred) > 0 && ['Pounds Transferred', `${Number(event.poundsTransferred).toFixed(3)} lb`],
  ].filter(Boolean);
  const detailRows = [
    ['Event ID', event.id],
    ['Event Type', eventTypeLabel(event.eventType)],
    ['Event Date', dateValue(event.eventDate)],
    ['Refrigerant', event.refrigerantType || asset.refrigerantType || '-'],
    ['Asset', asset.name || 'Unknown asset'],
    ['Customer', asset.customer?.name || job.customerName || '-'],
    ['Site', assetSiteName(asset)],
    ['Plumbing System Type', asset.equipmentType || '-'],
    ['Full Charge', asset.fullChargeLbs ? `${Number(asset.fullChargeLbs).toFixed(3)} lb` : '-'],
    ['Contains ODS', asset.containsOds ? 'Yes' : 'No'],
    ['Job', job.publicId ? `${job.publicId} - ${job.type || job.customerName || ''}` : event.jobId || '-'],
    ['Technician', technicianName(event.technicianUser)],
    ['Cylinder Tag', event.cylinderTag || '-'],
    ['Transfer Recipient', event.transferRecipient || '-'],
    ['Disposal Location', event.disposalLocation || '-'],
    ['Annual Test Method', event.leakInspectionMethod || '-'],
    ['Leak Locations', Array.isArray(event.leakLocations) && event.leakLocations.length ? event.leakLocations.join(', ') : '-'],
    ['Verification Type', event.verificationTestType || '-'],
    ['Verification Result', event.verificationTestResult || '-'],
    ['Created', dateValue(event.createdAt)],
    ['Updated', dateValue(event.updatedAt)],
  ];

  doc
    .fontSize(18)
    .fillColor('#0f172a')
    .font('Helvetica-Bold')
    .text('Refrigerant Event Audit Packet')
    .fontSize(9)
    .fillColor('#64748b')
    .font('Helvetica')
    .text(`${companyName} | Generated ${dateValue(new Date())}`);

  let y = 92;
  doc.fillColor('#0f172a').fontSize(12).font('Helvetica-Bold').text('Event Summary', 42, y);
  y += 22;

  const summaryItems = [
    ['Event', eventTypeLabel(event.eventType)],
    ['Date', dateValue(event.eventDate)],
    ['Asset', asset.name || 'Unknown asset'],
  ];
  summaryItems.forEach(([label, value], index) => {
    const x = 42 + index * 170;
    doc
      .roundedRect(x, y, 150, 58, 8)
      .fill('#f8fafc')
      .fillColor('#64748b')
      .fontSize(8)
      .font('Helvetica-Bold')
      .text(label, x + 12, y + 12)
      .fillColor('#0f172a')
      .fontSize(12)
      .text(String(value || '-'), x + 12, y + 30, { width: 126 });
  });
  y += 86;

  if (quantityRows.length) {
    doc.fillColor('#0f172a').fontSize(11).font('Helvetica-Bold').text('Quantities', 42, y);
    y += 18;
    quantityRows.forEach(([label, value], index) => {
      const x = 42 + index * 170;
      doc
        .roundedRect(x, y, 150, 44, 8)
        .fill('#ecfeff')
        .fillColor('#0f766e')
        .fontSize(8)
        .font('Helvetica-Bold')
        .text(label, x + 12, y + 10)
        .fillColor('#0f172a')
        .fontSize(13)
        .text(value, x + 12, y + 25);
    });
    y += 70;
  }

  doc.fillColor('#0f172a').fontSize(11).font('Helvetica-Bold').text('Record Details', 42, y);
  y += 18;
  detailRows.forEach(([label, value], index) => {
    if (y > 700) {
      doc.addPage();
      y = 54;
    }
    if (index % 2 === 0) doc.rect(42, y - 5, 510, 21).fill('#f8fafc');
    doc.fillColor('#64748b').fontSize(7.5).font('Helvetica-Bold').text(label, 52, y, { width: 120 });
    doc.fillColor('#0f172a').fontSize(8).font('Helvetica').text(String(value || '-'), 180, y, { width: 350 });
    y += 22;
  });

  if (event.notes) {
    if (y > 650) {
      doc.addPage();
      y = 54;
    }
    y += 8;
    doc.fillColor('#0f172a').fontSize(11).font('Helvetica-Bold').text('Notes', 42, y);
    y += 18;
    doc
      .roundedRect(42, y - 6, 510, 62, 8)
      .fill('#f8fafc')
      .fillColor('#0f172a')
      .fontSize(8)
      .font('Helvetica')
      .text(event.notes, 54, y + 2, { width: 486, height: 48 });
    y += 78;
  }

  if (y > 620) {
    doc.addPage();
    y = 54;
  } else {
    y += 8;
  }
  doc.fillColor('#0f172a').fontSize(11).font('Helvetica-Bold').text('Supporting Documents', 42, y);
  y += 22;

  if (!attachments.length) {
    doc.fillColor('#64748b').fontSize(9).font('Helvetica').text('No supporting documents are attached to this event.', 42, y);
  } else {
    doc.rect(42, y - 8, 510, 22).fill('#e2e8f0');
    doc.fillColor('#334155').fontSize(7).font('Helvetica-Bold');
    doc.text('Type', 50, y, { width: 95 });
    doc.text('File', 150, y, { width: 185 });
    doc.text('Size', 340, y, { width: 52 });
    doc.text('Access', 400, y, { width: 135 });
    y += 24;

    attachments.forEach((attachment, index) => {
      if (y > 720) {
        doc.addPage();
        y = 54;
      }
      if (index % 2 === 0) doc.rect(42, y - 7, 510, 30).fill('#f8fafc');
      const size = attachment.fileSize ? `${Math.round(Number(attachment.fileSize) / 1024)} KB` : '-';
      const reference = attachment.downloadUrl || attachment.url || attachment.storageKey || '-';
      const accessLabel = attachment.downloadUrl
        ? attachment.downloadUrlExpiresIn
          ? `Signed link (${Math.round(Number(attachment.downloadUrlExpiresIn) / 60)} min)`
          : 'External link'
        : attachment.downloadUrlError
          ? 'Link unavailable'
          : reference === '-'
            ? '-'
            : 'Stored reference';
      doc.fillColor('#0f172a').fontSize(7).font('Helvetica');
      doc.text(documentTypeLabel(attachment.documentType), 50, y, { width: 95 });
      doc.text(attachment.fileName || '-', 150, y, { width: 185 });
      doc.text(size, 340, y, { width: 52 });
      if (attachment.downloadUrl || attachment.url) {
        doc
          .fillColor('#2563eb')
          .text(accessLabel, 400, y, { width: 135, link: attachment.downloadUrl || attachment.url, underline: true });
      } else {
        doc.fillColor('#0f172a').text(accessLabel, 400, y, { width: 135 });
      }
      if (attachment.downloadUrlError) {
        doc.fillColor('#b45309').fontSize(6.5).text(attachment.downloadUrlError, 400, y + 11, { width: 135, height: 18 });
      } else if (!attachment.downloadUrl && attachment.storageKey) {
        doc.fillColor('#64748b').fontSize(6.5).text(attachment.storageKey, 400, y + 11, { width: 135, height: 18 });
      }
      y += 36;
    });
  }

  doc
    .fontSize(7)
    .fillColor('#94a3b8')
    .text('Audit packet contains event metadata and supporting document references. Signed private storage links are short-lived.', 42, 742, {
      width: 510,
      align: 'center',
    });

  doc.end();
  return done;
}

module.exports = {
  buildComplianceReport,
  buildMonthlyRecoveryReport,
  complianceRuleForAsset,
  complianceAuditPacketPdf,
  complianceReportCsv,
  complianceReportPdf,
  federalLeakRepairChargeThresholdLbs,
  leakRateMethodLabels,
  monthlyRecoveryReportCsv,
  monthlyRecoveryReportPdf,
  refrigerantEventAuditPacketPdf,
  reportFileStamp,
};
