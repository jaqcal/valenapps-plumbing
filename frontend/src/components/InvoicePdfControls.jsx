import { useState } from "react";
import Button from "./ui/Button";
import Icon from "./ui/Icon";

export default function InvoicePdfControls({
  customerEmail = "",
  invoice,
  onDownloadPdf,
  onSendPdf,
  showActions = true,
}) {
  const [pendingAction, setPendingAction] = useState("");

  if (!invoice) return null;

  const isDownloading = pendingAction === "download";
  const isSending = pendingAction === "send";
  const pdfDate = invoice.pdfRecord?.generatedAt
    ? new Date(invoice.pdfRecord.generatedAt).toLocaleDateString()
    : "";
  const downloadLabel = isDownloading
    ? "Generating..."
    : invoice.pdfRecord
      ? "Regenerate PDF"
      : "Download PDF";
  const sendPdf = async () => {
    if (!customerEmail || isSending || isDownloading) return;

    try {
      setPendingAction("send");
      await onSendPdf?.(invoice, customerEmail);
    } finally {
      setPendingAction("");
    }
  };
  const downloadPdf = async () => {
    if (isDownloading || isSending) return;

    try {
      setPendingAction("download");
      await onDownloadPdf?.(invoice);
    } finally {
      setPendingAction("");
    }
  };

  return (
    <>
      <span>
        {invoice.pdfRecord ? `PDF generated ${pdfDate}` : "No PDF generated"}
      </span>
      {showActions && (
        <>
          <Button
            type="button"
            variant="secondary"
            className="rounded-xl px-3 py-2"
            disabled={Boolean(pendingAction)}
            onClick={downloadPdf}
          >
            <Icon name="file" size={16} className="mr-2" />
            {downloadLabel}
          </Button>
          <Button
            type="button"
            variant="secondary"
            className="rounded-xl px-3 py-2"
            disabled={!customerEmail || Boolean(pendingAction)}
            onClick={sendPdf}
          >
            <Icon name="send" size={16} className="mr-2" />
            {isSending ? "Sending..." : "Send PDF"}
          </Button>
        </>
      )}
    </>
  );
}
