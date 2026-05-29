import { useRef, useState } from "react";
import Button from "./ui/Button";
import Badge from "./ui/Badge";
import Icon from "./ui/Icon";
import { classNames } from "./ui/classNames";
import { industryConfig } from "../config/industry";
import { formatCurrency } from "../utils/currency";
import { addMonthsDateValue, localDateValue } from "../utils/dates";
import { scheduleEndValue, scheduleStartValue } from "../utils/jobs";
import { normalizeText } from "../utils/text";
import { SettingsField, SettingsInput, SettingsSelect } from "./ui/SettingsFields";

const jobStatusOptions = [
  "New Request",
  "Scheduled",
  "Dispatched",
  "In Progress",
  "Needs Review",
  "Ready to Invoice",
  "Invoiced",
  "Paid",
];
const jobPriorityOptions = ["Normal", "Urgent", "Commercial", "Maintenance"];
const closeoutChecklistItems = [
  "Before/After photos taken",
  "Notes entered (problem, fix, observations)",
  "Parts/materials used logged",
  "Time on job recorded",
  "Customer signature captured",
];
const closeoutDetailFields = {
  "Notes entered (problem, fix, observations)": {
    key: "closeoutNotes",
    label: "Notes",
    placeholder: "Problem, fix, and observations",
  },
  "Parts/materials used logged": {
    key: "closeoutParts",
    label: "Parts/Materials",
    placeholder: "Parts, materials, quantities, or none",
  },
  "Time on job recorded": {
    key: "closeoutTime",
    label: "Time on Job",
    placeholder: "Example: 1.5 hours",
  },
};

const closeoutChecklistStateFromMissing = (missing = []) =>
  closeoutChecklistItems.reduce(
    (items, item) => ({ ...items, [item]: !missing.includes(item) }),
    {},
  );
export default function JobDetailModal({
  job,
  customers,
  technicians,
  onClose,
  onSave,
  onDelete,
  onCreateInvoice,
  onLoadAttachments,
  onCreateAttachment,
  onDeleteAttachment,
  onOpenAttachment,
  canManageJob = true,
}) {
  const photoInputRef = useRef(null);
  const [form, setForm] = useState({
    customerId: job?.customerId || "",
    customer: job?.customer || job?.customerName || "",
    type: job?.type || "",
    status: job?.status || "Scheduled",
    priority: job?.priority || "Normal",
    tech: job?.tech || "",
    assignedUserId: job?.assignedUserId || "",
    window: job?.window || "",
    scheduledStart: scheduleStartValue(job),
    scheduledEnd: scheduleEndValue(job),
    address: job?.address || "",
    revenue: job?.revenue || "$0",
    closeoutItems: closeoutChecklistStateFromMissing(job?.missing || []),
    closeoutNotes: job?.closeoutNotes || "",
    closeoutParts: job?.closeoutParts || "",
    closeoutTime: job?.closeoutTime || "",
  });
  const [expandedCloseoutDetails, setExpandedCloseoutDetails] = useState(() =>
    Object.entries(closeoutDetailFields).reduce(
      (items, [item, field]) => ({
        ...items,
        [item]: Boolean(job?.missing?.includes(item) || job?.[field.key]),
      }),
      {},
    ),
  );
  const [closeoutItemsOpen, setCloseoutItemsOpen] = useState(() =>
    Boolean(
      job?.missing?.length ||
        Object.values(closeoutDetailFields).some((field) => job?.[field.key]),
    ),
  );
  const [photosOpen, setPhotosOpen] = useState(false);
  const [photosLoading, setPhotosLoading] = useState(false);
  const [photoUploading, setPhotoUploading] = useState(false);

  if (!job) return null;

  const update = (key, value) =>
    setForm((current) => ({ ...current, [key]: value }));
  const selectTechnician = (value) => {
    const technician = technicians.find(
      (item) => (item.userId || item.name) === value,
    );

    setForm((current) => ({
      ...current,
      tech: technician?.name || "",
      assignedUserId: technician?.userId || "",
    }));
  };
  const updateCloseoutItem = (item, checked) =>
    setForm((current) => ({
      ...current,
      closeoutItems: {
        ...current.closeoutItems,
        [item]: checked,
      },
    }));
  const toggleCloseoutDetails = (item) =>
    setExpandedCloseoutDetails((current) => ({
      ...current,
      [item]: !current[item],
    }));
  const isPaidJob = form.status === "Paid";
  const canCreateInvoice = canManageJob && job.status === "Ready to Invoice";
  const canUsePhotos = Boolean(job.dbId && onCreateAttachment);
  const attachments = job.attachments || [];
  const photoCount = attachments.length;

  async function loadPhotosIfNeeded(open) {
    setPhotosOpen(open);
    if (!open || !onLoadAttachments || photosLoading) return;

    setPhotosLoading(true);
    try {
      await onLoadAttachments(job);
    } finally {
      setPhotosLoading(false);
    }
  }

  async function uploadPhoto(file) {
    if (!file || !onCreateAttachment) return;

    setPhotoUploading(true);
    try {
      await onCreateAttachment(job, file);
      if (onLoadAttachments) {
        await onLoadAttachments(job);
      }
    } finally {
      setPhotoUploading(false);
      if (photoInputRef.current) {
        photoInputRef.current.value = "";
      }
    }
  }

  const findCustomer = (value, allowPartial = false) => {
    const search = normalizeText(value);
    if (!search) return null;

    return (
      customers.find((item) => normalizeText(item.name) === search) ||
      (allowPartial
        ? customers.find((item) => normalizeText(item.name).includes(search))
        : null)
    );
  };

  const selectCustomer = (customerId) => {
    const customer = customers.find((item) => item.id === customerId);
    const customerAddress = [
      customer?.address,
      customer?.city,
      customer?.state,
      customer?.zip,
    ]
      .filter(Boolean)
      .join(", ");

    setForm((current) => ({
      ...current,
      customerId,
      customer: customer?.name || current.customer,
      address: customerAddress || current.address,
    }));
  };

  const updateCustomerText = (value) => {
    const customer = findCustomer(value, false);
    if (customer) {
      selectCustomer(customer.id);
      return;
    }

    setForm((current) => ({
      ...current,
      customerId: "",
      customer: value,
    }));
  };

  return (
    <div
      className="fixed inset-0 z-[60] grid place-items-center bg-slate-950/50 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="max-h-[90vh] w-full max-w-3xl overflow-hidden rounded-[1.7rem] bg-white p-2 shadow-2xl"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="modal-scroll-frame max-h-[calc(90vh-1rem)] overflow-y-auto rounded-[1.25rem] bg-white">
          <div className="flex items-start justify-between gap-4 border-b border-slate-100 p-6">
            <div>
              <Badge tone="slate">{job.id}</Badge>
              <h2 className="mt-3 text-2xl font-bold text-slate-950">
                {canManageJob
                  ? `Edit ${industryConfig.jobLabel.toLowerCase()}`
                  : `${industryConfig.jobLabel} details`}
              </h2>
              <p className="mt-1 text-sm text-slate-500">
                {canManageJob
                  ? "Update assignment, schedule, status, and closeout details."
                  : "Review schedule, address, assignment, and closeout needs."}
              </p>
            </div>
            <button
              onClick={onClose}
              className="rounded-2xl border border-slate-200 p-2.5 hover:bg-slate-50"
            >
              <Icon name="x" size={18} />
            </button>
          </div>

          <div className="grid gap-4 p-6 sm:grid-cols-2">
            <SettingsField label={industryConfig.customerLabel}>
              <input
                list="job-detail-customers"
                value={form.customer}
                onChange={(event) => updateCustomerText(event.target.value)}
                onBlur={() => {
                  const customer = findCustomer(form.customer, false);
                  if (customer) selectCustomer(customer.id);
                }}
                placeholder={`Search or select a ${industryConfig.customerLabel.toLowerCase()}`}
                disabled={!canManageJob}
                className="w-full rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-base outline-none focus:border-blue-400 focus:bg-white focus:ring-4 focus:ring-blue-50 sm:text-sm"
              />
              <datalist id="job-detail-customers">
                {customers.map((customer) => (
                  <option key={customer.id} value={customer.name} />
                ))}
              </datalist>
            </SettingsField>
            <SettingsField label="Status">
              <SettingsSelect
                value={form.status}
                onChange={(value) => update("status", value)}
                options={jobStatusOptions}
                disabled={!canManageJob}
              />
            </SettingsField>
            <SettingsField label={`Issue / ${industryConfig.jobLabel} Type`}>
              <SettingsInput
                value={form.type}
                onChange={(value) => update("type", value)}
                disabled={!canManageJob}
              />
            </SettingsField>
            <SettingsField label="Priority">
              <SettingsSelect
                value={form.priority}
                onChange={(value) => update("priority", value)}
                options={jobPriorityOptions}
                disabled={!canManageJob}
              />
            </SettingsField>
            <SettingsField label={`Assigned ${industryConfig.technicianLabel}`}>
              <select
                value={form.assignedUserId || form.tech}
                onChange={(event) => selectTechnician(event.target.value)}
                disabled={!canManageJob}
                className="w-full rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-base outline-none focus:border-blue-400 focus:bg-white focus:ring-4 focus:ring-blue-50 sm:text-sm"
              >
                <option value="">Select a {industryConfig.technicianLabel.toLowerCase()}</option>
                {technicians.map((technician) => (
                  <option key={technician.id} value={technician.userId || technician.name}>
                    {technician.name} • {technician.availability}
                  </option>
                ))}
              </select>
            </SettingsField>
            <SettingsField label="Time Window">
              <SettingsInput
                value={form.window}
                onChange={(value) => update("window", value)}
                disabled={!canManageJob}
              />
            </SettingsField>
            <SettingsField label="Start Date">
              <SettingsInput
                type="date"
                value={form.scheduledStart}
                min={localDateValue()}
                max={addMonthsDateValue(6)}
                onChange={(value) => {
                  update("scheduledStart", value);
                  if (!form.scheduledEnd || form.scheduledEnd < value) {
                    update("scheduledEnd", value);
                  }
                }}
                disabled={!canManageJob}
              />
            </SettingsField>
            <SettingsField label="End Date">
              <SettingsInput
                type="date"
                value={form.scheduledEnd}
                min={form.scheduledStart || localDateValue()}
                max={addMonthsDateValue(6)}
                onChange={(value) => update("scheduledEnd", value)}
                disabled={!canManageJob}
              />
            </SettingsField>
            <SettingsField label={isPaidJob ? "Final Payment Amount" : "Estimated Revenue"}>
              <SettingsInput
                value={form.revenue}
                onChange={(value) => update("revenue", value)}
                onBlur={() => update("revenue", formatCurrency(form.revenue))}
                disabled={!canManageJob}
              />
            </SettingsField>
            <SettingsField label="Service Address" span="sm:col-span-2">
              <SettingsInput
                value={form.address}
                onChange={(value) => update("address", value)}
                disabled={!canManageJob}
              />
            </SettingsField>
            <div className="sm:col-span-2">
              <details
                open={photosOpen}
                onToggle={(event) => loadPhotosIfNeeded(event.currentTarget.open)}
                className="rounded-2xl border border-slate-200 bg-slate-50/70 px-4 py-3"
              >
                <summary className="flex cursor-pointer list-none items-center justify-between gap-3 text-sm font-bold text-slate-700">
                  <span>{industryConfig.jobLabel} Photos</span>
                  <span className="text-xs font-semibold text-slate-500">
                    {photosLoading
                      ? "Loading"
                      : photoCount
                        ? `${photoCount} uploaded`
                        : "No photos"}
                  </span>
                </summary>
                <div className="mt-3 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-white px-3 py-2 shadow-sm">
                    <div className="text-xs font-semibold text-slate-500">
                      {canUsePhotos
                        ? `Upload pictures from the ${industryConfig.jobLabel.toLowerCase()} without changing ${industryConfig.jobLabel.toLowerCase()} details.`
                        : `Save this ${industryConfig.jobLabel.toLowerCase()} before uploading pictures.`}
                    </div>
                    <div className="flex items-center gap-2">
                      <input
                        ref={photoInputRef}
                        type="file"
                        accept="image/*"
                        className="hidden"
                        disabled={!canUsePhotos || photoUploading}
                        onChange={(event) => uploadPhoto(event.target.files?.[0])}
                      />
                      <Button
                        type="button"
                        variant="secondary"
                        disabled={!canUsePhotos || photoUploading}
                        onClick={() => photoInputRef.current?.click()}
                      >
                        <Icon name="plus" size={16} />
                        {photoUploading ? "Uploading" : "Upload Photo"}
                      </Button>
                    </div>
                  </div>
                  {attachments.length ? (
                    <div className="grid gap-2 sm:grid-cols-2">
                      {attachments.map((attachment) => (
                        <div
                          key={attachment.id || attachment.fileName}
                          className="flex min-w-0 items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-600"
                        >
                          <button
                            type="button"
                            className="min-w-0 text-left"
                            onClick={() => onOpenAttachment?.(job, attachment)}
                          >
                            <div className="truncate text-slate-700">
                              {attachment.fileName || `${industryConfig.jobLabel} photo`}
                            </div>
                            <div className="mt-0.5 truncate text-slate-400">
                              {[attachment.mimeType, attachment.fileSize ? `${attachment.fileSize} bytes` : ""]
                                .filter(Boolean)
                                .join(" • ") || "Photo attachment"}
                            </div>
                          </button>
                          {onDeleteAttachment && attachment.id && (
                            <button
                              type="button"
                              onClick={() => onDeleteAttachment(job, attachment.id)}
                              className="rounded-lg border border-slate-200 p-1.5 text-slate-400 transition hover:bg-rose-50 hover:text-rose-600"
                              title="Delete photo"
                            >
                              <Icon name="x" size={14} />
                            </button>
                          )}
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="rounded-xl bg-white px-3 py-2 text-xs font-semibold text-slate-400 shadow-sm">
                      No {industryConfig.jobLabel.toLowerCase()} photos uploaded.
                    </div>
                  )}
                </div>
              </details>
            </div>
            <div className="sm:col-span-2">
              <details
                open={closeoutItemsOpen}
                onToggle={(event) => setCloseoutItemsOpen(event.currentTarget.open)}
                className="rounded-2xl border border-slate-200 bg-slate-50/70 px-4 py-3"
              >
                <summary className="flex cursor-pointer list-none items-center justify-between gap-3 text-sm font-bold text-slate-700">
                  <span>Closeout Items</span>
                  <span className="text-xs font-semibold text-slate-500">
                    {Object.values(form.closeoutItems).filter(Boolean).length} of {closeoutChecklistItems.length} complete
                  </span>
                </summary>
                <div className="mt-3 space-y-2">
                  {closeoutChecklistItems.map((item) => {
                    const detailField = closeoutDetailFields[item];
                    const detailsExpanded = Boolean(expandedCloseoutDetails[item]);

                    return (
                      <div key={item} className="rounded-xl bg-white px-3 py-2 shadow-sm">
                        <div className="flex items-start justify-between gap-3">
                          <label className="flex min-w-0 items-start gap-3 text-sm font-semibold text-slate-700">
                            <input
                              type="checkbox"
                              checked={Boolean(form.closeoutItems[item])}
                              onChange={(event) =>
                                updateCloseoutItem(item, event.target.checked)
                              }
                              disabled={!canManageJob}
                              className="mt-0.5 h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500 disabled:cursor-not-allowed"
                            />
                            <span>{item}</span>
                          </label>
                          {detailField && (
                            <button
                              type="button"
                              onClick={() => toggleCloseoutDetails(item)}
                              className="inline-flex shrink-0 items-center gap-1 rounded-lg px-2 py-1 text-xs font-bold text-slate-500 transition hover:bg-slate-50 hover:text-slate-950 focus:outline-none focus:ring-2 focus:ring-blue-100"
                              aria-expanded={detailsExpanded}
                            >
                              <Icon
                                name="chevron"
                                size={13}
                                className={classNames(
                                  "transition-transform",
                                  detailsExpanded && "rotate-90",
                                )}
                              />
                              Details
                            </button>
                          )}
                        </div>
                        {detailField && detailsExpanded && (
                          <div className="mt-3 pl-7">
                            <div className="mb-1 text-xs font-bold uppercase tracking-wide text-slate-400">
                              {detailField.label}
                            </div>
                            <textarea
                              value={form[detailField.key]}
                              onChange={(event) =>
                                update(detailField.key, event.target.value)
                              }
                              disabled={!canManageJob}
                              rows={2}
                              placeholder={detailField.placeholder}
                              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-base outline-none focus:border-blue-400 focus:bg-white focus:ring-4 focus:ring-blue-50 disabled:cursor-not-allowed disabled:text-slate-500 sm:text-sm"
                            />
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </details>
            </div>
          </div>

          <div className="flex flex-wrap justify-end gap-3 border-t border-slate-100 p-6">
            {canManageJob && onDelete && (
              <Button variant="secondary" onClick={() => onDelete(job)}>
                Delete {industryConfig.jobLabel}
              </Button>
            )}
            {canCreateInvoice && (
              <Button variant="secondary" onClick={() => onCreateInvoice?.(job)}>
                <Icon name="dollar" size={16} className="mr-2" />
                Create Invoice
              </Button>
            )}
            <Button variant="secondary" onClick={onClose}>
              Cancel
            </Button>
            {canManageJob && (
              <Button variant="blue" onClick={() => onSave(job, form)}>
                Save Changes
              </Button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
