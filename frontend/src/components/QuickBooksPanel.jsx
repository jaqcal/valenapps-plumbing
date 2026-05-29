import { useState } from "react";
import Button from "./ui/Button";
import { formatCurrency } from "../utils/currency";

export default function QuickBooksPanel({
  invoice,
  quickBooksEntitled = false,
  quickBooksConnected = false,
  onSyncQuickBooks,
  onRefreshQuickBooks,
  variant = "actions",
}) {
  const [isSyncingQuickBooks, setIsSyncingQuickBooks] = useState(false);
  const [isRefreshingQuickBooks, setIsRefreshingQuickBooks] = useState(false);

  if (!quickBooksEntitled || !invoice) return null;

  const quickBooksSynced = Boolean(invoice.quickBooksInvoiceId);
  const canSyncQuickBooks =
    quickBooksConnected && !quickBooksSynced && !isSyncingQuickBooks;
  const quickBooksButtonLabel = quickBooksSynced
    ? "Synced to QuickBooks"
    : isSyncingQuickBooks
      ? "Sending..."
      : quickBooksConnected
        ? "Send to QuickBooks"
        : "QuickBooks Not Connected";
  const quickBooksPaymentSummary = invoice.paymentStatus === "PAID"
    ? `Paid${invoice.quickBooksPaidAt ? ` ${new Date(invoice.quickBooksPaidAt).toLocaleDateString()}` : ""}`
    : invoice.quickBooksBalance
      ? `Balance ${formatCurrency(invoice.quickBooksBalance)}`
      : "";

  const syncQuickBooks = async () => {
    if (!canSyncQuickBooks) return;

    try {
      setIsSyncingQuickBooks(true);
      await onSyncQuickBooks?.(invoice);
    } finally {
      setIsSyncingQuickBooks(false);
    }
  };
  const refreshQuickBooks = async () => {
    if (!quickBooksConnected || !quickBooksSynced || isRefreshingQuickBooks) return;

    try {
      setIsRefreshingQuickBooks(true);
      await onRefreshQuickBooks?.(invoice);
    } finally {
      setIsRefreshingQuickBooks(false);
    }
  };

  if (variant === "status") {
    return (
      <span className={quickBooksSynced ? "text-emerald-700" : "text-slate-500"}>
        {quickBooksSynced
          ? [
              `QuickBooks synced ${invoice.quickBooksInvoiceId}`,
              quickBooksPaymentSummary,
              quickBooksConnected ? "" : "Reconnect to refresh",
            ].filter(Boolean).join(" • ")
          : quickBooksConnected
            ? "QuickBooks ready"
            : "QuickBooks not connected"}
      </span>
    );
  }

  if (quickBooksConnected && !quickBooksSynced) {
    return (
      <Button
        type="button"
        variant="secondary"
        className="rounded-xl px-3 py-2"
        disabled={!canSyncQuickBooks}
        onClick={syncQuickBooks}
      >
        {quickBooksButtonLabel}
      </Button>
    );
  }

  if (quickBooksConnected && quickBooksSynced) {
    return (
      <Button
        type="button"
        variant="secondary"
        className="rounded-xl px-3 py-2"
        disabled={isRefreshingQuickBooks}
        onClick={refreshQuickBooks}
      >
        {isRefreshingQuickBooks ? "Refreshing..." : "Refresh QB"}
      </Button>
    );
  }

  return null;
}
