import { useState } from "react";
import Button from "./ui/Button";
import Badge from "./ui/Badge";
import Icon from "./ui/Icon";
import { industryConfig } from "../config/industry";
import { formatCurrency } from "../utils/currency";

function CreateEstimateModal({
  estimate,
  onClose,
  onCreate,
  onDelete,
  onDownloadPdf,
  onSendPdf,
  customers,
}) {
  const isEditing = Boolean(estimate);
  const validForOptions = [
    "10 days",
    "15 days",
    "20 days",
    "25 days",
    "30 days",
    "40 days",
    "50 days",
    "60 days",
    "70 days",
    "80 days",
    "90 days",
  ];
  const [validForOpen, setValidForOpen] = useState(false);

  const [form, setForm] = useState({
    customerId: estimate?.customerId || "",
    customerName: estimate?.customerName || "",
    customerEmail: estimate?.customerEmail || "",
    name: estimate?.name || industryConfig.estimateDefaultName,
    status: estimate?.status || "Draft",
    value: estimate?.value || "$0",
    problemDescription: estimate?.problemDescription || estimate?.note || "",
    recommendedWork: estimate?.recommendedWork || "",
    equipment: estimate?.equipment || "",
    validUntil: estimate?.validUntil || "30 days",
    notes: estimate?.notes || "",
  });

  const update = (key, value) =>
    setForm((current) => ({ ...current, [key]: value }));

  const selectedCustomer = customers.find((item) => item.id === form.customerId);
  const customerEmail = selectedCustomer?.email || form.customerEmail || "";
  const pdfDate = estimate?.pdfRecord?.generatedAt
    ? new Date(estimate.pdfRecord.generatedAt).toLocaleDateString()
    : "";

  const selectCustomer = (customerId) => {
    const customer = customers.find((item) => item.id === customerId);

    setForm((current) => ({
      ...current,
      customerId,
      customerName: customer?.name || "",
      customerEmail: customer?.email || "",
    }));
  };
  const fieldClass =
    "w-full rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-base outline-none focus:border-blue-400 focus:bg-white focus:ring-4 focus:ring-blue-50 sm:text-sm";
  const triggerClass =
    "flex w-full items-center justify-between rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-left text-base outline-none focus:border-blue-400 focus:bg-white focus:ring-4 focus:ring-blue-50 sm:text-sm";
  const sectionTitleClass = "text-xs font-bold uppercase tracking-wide text-slate-500";

  return (
    <div
      className="fixed inset-0 z-[60] grid place-items-center bg-slate-950/50 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="max-h-[90vh] w-full max-w-3xl overflow-hidden rounded-[1.7rem] bg-white p-2 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="modal-scroll-frame max-h-[calc(90vh-1rem)] overflow-y-auto rounded-[1.25rem] bg-white">
          <div className="flex items-start justify-between border-b border-slate-100 p-6">
            <div>
              <Badge tone={isEditing ? "amber" : "slate"}>
                {isEditing ? "Edit Estimate" : "New Estimate"}
              </Badge>
              <h2 className="mt-3 text-2xl font-bold text-slate-950">
                {isEditing ? "Edit service estimate" : "Create a service estimate"}
              </h2>
              <p className="mt-1 text-sm text-slate-500">
                Add scope, {industryConfig.customerLabel.toLowerCase()} issue, recommended work, and internal notes.
              </p>
            </div>

            <button
              onClick={onClose}
              className="rounded-2xl border border-slate-200 p-2.5 hover:bg-slate-50"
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
            </div>
          </section>

          <section>
            <h3 className={sectionTitleClass}>Estimate</h3>
            <div className="mt-3 grid gap-4 sm:grid-cols-2">
              <label>
                <div className="mb-1.5 text-xs font-bold uppercase tracking-wide text-slate-500">
                  Estimate Name
                </div>
                <input
                  value={form.name}
                  onChange={(e) => update("name", e.target.value)}
                  className={fieldClass}
                />
              </label>

              <label>
                <div className="mb-1.5 text-xs font-bold uppercase tracking-wide text-slate-500">
                  Estimated Value
                </div>
                <input
                  value={form.value}
                  onChange={(e) => update("value", e.target.value)}
                  onBlur={() => update("value", formatCurrency(form.value))}
                  className={fieldClass}
                />
              </label>

            </div>
          </section>

          <section>
            <h3 className={sectionTitleClass}>Work</h3>
            <div className="mt-3 grid gap-4 sm:grid-cols-2">
              <label className="sm:col-span-2">
                <div className="mb-1.5 text-xs font-bold uppercase tracking-wide text-slate-500">
                  Plumbing System
                </div>
                <input
                  value={form.equipment}
                  onChange={(e) => update("equipment", e.target.value)}
                  placeholder="Example: equipment, materials, or service details"
                  className={fieldClass}
                />
              </label>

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

              <label className="sm:col-span-2">
                <div className="mb-1.5 text-xs font-bold uppercase tracking-wide text-slate-500">
                  Recommended Work
                </div>
                <textarea
                  value={form.recommendedWork}
                  onChange={(e) => update("recommendedWork", e.target.value)}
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
                  Status
                </div>
                <select
                  value={form.status}
                  onChange={(e) => update("status", e.target.value)}
                  className={fieldClass}
                >
                  <option>Draft</option>
                  <option>Sent</option>
                  <option>Approved</option>
                  <option>Declined</option>
                </select>
              </label>

              <label>
                <div className="mb-1.5 text-xs font-bold uppercase tracking-wide text-slate-500">
                  Valid For
                </div>
                <div className="relative">
                  <button
                    type="button"
                    onClick={() => setValidForOpen((open) => !open)}
                    className={triggerClass}
                  >
                    {form.validUntil}
                    <Icon name="chevron" size={16} className="text-slate-400" />
                  </button>
                  {validForOpen && (
                    <div className="modal-scroll-frame absolute left-0 right-0 z-20 mt-2 max-h-44 overflow-y-auto rounded-2xl border border-slate-200 bg-white p-1 shadow-xl">
                      {validForOptions.map((option) => (
                        <button
                          key={option}
                          type="button"
                          onClick={() => {
                            update("validUntil", option);
                            setValidForOpen(false);
                          }}
                          className="w-full rounded-xl px-3 py-2 text-left text-sm text-slate-700 hover:bg-blue-50 hover:text-blue-700"
                        >
                          {option}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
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

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 p-6">
            <div>
              {isEditing && (
                <div>
                  {estimate.pdfRecord && (
                    <div className="mb-3 rounded-2xl bg-blue-50 px-4 py-3 text-xs text-blue-900">
                      <div className="font-bold">{estimate.pdfRecord.fileName}</div>
                      <div className="mt-1 text-blue-700">
                        Last generated {pdfDate}
                      </div>
                    </div>
                  )}
                  <div className="flex flex-wrap gap-3">
                    <Button
                      type="button"
                      variant="secondary"
                      onClick={() => onDownloadPdf?.(estimate)}
                    >
                      <Icon name="file" size={16} className="mr-2" />
                      {estimate.pdfRecord ? "Regenerate PDF" : "Download PDF"}
                    </Button>
                    <Button
                      type="button"
                      variant="blue"
                      disabled={!customerEmail}
                      onClick={() => onSendPdf?.(estimate, customerEmail)}
                    >
                      <Icon name="send" size={16} className="mr-2" />
                      Send PDF
                    </Button>
                    <Button variant="secondary" onClick={onDelete}>
                      Delete Estimate
                    </Button>
                  </div>
                </div>
              )}
            </div>

            <div className="flex flex-wrap justify-end gap-3">
              <Button variant="secondary" onClick={onClose}>
                Cancel
              </Button>
              <Button variant="blue" onClick={() => onCreate(form)}>
                <Icon name="plus" size={16} className="mr-2" />
                {isEditing ? "Save Changes" : "Save Estimate"}
              </Button>
              {!isEditing && (
                <Button
                  variant="blue"
                  disabled={!customerEmail}
                  onClick={() =>
                    onCreate(
                      { ...form, status: "Sent", customerEmail },
                      { send: true },
                    )
                  }
                >
                  <Icon name="send" size={16} className="mr-2" />
                  Create & Send
                </Button>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export default CreateEstimateModal;
