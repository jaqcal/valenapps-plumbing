import { toneForStatus } from "./invoices";

export function estimateUiRecord(estimate, pdfRecords = {}) {
  const backendPdfRecord = estimate.pdfGeneratedAt || estimate.pdfSentAt
    ? {
        fileName:
          estimate.pdfFileName ||
          `estimate-${String(estimate.publicId || estimate.id).toLowerCase()}.pdf`,
        generatedAt: estimate.pdfGeneratedAt || estimate.pdfSentAt,
        sentAt: estimate.pdfSentAt || null,
        sentTo: estimate.pdfSentTo || null,
        estimateId: estimate.id,
        estimateNumber: estimate.publicId || estimate.id,
      }
    : null;

  return {
    ...estimate,
    dbId: estimate.id,
    id: estimate.publicId || estimate.id,
    meta: `${estimate.publicId || estimate.id} • ${estimate.customerName}`,
    tone: toneForStatus(estimate.status),
    pdfRecord:
      backendPdfRecord ||
      pdfRecords[estimate.id] ||
      pdfRecords[estimate.publicId] ||
      null,
  };
}
