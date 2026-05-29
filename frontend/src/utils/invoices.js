export const invoiceStatusOptions = ["Ready", "Sent", "Paid", "Blocked"];

export function invoiceAmountValue(invoice) {
  if (Number.isInteger(invoice?.amountCents)) {
    return invoice.amountCents / 100;
  }

  return invoice?.value || 0;
}

export function toneForStatus(status) {
  return status === "Approved" || status === "Paid"
    ? "green"
    : status === "Ready" || status === "Blocked"
      ? "amber"
      : status === "Sent"
        ? "blue"
        : "slate";
}

export function invoiceQuickBooksBadges(invoice) {
  const quickBooksStatus = invoice.quickBooksSyncStatus;
  const paymentStatus = invoice.paymentStatus;
  const quickBooksBadges = [];

  if (invoice.quickBooksInvoiceId && quickBooksStatus === "SYNCED") {
    quickBooksBadges.push({ label: "QB synced", tone: "purple" });
  } else if (quickBooksStatus === "SYNCING") {
    quickBooksBadges.push({ label: "QB syncing", tone: "purple" });
  } else if (quickBooksStatus === "ERROR") {
    quickBooksBadges.push({ label: "QB error", tone: "purple" });
  } else if (quickBooksStatus === "DELETED") {
    quickBooksBadges.push({ label: "QB deleted", tone: "purple" });
  } else if (invoice.billingSource === "quickbooks") {
    quickBooksBadges.push({ label: "QB pending", tone: "purple" });
  }

  if (paymentStatus === "PAID") {
    quickBooksBadges.push({ label: "QB paid", tone: "purple" });
  } else if (paymentStatus === "PARTIAL") {
    quickBooksBadges.push({ label: "QB partial", tone: "purple" });
  } else if (paymentStatus === "VOID") {
    quickBooksBadges.push({ label: "QB void", tone: "purple" });
  } else if (paymentStatus === "DELETED" && quickBooksStatus !== "DELETED") {
    quickBooksBadges.push({ label: "QB deleted", tone: "purple" });
  }

  return quickBooksBadges;
}

export function invoiceUiRecord(invoice, pdfRecords = {}) {
  const backendPdfRecord = invoice.pdfGeneratedAt || invoice.pdfSentAt
    ? {
        fileName:
          invoice.pdfFileName ||
          `invoice-${String(invoice.publicId || invoice.id).toLowerCase()}.pdf`,
        generatedAt: invoice.pdfGeneratedAt || invoice.pdfSentAt,
        sentAt: invoice.pdfSentAt || null,
        sentTo: invoice.pdfSentTo || null,
        invoiceId: invoice.id,
        invoiceNumber: invoice.publicId || invoice.id,
      }
    : null;

  return {
    ...invoice,
    dbId: invoice.id,
    id: invoice.publicId || invoice.id,
    name: invoice.customerName,
    meta: `${invoice.publicId || invoice.id} • ${invoice.terms}`,
    tone: toneForStatus(invoice.status),
    badges: invoiceQuickBooksBadges(invoice),
    pdfRecord:
      backendPdfRecord ||
      pdfRecords[invoice.id] ||
      pdfRecords[invoice.publicId] ||
      null,
  };
}
