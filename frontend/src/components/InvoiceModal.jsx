import { useState } from "react";
import InvoicePdfControls from "./InvoicePdfControls";
import QuickBooksPanel from "./QuickBooksPanel";
import Button from "./ui/Button";
import Badge from "./ui/Badge";
import Icon from "./ui/Icon";
import { currencyNumber, formatCurrency } from "../utils/currency";
import { industryConfig } from "../config/industry";
import { invoiceStatusOptions } from "../utils/invoices";
import { normalizeText } from "../utils/text";

const blankLineItem = () => ({
  description: "",
  quantity: "1",
  unitCost: "",
});
const invoiceLineItemTotal = (item) =>
  Math.max(0, Number(item.quantity) || 0) * currencyNumber(item.unitCost);
const invoiceLineItemsTotal = (items = []) =>
  items.reduce((sum, item) => sum + invoiceLineItemTotal(item), 0);
const normalizedInvoiceLineItems = (items = []) =>
  items
    .map((item) => ({
      description: String(item.description || "").trim(),
      quantity: String(item.quantity || "1"),
      unitCost: item.unitCost || "",
    }))
    .filter((item) => item.description || currencyNumber(item.unitCost) > 0);
const invoiceLineItemsForSave = (items = []) =>
  items
    .map((item) => ({
      description: String(item.description || "").trim(),
      quantity: Number(item.quantity) || 1,
      unitCost: formatCurrency(item.unitCost) || "$0.00",
    }))
    .filter((item) => item.description);

export default function InvoiceModal({
  invoice,
  draft,
  onClose,
  onCreate,
  onDelete,
  onDownloadPdf,
  onSendPdf,
  onSyncQuickBooks,
  onRefreshQuickBooks,
  quickBooksEntitled = false,
  quickBooksConnected = false,
  customers = [],
  jobs = [],
}) {
  const isEditing = Boolean(invoice);
  const source = invoice || draft || {};

  const [pendingAction, setPendingAction] = useState("");
  const [form, setForm] = useState({
    sourceJobId: source.sourceJobId || "",
    customerId: source.customerId || "",
    name: source.name || source.customerName || "New Invoice",
    customerEmail: source.customerEmail || "",
    terms: source.terms || source.meta?.split("•")?.[1]?.trim() || "Net 15",
    status: source.status || "Ready",
    value: Number.isInteger(source.amountCents)
      ? formatCurrency(source.amountCents / 100)
      : source.value || "$0",
    problemDescription: source.problemDescription || source.note || "",
    workDone: source.workDone || "",
    notes: source.notes || "",
    lineItems: normalizedInvoiceLineItems(source.lineItems || []),
  });

  const update = (key, value) =>
    setForm((current) => ({ ...current, [key]: value }));

  const selectedCustomer = customers.find((item) => item.id === form.customerId);
  const customerEmail = selectedCustomer?.email || form.customerEmail || "";
  const sourceJobOptions = jobs.filter((job) => job.status !== "Paid");
  const isBusy = Boolean(pendingAction);
  const isSaving = pendingAction === "save";
  const isCreateAndEmailing = pendingAction === "create-email";
  const isCreateAndSyncingQuickBooks = pendingAction === "create-quickbooks";
  const isDeleting = pendingAction === "delete";
  const lineItemsTotal = invoiceLineItemsTotal(form.lineItems);
  const hasLineItems = form.lineItems.length > 0;
  const fieldClass =
    "w-full rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-base outline-none focus:border-blue-400 focus:bg-white focus:ring-4 focus:ring-blue-50 sm:text-sm";
  const sectionTitleClass = "text-xs font-bold uppercase tracking-wide text-slate-500";

  const selectCustomer = (customerId) => {
    const customer = customers.find((item) => item.id === customerId);

    setForm((current) => ({
      ...current,
      customerId,
      name: customer?.name || "",
      customerEmail: customer?.email || "",
    }));
  };
  const selectSourceJob = (sourceJobId) => {
    const job = jobs.find((item) =>
      [item.dbId, item.publicId, item.id].map(normalizeText).includes(normalizeText(sourceJobId)),
    );
    const customer = customers.find((item) => item.id === job?.customerId);

    setForm((current) => ({
      ...current,
      sourceJobId,
      customerId: customer?.id || job?.customerId || current.customerId,
      name: customer?.name || job?.customerName || job?.customer || current.name,
      customerEmail: customer?.email || current.customerEmail,
      value: job ? formatCurrency(job.revenue) : current.value,
      problemDescription: job?.type || current.problemDescription,
      workDone:
        job && !job.missing?.length
          ? `Completed service for ${job.type || job.customer || "job"}.`
          : current.workDone,
      notes: job ? `Created from job ${job.publicId || job.id}.` : current.notes,
    }));
  };
  const setLineItems = (lineItems) =>
    setForm((current) => ({
      ...current,
      lineItems,
      value: lineItems.length
        ? formatCurrency(invoiceLineItemsTotal(lineItems))
        : current.value,
    }));
  const addLineItem = () => setLineItems([...form.lineItems, blankLineItem()]);
  const updateLineItem = (index, key, value) => {
    const nextLineItems = form.lineItems.map((item, itemIndex) =>
      itemIndex === index ? { ...item, [key]: value } : item,
    );
    setLineItems(nextLineItems);
  };
  const removeLineItem = (index) =>
    setLineItems(form.lineItems.filter((_, itemIndex) => itemIndex !== index));
  const saveInvoice = async () => {
    if (isBusy) return;

    try {
      setPendingAction("save");
      await onCreate?.({
        ...form,
        lineItems: invoiceLineItemsForSave(form.lineItems),
        value: hasLineItems ? formatCurrency(lineItemsTotal) : form.value,
      });
    } finally {
      setPendingAction("");
    }
  };
  const createAndEmailInvoice = async () => {
    if (isBusy || !customerEmail) return;

    try {
      setPendingAction("create-email");
      await onCreate?.(
        {
          ...form,
          status: "Sent",
          customerEmail,
          lineItems: invoiceLineItemsForSave(form.lineItems),
          value: hasLineItems ? formatCurrency(lineItemsTotal) : form.value,
        },
        { send: true },
      );
    } finally {
      setPendingAction("");
    }
  };
  const createAndSyncQuickBooksInvoice = async () => {
    if (isBusy || !quickBooksEntitled || !quickBooksConnected) return;

    try {
      setPendingAction("create-quickbooks");
      await onCreate?.({
        ...form,
        lineItems: invoiceLineItemsForSave(form.lineItems),
        value: hasLineItems ? formatCurrency(lineItemsTotal) : form.value,
      }, { syncQuickBooks: true });
    } finally {
      setPendingAction("");
    }
  };
  const deleteInvoice = async () => {
    if (isBusy) return;

    try {
      setPendingAction("delete");
      await onDelete?.();
    } finally {
      setPendingAction("");
    }
  };

  return (
    <div
      className="fixed inset-0 z-[60] grid place-items-center bg-slate-950/50 p-4 backdrop-blur-sm"
      onClick={() => {
        if (!isBusy) onClose?.();
      }}
    >
      <div
        className="max-h-[90vh] w-full max-w-3xl overflow-hidden rounded-[1.7rem] bg-white p-2 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="modal-scroll-frame max-h-[calc(90vh-1rem)] overflow-y-auto rounded-[1.25rem] bg-white">
          <div className="flex items-start justify-between border-b border-slate-100 p-6">
            <div>
              <Badge tone={isEditing ? "amber" : "slate"}>
                {isEditing ? "Edit Invoice" : "Create Invoice"}
              </Badge>
              <h2 className="mt-3 text-2xl font-bold text-slate-950">
                {isEditing ? "Edit invoice" : "Create an invoice"}
              </h2>
              <p className="mt-1 text-sm text-slate-500">
                Update {industryConfig.customerLabel.toLowerCase()}, amount, status, terms, work performed, and notes.
              </p>
            </div>

            <button
              disabled={isBusy}
              onClick={onClose}
              className="rounded-2xl border border-slate-200 p-2.5 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-60"
            >
              <Icon name="x" size={18} />
            </button>
          </div>

          <div className="space-y-5 p-6">
          <section>
            <h3 className={sectionTitleClass}>{industryConfig.customerLabel}</h3>
            <div className="mt-3 grid gap-4 sm:grid-cols-2">
              <label>
                <div className="mb-1.5 text-xs font-bold uppercase tracking-wide text-slate-500">
                  {industryConfig.customerLabel}
                </div>
                <select
                  value={form.customerId}
                  onChange={(e) => selectCustomer(e.target.value)}
                  className={fieldClass}
                >
                  <option value="">Select a {industryConfig.customerLabel.toLowerCase()}</option>
                  {customers.map((customer) => (
                    <option key={customer.id} value={customer.id}>
                      {customer.name}
                    </option>
                  ))}
                </select>
              </label>

              <div>
                <div className="mb-1.5 text-xs font-bold uppercase tracking-wide text-slate-500">
                  {industryConfig.customerLabel} Email
                </div>
                <div className="rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-600">
                  {customerEmail || "No email on file"}
                </div>
              </div>

              <label className="sm:col-span-2">
                <div className="mb-1.5 text-xs font-bold uppercase tracking-wide text-slate-500">
                  Problem Description
                </div>
                <textarea
                  value={form.problemDescription}
                  onChange={(e) => update("problemDescription", e.target.value)}
                  rows={3}
                  className={fieldClass}
                />
              </label>
            </div>
          </section>

          <section>
            <h3 className={sectionTitleClass}>Billing</h3>
            <div className="mt-3 grid gap-4 sm:grid-cols-2">
              <label>
                <div className="mb-1.5 text-xs font-bold uppercase tracking-wide text-slate-500">
                  Invoice Amount
                </div>
                <input
                  value={hasLineItems ? formatCurrency(lineItemsTotal) : form.value}
                  onChange={(e) => update("value", e.target.value)}
                  onBlur={() => update("value", formatCurrency(form.value))}
                  readOnly={hasLineItems}
                  className={fieldClass}
                />
              </label>

              <label>
                <div className="mb-1.5 text-xs font-bold uppercase tracking-wide text-slate-500">
                  Status
                </div>
                <select
                  value={form.status}
                  onChange={(e) => update("status", e.target.value)}
                  className={fieldClass}
                >
                  {invoiceStatusOptions.map((status) => (
                    <option key={status}>{status}</option>
                  ))}
                </select>
              </label>

              <label className="sm:col-span-2">
                <div className="mb-2 flex flex-wrap items-center justify-between gap-3">
                  <div className="text-xs font-bold uppercase tracking-wide text-slate-500">
                    Itemized Parts And Labor
                  </div>
                  <Button type="button" variant="secondary" onClick={addLineItem}>
                    <Icon name="plus" size={16} />
                    Add Item
                  </Button>
                </div>
                {hasLineItems ? (
                  <div className="space-y-3 rounded-2xl border border-slate-200 bg-slate-50/60 p-3">
                    {form.lineItems.map((item, index) => (
                      <div
                        key={index}
                        className="grid gap-2 rounded-xl border border-slate-200 bg-white p-3 md:grid-cols-[minmax(0,1.4fr)_5rem_8rem_6rem_auto] md:items-end"
                      >
                        <label>
                          <div className="mb-1 text-[0.7rem] font-bold uppercase tracking-wide text-slate-400">
                            Item
                          </div>
                          <input
                            value={item.description}
                            onChange={(event) => updateLineItem(index, "description", event.target.value)}
                            placeholder="Part, material, or labor"
                            className={fieldClass}
                          />
                        </label>
                        <label>
                          <div className="mb-1 text-[0.7rem] font-bold uppercase tracking-wide text-slate-400">
                            Qty
                          </div>
                          <input
                            type="number"
                            min="0"
                            step="0.01"
                            value={item.quantity}
                            onChange={(event) => updateLineItem(index, "quantity", event.target.value)}
                            className={fieldClass}
                          />
                        </label>
                        <label>
                          <div className="mb-1 text-[0.7rem] font-bold uppercase tracking-wide text-slate-400">
                            Unit Cost
                          </div>
                          <input
                            value={item.unitCost}
                            onChange={(event) => updateLineItem(index, "unitCost", event.target.value)}
                            onBlur={(event) => updateLineItem(index, "unitCost", formatCurrency(event.target.value))}
                            placeholder="$0.00"
                            className={fieldClass}
                          />
                        </label>
                        <div>
                          <div className="mb-1 text-[0.7rem] font-bold uppercase tracking-wide text-slate-400">
                            Total
                          </div>
                          <div className="rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm font-bold text-slate-950">
                            {formatCurrency(invoiceLineItemTotal(item))}
                          </div>
                        </div>
                        <Button
                          type="button"
                          variant="secondary"
                          onClick={() => removeLineItem(index)}
                          className="md:self-end"
                        >
                          <Icon name="x" size={16} />
                        </Button>
                      </div>
                    ))}
                    <div className="flex justify-end text-sm font-bold text-slate-950">
                      Items total: {formatCurrency(lineItemsTotal)}
                    </div>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={addLineItem}
                    className="w-full rounded-2xl border border-dashed border-slate-200 bg-slate-50/60 px-4 py-5 text-left text-sm font-semibold text-slate-500 transition hover:border-slate-300 hover:bg-slate-50"
                  >
                    Add parts, materials, or labor as separate invoice rows.
                  </button>
                )}
              </label>

              <label className="sm:col-span-2">
                <div className="mb-1.5 text-xs font-bold uppercase tracking-wide text-slate-500">
                  Work Done
                </div>
                <textarea
                  value={form.workDone}
                  onChange={(e) => update("workDone", e.target.value)}
                  rows={3}
                  className={fieldClass}
                />
              </label>
            </div>
          </section>

          <details className="rounded-xl border border-slate-200 bg-slate-50/60 px-4 py-3">
            <summary className="cursor-pointer text-sm font-bold text-slate-700">
              More details
            </summary>
            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              <label>
                <div className="mb-1.5 text-xs font-bold uppercase tracking-wide text-slate-500">
                  Source {industryConfig.jobLabel}
                </div>
                <select
                  value={form.sourceJobId}
                  onChange={(e) => selectSourceJob(e.target.value)}
                  className={fieldClass}
                >
                  <option value="">No linked {industryConfig.jobLabel.toLowerCase()}</option>
                  {sourceJobOptions.map((job) => (
                    <option key={job.dbId || job.id} value={job.dbId || job.id}>
                      {job.id} • {job.customerName || job.customer} • {job.status}
                    </option>
                  ))}
                </select>
              </label>

              <label>
                <div className="mb-1.5 text-xs font-bold uppercase tracking-wide text-slate-500">
                  Terms
                </div>
                <input
                  value={form.terms}
                  onChange={(e) => update("terms", e.target.value)}
                  className={fieldClass}
                />
              </label>

              <label className="sm:col-span-2">
                <div className="mb-1.5 text-xs font-bold uppercase tracking-wide text-slate-500">
                  Notes
                </div>
                <textarea
                  value={form.notes}
                  onChange={(e) => update("notes", e.target.value)}
                  rows={3}
                  className={fieldClass}
                />
              </label>
            </div>
          </details>
          </div>

          <div className="border-t border-slate-100 p-6">
            {isEditing && (
              <div className="mb-5 rounded-2xl border border-slate-200 bg-slate-50 p-4">
                <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
                  <div className="min-w-0">
                    <div className="text-xs font-bold uppercase tracking-wide text-slate-500">
                      Invoice actions
                    </div>
                    <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-semibold text-slate-500">
                      <InvoicePdfControls invoice={invoice} showActions={false} />
                      <QuickBooksPanel
                        invoice={invoice}
                        quickBooksEntitled={quickBooksEntitled}
                        quickBooksConnected={quickBooksConnected}
                        variant="status"
                      />
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-2 md:justify-end">
                    <InvoicePdfControls
                      customerEmail={customerEmail}
                      invoice={invoice}
                      onDownloadPdf={onDownloadPdf}
                      onSendPdf={onSendPdf}
                    />
                    <QuickBooksPanel
                      invoice={invoice}
                      quickBooksEntitled={quickBooksEntitled}
                      quickBooksConnected={quickBooksConnected}
                      onSyncQuickBooks={onSyncQuickBooks}
                      onRefreshQuickBooks={onRefreshQuickBooks}
                    />
                  </div>
                </div>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                {isEditing && (
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={deleteInvoice}
                    className="rounded-xl px-3 py-2 text-sm font-semibold text-red-600 transition hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    {isDeleting ? "Deleting..." : "Delete Invoice"}
                  </button>
                )}
              </div>
              <div className="flex flex-wrap justify-end gap-3">
                <Button variant="secondary" disabled={isBusy} onClick={onClose}>
                  Cancel
                </Button>
                <Button variant="blue" disabled={isBusy} onClick={saveInvoice}>
                  {isSaving
                    ? isEditing ? "Saving..." : "Creating..."
                    : isEditing ? "Save Changes" : "Create Invoice"}
                </Button>
                {!isEditing && (
                  <Button
                    variant="blue"
                    disabled={!quickBooksEntitled || !quickBooksConnected || isBusy}
                    onClick={createAndSyncQuickBooksInvoice}
                  >
                    {isCreateAndSyncingQuickBooks ? "Creating..." : "Create & Send to QB"}
                  </Button>
                )}
                {!isEditing && (
                  <Button
                    variant="blue"
                    disabled={!customerEmail || isBusy}
                    onClick={createAndEmailInvoice}
                  >
                    <Icon name="send" size={16} className="mr-2" />
                    {isCreateAndEmailing ? "Creating..." : "Create and Email"}
                  </Button>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
