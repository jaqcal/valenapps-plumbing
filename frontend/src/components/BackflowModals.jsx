import { useRef, useState } from "react";
import Button from "./ui/Button";
import Badge from "./ui/Badge";
import Icon from "./ui/Icon";
import { classNames } from "./ui/classNames";
import { SettingsField, SettingsInput, SettingsSelect } from "./ui/SettingsFields";
import {
  calendarDateFromValue,
  calendarDateValue,
  localDateValue,
  scheduledDateValue,
} from "../utils/dates";
import {
  refrigerantAttachmentTypes,
  refrigerantCylinderStatusLabels,
  refrigerantEventTypeHints,
  refrigerantEventTypeLabels,
} from "../utils/refrigerant";
const displayDateValue = (value) => {
  const date = calendarDateFromValue(value);
  if (!date || Number.isNaN(date.getTime())) return "-";
  return date.toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
};
const displayDateTimeValue = (value) => {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "-";
  return date.toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
};
const blankBackflowAssetForm = {
  customerId: "",
  name: "",
  siteName: "",
  location: "",
  equipmentType: "",
  manufacturer: "",
  modelNumber: "",
  serialNumber: "",
  refrigerantType: "",
  fullChargeLbs: "",
  category: "comfort_cooling",
  containsOds: false,
  active: true,
  notes: "",
};
const blankBackflowEventForm = {
  assetId: "",
  jobId: "",
  eventType: "ADDED",
  eventDate: localDateValue(),
  refrigerantType: "",
  poundsAdded: "",
  poundsRecovered: "",
  poundsTransferred: "",
  cylinderTag: "",
  transferRecipient: "",
  leakInspectionMethod: "",
  leakLocationsText: "",
  verificationTestType: "",
  verificationTestResult: "",
  disposalLocation: "",
  notes: "",
};
const blankBackflowCylinderForm = {
  tag: "",
  refrigerantType: "",
  capacityLbs: "",
  currentLbs: "0",
  status: "available",
  location: "",
  assignedTechnicianUserId: "",
  lastServiceDate: "",
  notes: "",
};
function refrigerantEventFormValue(event) {
  return {
    ...blankBackflowEventForm,
    ...event,
    jobId: event.jobId || "",
    eventDate: calendarDateValue(event.eventDate),
    poundsAdded: event.poundsAdded || "",
    poundsRecovered: event.poundsRecovered || "",
    poundsTransferred: event.poundsTransferred || "",
    leakLocationsText: Array.isArray(event.leakLocations)
      ? event.leakLocations.join(", ")
      : "",
  };
}

function refrigerantTechnicianName(user) {
  return (
    user?.technicianProfile?.name ||
    [user?.firstName, user?.lastName].filter(Boolean).join(" ") ||
    user?.email ||
    "Technician"
  );
}

function BackflowAssetModal({ asset, customers, onClose, onSave, onDelete }) {
  const isEditing = Boolean(asset);
  const [form, setForm] = useState(
    asset ? { ...blankBackflowAssetForm, ...asset } : blankBackflowAssetForm,
  );
  const update = (key, value) =>
    setForm((current) => ({ ...current, [key]: value }));

  async function submit(event) {
    event.preventDefault();
    await onSave({
      ...form,
      customerId: form.customerId || null,
      containsOds: Boolean(form.containsOds),
      active: Boolean(form.active),
    });
  }

  return (
    <div
      className="fixed inset-0 z-[60] grid place-items-center bg-slate-950/50 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <form
        className="max-h-[90vh] w-full max-w-3xl overflow-hidden rounded-[1.7rem] bg-white p-2 shadow-2xl"
        onClick={(event) => event.stopPropagation()}
        onSubmit={submit}
      >
        <div className="modal-scroll-frame max-h-[calc(90vh-1rem)] overflow-y-auto rounded-[1.25rem] bg-white">
        <div className="flex items-start justify-between border-b border-slate-100 p-6">
          <div>
            <Badge tone="slate">{isEditing ? "Edit Backflow Assembly" : "New Backflow Assembly"}</Badge>
            <h2 className="mt-3 text-2xl font-bold text-slate-950">
              {isEditing ? "Edit backflow assembly" : "Add backflow assembly"}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-2xl border border-slate-200 p-2.5 hover:bg-slate-50"
          >
            <Icon name="x" size={18} />
          </button>
        </div>

        <div className="grid gap-4 p-6 sm:grid-cols-2">
          <SettingsField label="Customer" span="sm:col-span-2">
            <SettingsSelect
              value={form.customerId}
              onChange={(value) => update("customerId", value)}
              options={[
                { value: "", label: "Unassigned" },
                ...customers.map((customer) => ({
                  value: customer.id,
                  label: customer.name,
                })),
              ]}
            />
          </SettingsField>
          <SettingsField label="Assembly Name" span="sm:col-span-2">
            <SettingsInput
              value={form.name}
              onChange={(value) => update("name", value)}
              required
            />
          </SettingsField>
          <SettingsField label="Site Name">
            <SettingsInput value={form.siteName} onChange={(value) => update("siteName", value)} />
          </SettingsField>
          <SettingsField label="Location">
            <SettingsInput value={form.location} onChange={(value) => update("location", value)} />
          </SettingsField>
          <SettingsField label="Plumbing System Type">
            <SettingsInput
              value={form.equipmentType}
              onChange={(value) => update("equipmentType", value)}
              required
            />
          </SettingsField>
          <SettingsField label="Backflow Type">
            <SettingsInput
              value={form.refrigerantType}
              onChange={(value) => update("refrigerantType", value)}
              required
            />
          </SettingsField>
          <SettingsField label="Test Interval Months">
            <SettingsInput
              type="number"
              min="0.001"
              step="0.001"
              value={form.fullChargeLbs}
              onChange={(value) => update("fullChargeLbs", value)}
              required
            />
          </SettingsField>
          <SettingsField label="Category">
            <SettingsSelect
              value={form.category}
              onChange={(value) => update("category", value)}
              options={[
                { value: "comfort_cooling", label: "Domestic Water" },
                { value: "commercial_refrigeration", label: "Fire Line" },
                { value: "industrial_process", label: "Irrigation" },
                { value: "other", label: "Other" },
              ]}
            />
          </SettingsField>
          <SettingsField label="Manufacturer">
            <SettingsInput value={form.manufacturer} onChange={(value) => update("manufacturer", value)} />
          </SettingsField>
          <SettingsField label="Model Number">
            <SettingsInput value={form.modelNumber} onChange={(value) => update("modelNumber", value)} />
          </SettingsField>
          <SettingsField label="Serial Number">
            <SettingsInput value={form.serialNumber} onChange={(value) => update("serialNumber", value)} />
          </SettingsField>
          <label className="flex items-center gap-3 rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm font-semibold text-slate-700">
            <input
              type="checkbox"
              checked={form.containsOds}
              onChange={(event) => update("containsOds", event.target.checked)}
              className="h-4 w-4 rounded border-slate-300"
            />
            Requires annual certification
          </label>
          <label className="flex items-center gap-3 rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm font-semibold text-slate-700">
            <input
              type="checkbox"
              checked={form.active}
              onChange={(event) => update("active", event.target.checked)}
              className="h-4 w-4 rounded border-slate-300"
            />
            Active asset
          </label>
          <SettingsField label="Notes" span="sm:col-span-2">
            <SettingsInput
              multiline
              value={form.notes}
              onChange={(value) => update("notes", value)}
            />
          </SettingsField>
        </div>

        <div className="flex flex-wrap justify-end gap-3 border-t border-slate-100 p-6">
          {isEditing && onDelete && (
            <Button type="button" variant="secondary" onClick={onDelete}>
              Delete Asset
            </Button>
          )}
          <Button type="button" variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" variant="blue">
            {isEditing ? "Save Changes" : "Save Asset"}
          </Button>
        </div>
        </div>
      </form>
    </div>
  );
}

function BackflowCylinderModal({ cylinder, technicians, onClose, onSave, onDelete }) {
  const isEditing = Boolean(cylinder);
  const [form, setForm] = useState({
    ...blankBackflowCylinderForm,
    ...(cylinder || {}),
    capacityLbs: cylinder?.capacityLbs || "",
    currentLbs: cylinder?.currentLbs || "0",
    assignedTechnicianUserId: cylinder?.assignedTechnicianUserId || "",
    lastServiceDate: cylinder?.lastServiceDate ? scheduledDateValue(cylinder.lastServiceDate) : "",
  });
  const technicianOptions = technicians
    .filter((technician) => technician.userId)
    .map((technician) => ({
      value: technician.userId,
      label: technician.name || technician.email || "Technician",
    }))
    .sort((a, b) => a.label.localeCompare(b.label));
  const update = (key, value) =>
    setForm((current) => ({ ...current, [key]: value }));

  async function submit(event) {
    event.preventDefault();
    await onSave({
      tag: form.tag,
      refrigerantType: form.refrigerantType,
      capacityLbs: form.capacityLbs || null,
      currentLbs: form.currentLbs || "0",
      status: form.status,
      location: form.location || null,
      assignedTechnicianUserId: form.assignedTechnicianUserId || null,
      lastServiceDate: form.lastServiceDate || null,
      notes: form.notes || null,
    });
  }

  return (
    <div
      className="fixed inset-0 z-[60] grid place-items-center bg-slate-950/50 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <form
        className="max-h-[90vh] w-full max-w-2xl overflow-hidden rounded-[1.7rem] bg-white p-2 shadow-2xl"
        onClick={(event) => event.stopPropagation()}
        onSubmit={submit}
      >
        <div className="modal-scroll-frame max-h-[calc(90vh-1rem)] overflow-y-auto rounded-[1.25rem] bg-white">
        <div className="flex items-start justify-between border-b border-slate-100 p-6">
          <div>
            <Badge tone="slate">{isEditing ? "Edit Cylinder" : "Cylinder Inventory"}</Badge>
            <h2 className="mt-3 text-2xl font-bold text-slate-950">
              {isEditing ? "Edit test kit" : "Add test kit"}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-2xl border border-slate-200 p-2.5 hover:bg-slate-50"
          >
            <Icon name="x" size={18} />
          </button>
        </div>

        <div className="grid gap-4 p-6 sm:grid-cols-2">
          <SettingsField label="Cylinder Tag">
            <SettingsInput value={form.tag} onChange={(value) => update("tag", value)} required />
          </SettingsField>
          <SettingsField label="Backflow Type">
            <SettingsInput
              value={form.refrigerantType}
              onChange={(value) => update("refrigerantType", value)}
              placeholder="R-410A"
              required
            />
          </SettingsField>
          <SettingsField label="Capacity Lbs">
            <SettingsInput
              type="number"
              min="0"
              step="0.001"
              value={form.capacityLbs}
              onChange={(value) => update("capacityLbs", value)}
            />
          </SettingsField>
          <SettingsField label="Current Lbs">
            <SettingsInput
              type="number"
              min="0"
              step="0.001"
              value={form.currentLbs}
              onChange={(value) => update("currentLbs", value)}
              required
            />
          </SettingsField>
          <SettingsField label="Status">
            <SettingsSelect
              value={form.status}
              onChange={(value) => update("status", value)}
              options={Object.entries(refrigerantCylinderStatusLabels).map(([value, label]) => ({
                value,
                label,
              }))}
            />
          </SettingsField>
          <SettingsField label="Location">
            <SettingsInput value={form.location} onChange={(value) => update("location", value)} />
          </SettingsField>
          <SettingsField label="Assigned Technician">
            <SettingsSelect
              value={form.assignedTechnicianUserId}
              onChange={(value) => update("assignedTechnicianUserId", value)}
              options={[
                { value: "", label: "Unassigned" },
                ...technicianOptions,
              ]}
            />
          </SettingsField>
          <SettingsField label="Last Service Date">
            <SettingsInput
              type="date"
              value={form.lastServiceDate}
              onChange={(value) => update("lastServiceDate", value)}
            />
          </SettingsField>
          <SettingsField label="Notes" span="sm:col-span-2">
            <SettingsInput multiline value={form.notes} onChange={(value) => update("notes", value)} />
          </SettingsField>
        </div>

        <div className="flex flex-wrap justify-end gap-3 border-t border-slate-100 p-6">
          {isEditing && onDelete && (
            <Button type="button" variant="secondary" onClick={onDelete}>
              Delete Cylinder
            </Button>
          )}
          <Button type="button" variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" variant="blue">
            {isEditing ? "Save Changes" : "Save Cylinder"}
          </Button>
        </div>
        </div>
      </form>
    </div>
  );
}

function BackflowAttachmentPanel({
  attachments = [],
  mode = "detail",
  eventId = "",
  canManage = false,
  onCreateAttachment,
  onDeleteAttachment,
  onOpenAttachment,
}) {
  const fileInputRef = useRef(null);
  const selectedDocumentTypeRef = useRef("invoice");
  const [form, setForm] = useState({
    documentType: "invoice",
    url: "",
  });
  const [isSubmitting, setIsSubmitting] = useState(false);
  const isFormMode = mode === "form";
  const canCreate = Boolean(isFormMode && onCreateAttachment);
  const isDraftMode = Boolean(isFormMode && !eventId);
  const attachmentsByType = attachments.reduce((items, attachment) => {
    const key = attachment.documentType || attachment.type || "other";
    return {
      ...items,
      [key]: [...(items[key] || []), attachment],
    };
  }, {});
  const update = (key, value) => {
    if (key === "documentType") {
      selectedDocumentTypeRef.current = value;
    }
    setForm((current) => ({ ...current, [key]: value }));
  };
  const chooseFileForType = (documentType) => {
    if (!isFormMode || !canCreate) return;

    selectedDocumentTypeRef.current = documentType;
    setForm((current) => ({ ...current, documentType }));
    window.requestAnimationFrame(() => {
      fileInputRef.current?.click();
    });
  };

  async function addFiles(files, documentType = selectedDocumentTypeRef.current) {
    const selectedFiles = Array.from(files || []);
    if (!canCreate || !selectedFiles.length) return;

    setIsSubmitting(true);
    try {
      for (const file of selectedFiles) {
        await onCreateAttachment({
          documentType,
          file,
          url: null,
        });
      }
      setForm((current) => ({
        ...current,
        documentType,
        url: "",
      }));
    } finally {
      if (fileInputRef.current) {
        fileInputRef.current.value = "";
      }
      setIsSubmitting(false);
    }
  }

  async function submitAttachment() {
    if (!canCreate || !form.url.trim()) return;

    setIsSubmitting(true);
    try {
      await onCreateAttachment({
        documentType: form.documentType,
        file: null,
        url: form.url.trim(),
      });
      setForm({
        documentType: form.documentType,
        url: "",
      });
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <div className="rounded-2xl border border-slate-200 bg-white">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 p-4">
        <div>
          <div className="text-xs font-bold uppercase tracking-wide text-slate-500">
            Compliance Documents
          </div>
          <div className="mt-1 text-sm text-slate-500">
            {isFormMode
              ? "Storage-backed uploads will attach these files to this backflow event."
              : "Supporting files tied to this backflow event."}
          </div>
        </div>
        <Badge tone={attachments.length ? "green" : "slate"}>
          {attachments.length ? `${attachments.length} file${attachments.length === 1 ? "" : "s"}` : "No files"}
        </Badge>
      </div>
      <div className="grid gap-3 p-4 md:grid-cols-2">
        {refrigerantAttachmentTypes.map((type) => {
          const typeAttachments = attachmentsByType[type.key] || [];
          const isActiveUploadType = isFormMode && form.documentType === type.key;
          return (
            <div
              key={type.key}
              role={isFormMode && canCreate ? "button" : undefined}
              tabIndex={isFormMode && canCreate ? 0 : undefined}
              onClick={() => chooseFileForType(type.key)}
              onKeyDown={(event) => {
                if (event.key === "Enter" || event.key === " ") {
                  event.preventDefault();
                  chooseFileForType(type.key);
                }
              }}
              className={classNames(
                "rounded-2xl border p-4 transition",
                isFormMode && canCreate
                  ? "cursor-pointer hover:border-slate-300 hover:bg-slate-50 hover:ring-4 hover:ring-slate-100"
                  : "border-slate-200 bg-slate-50/70",
                isActiveUploadType
                  ? "border-blue-300 bg-blue-50/60 ring-4 ring-blue-50"
                  : "border-slate-200 bg-slate-50/70",
              )}
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="font-semibold text-slate-950">{type.label}</div>
                  <div className="mt-1 text-xs leading-5 text-slate-500">{type.helper}</div>
                  {isFormMode && canCreate && (
                    <div className="mt-2 text-xs font-bold text-blue-600">
                      Click to add {type.label.toLowerCase()}
                    </div>
                  )}
                </div>
                <Icon name="file" size={18} className="shrink-0 text-slate-400" />
              </div>
              {typeAttachments.length ? (
                <div className="mt-3 space-y-2">
                  {typeAttachments.map((attachment) => (
                    <div
                      key={attachment.id || attachment.url || attachment.fileName}
                      className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-600"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <div className="truncate text-slate-700">
                            {attachment.fileName || attachment.name || "Attached file"}
                          </div>
                          <div className="mt-0.5 truncate text-slate-400">
                            {[attachment.isPending ? "Ready to upload" : "", attachment.mimeType, attachment.fileSize ? `${attachment.fileSize} bytes` : ""]
                              .filter(Boolean)
                              .join(" • ") || "Metadata record"}
                          </div>
                          {(attachment.storageKey || attachment.url) && onOpenAttachment && (
                            <button
                              type="button"
                              className="mt-1 inline-block text-blue-600 hover:underline"
                              onClick={(event) => {
                                event.stopPropagation();
                                onOpenAttachment(attachment);
                              }}
                            >
                              Open link
                            </button>
                          )}
                        </div>
                        {canManage && onDeleteAttachment && attachment.id && (
                          <button
                            type="button"
                            onClick={(event) => {
                              event.stopPropagation();
                              onDeleteAttachment(attachment.id);
                            }}
                            className="rounded-lg border border-slate-200 p-1.5 text-slate-400 transition hover:bg-rose-50 hover:text-rose-600"
                            title="Delete attachment"
                          >
                            <Icon name="x" size={14} />
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="mt-3 text-xs font-semibold text-slate-400">
                  {isFormMode ? "No document queued" : "No document attached"}
                </div>
              )}
            </div>
          );
        })}
      </div>
      {isFormMode && (
        <div className="border-t border-slate-100 p-4">
          <div className="grid gap-3 md:grid-cols-2">
            <SettingsField label="Document Type">
              <SettingsSelect
                value={form.documentType}
                onChange={(value) => update("documentType", value)}
                options={refrigerantAttachmentTypes.map((type) => ({
                  value: type.key,
                  label: type.label,
                }))}
              />
            </SettingsField>
            <SettingsField label="File">
              <input
                ref={fileInputRef}
                type="file"
                multiple
                disabled={!canCreate}
                onChange={(event) => addFiles(event.target.files)}
                className="w-full rounded-2xl border border-slate-200 bg-white px-4 py-3 text-sm font-semibold text-slate-700 outline-none transition focus:border-blue-300 focus:ring-4 focus:ring-blue-50 disabled:bg-slate-50 disabled:text-slate-400"
              />
            </SettingsField>
            <SettingsField label="External URL" span="md:col-span-2">
              <SettingsInput
                value={form.url}
                onChange={(value) => update("url", value)}
                placeholder="Optional link instead of an uploaded file"
                disabled={!canCreate}
              />
            </SettingsField>
          </div>
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
            <p className="text-xs font-semibold text-slate-500">
              {isDraftMode
                ? "Files will upload to private Supabase Storage after this event is saved."
                : canCreate
                  ? "Files upload to private Supabase Storage, then the metadata is saved on this event."
                  : "Save the backflow event before attaching compliance documents."}
            </p>
            <Button
              type="button"
              variant="secondary"
              onClick={submitAttachment}
              disabled={!canCreate || !form.url.trim() || isSubmitting}
            >
              <Icon name="plus" size={16} />
              {isSubmitting
                ? isDraftMode
                  ? "Adding"
                  : "Uploading"
                : isDraftMode
                  ? "Add Link"
                  : "Save Link"}
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}

function BackflowDetailItem({ label, value }) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4">
      <div className="text-xs font-bold uppercase tracking-wide text-slate-500">{label}</div>
      <div className="mt-1 text-sm font-semibold text-slate-950">{value || "-"}</div>
    </div>
  );
}

function BackflowEventDetailModal({
  eventRecord,
  assemblies,
  jobs,
  canEdit,
  onClose,
  onEdit,
  onDelete,
  onDownloadAuditPacket,
  onCreateAttachment,
  onDeleteAttachment,
  onOpenAttachment,
}) {
  const asset = eventRecord.asset || assemblies.find((item) => item.id === eventRecord.assetId);
  const job = eventRecord.job || jobs.find((item) =>
    [item.dbId, item.id, item.publicId].filter(Boolean).includes(eventRecord.jobId),
  );
  const eventTypeLabel = refrigerantEventTypeLabels[eventRecord.eventType] || eventRecord.eventType;
  const leakLocations = Array.isArray(eventRecord.leakLocations)
    ? eventRecord.leakLocations.filter(Boolean).join(", ")
    : eventRecord.leakLocations;
  const jobLabel = job
    ? [
        job.publicId || job.id,
        job.customerName || job.customer?.name || job.type,
      ].filter(Boolean).join(" • ")
    : eventRecord.jobId || "-";
  const technicianLabel = eventRecord.technicianUser
    ? refrigerantTechnicianName(eventRecord.technicianUser)
    : "-";
  const quantityRows = [
    Number(eventRecord.poundsAdded) > 0 && ["Pounds Added", `${Number(eventRecord.poundsAdded).toFixed(3)} lb`],
    Number(eventRecord.poundsRecovered) > 0 && ["Pounds Recovered", `${Number(eventRecord.poundsRecovered).toFixed(3)} lb`],
    Number(eventRecord.poundsTransferred) > 0 && ["Pounds Transferred", `${Number(eventRecord.poundsTransferred).toFixed(3)} lb`],
  ].filter(Boolean);
  const attachments = eventRecord.attachments || [];
  const attachmentTypesWithFiles = refrigerantAttachmentTypes.filter((type) =>
    attachments.some((attachment) => (attachment.documentType || attachment.type) === type.key),
  );
  const auditPacketItems = [
    "Event metadata",
    quantityRows.length ? "Backflow quantities" : "No quantity recorded",
    eventRecord.notes ? "Technician notes" : "No notes recorded",
    attachments.length
      ? `${attachments.length} supporting file${attachments.length === 1 ? "" : "s"}`
      : "No supporting files attached",
  ];
  const detailRows = [
    ["Plumbing System", asset?.name || "Unknown asset"],
    ["Event Type", eventTypeLabel],
    ["Event Date", displayDateValue(eventRecord.eventDate)],
    ["Backflow", eventRecord.refrigerantType || asset?.refrigerantType || "-"],
    ["Job", jobLabel],
    ["Technician", technicianLabel],
    ["Cylinder Tag", eventRecord.cylinderTag],
    ["Transfer Recipient", eventRecord.transferRecipient],
    ["Disposal Location", eventRecord.disposalLocation],
    ["Annual Test Method", eventRecord.leakInspectionMethod],
    ["Leak Locations", leakLocations],
    ["Verification Type", eventRecord.verificationTestType],
    ["Verification Result", eventRecord.verificationTestResult],
  ].filter(([, value]) => value);

  return (
    <div
      className="fixed inset-0 z-[60] grid place-items-center bg-slate-950/50 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="max-h-[90vh] w-full max-w-4xl overflow-hidden rounded-[1.7rem] bg-white p-2 shadow-2xl"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="modal-scroll-frame max-h-[calc(90vh-1rem)] overflow-y-auto rounded-[1.25rem] bg-white">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-100 p-6">
          <div>
            <Badge tone="slate">Backflow Event</Badge>
            <h2 className="mt-3 text-2xl font-bold text-slate-950">{eventTypeLabel}</h2>
            <p className="mt-1 text-sm text-slate-500">
              {asset?.name || "Unknown asset"} • {displayDateValue(eventRecord.eventDate)}
            </p>
          </div>
          <div className="flex items-center gap-2">
            {canEdit && (
              <Button type="button" variant="secondary" onClick={() => onEdit?.(eventRecord)}>
                <Icon name="file" size={16} />
                Edit
              </Button>
            )}
            {canEdit && onDelete && (
              <Button type="button" variant="secondary" onClick={() => onDelete(eventRecord)}>
                Delete
              </Button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="rounded-2xl border border-slate-200 p-2.5 hover:bg-slate-50"
            >
              <Icon name="x" size={18} />
            </button>
          </div>
        </div>

        <div className="grid gap-4 p-6 md:grid-cols-3">
          {quantityRows.length ? (
            quantityRows.map(([label, value]) => (
              <BackflowDetailItem key={label} label={label} value={value} />
            ))
          ) : (
            <BackflowDetailItem label="Quantity" value="No backflow quantity recorded" />
          )}
          <BackflowDetailItem
            label="Full Charge"
            value={asset?.fullChargeLbs ? `${Number(asset.fullChargeLbs).toFixed(3)} lb` : "-"}
          />
          <BackflowDetailItem label="Source" value={eventRecord.source || "Manual entry"} />
        </div>

        <div className="grid gap-4 border-t border-slate-100 p-6 md:grid-cols-2">
          {detailRows.map(([label, value]) => (
            <BackflowDetailItem key={label} label={label} value={value} />
          ))}
        </div>

        <div className="border-t border-slate-100 p-6">
          <div className="rounded-2xl border border-slate-200 bg-white p-4">
            <div className="text-xs font-bold uppercase tracking-wide text-slate-500">Notes</div>
            <p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-slate-700">
              {eventRecord.notes || "No notes recorded."}
            </p>
          </div>
          <div className="mt-4 rounded-2xl border border-blue-100 bg-blue-50/50 p-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <div className="text-xs font-bold uppercase tracking-wide text-blue-500">
                  Audit Packet
                </div>
                <p className="mt-1 text-sm leading-6 text-slate-600">
                  PDF export for this event, including event details and document references.
                </p>
              </div>
              {onDownloadAuditPacket && (
                <Button type="button" variant="blue" onClick={() => onDownloadAuditPacket(eventRecord)}>
                  <Icon name="file" size={16} />
                  Download Audit Packet PDF
                </Button>
              )}
            </div>
            <div className="mt-4 grid gap-3 md:grid-cols-2">
              <div className="rounded-2xl border border-blue-100 bg-white p-4">
                <div className="text-xs font-bold uppercase tracking-wide text-slate-500">
                  Included Data
                </div>
                <div className="mt-3 flex flex-wrap gap-2">
                  {auditPacketItems.map((item) => (
                    <Badge key={item} tone={item.startsWith("No ") ? "slate" : "green"}>
                      {item}
                    </Badge>
                  ))}
                </div>
              </div>
              <div className="rounded-2xl border border-blue-100 bg-white p-4">
                <div className="flex items-center justify-between gap-3">
                  <div className="text-xs font-bold uppercase tracking-wide text-slate-500">
                    Supporting Files
                  </div>
                  <Badge tone="slate">
                    {attachments.length ? `${attachments.length} attached` : "None"}
                  </Badge>
                </div>
                <div className="mt-3 space-y-2">
                  {attachmentTypesWithFiles.length ? (
                    attachmentTypesWithFiles.map((type) => {
                      const count = attachments.filter(
                        (attachment) => (attachment.documentType || attachment.type) === type.key,
                      ).length;
                      return (
                        <div
                          key={type.key}
                          className="flex items-center justify-between gap-3 rounded-xl bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-600"
                        >
                          <span>{type.label}</span>
                          <span className="text-slate-400">{count}</span>
                        </div>
                      );
                    })
                  ) : (
                    <div className="rounded-xl bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-400">
                      Add invoice, photo, cylinder receipt, or inspection proof files to include them.
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
          <div className="mt-4">
            <BackflowAttachmentPanel
              attachments={attachments}
              eventId={eventRecord.id}
              canManage={canEdit}
              onCreateAttachment={onCreateAttachment}
              onDeleteAttachment={onDeleteAttachment}
              onOpenAttachment={onOpenAttachment}
            />
          </div>
          <div className="mt-4 grid gap-3 text-xs font-semibold text-slate-500 sm:grid-cols-2">
            <div>Created: {displayDateTimeValue(eventRecord.createdAt)}</div>
            <div>Updated: {displayDateTimeValue(eventRecord.updatedAt)}</div>
          </div>
        </div>
        </div>
      </div>
    </div>
  );
}

function BackflowEventModal({
  eventRecord,
  assemblies,
  jobs,
  defaultAssetId,
  defaultEventType,
  onClose,
  onSave,
  onDelete,
  onCreateAttachment,
  onDeleteAttachment,
  onOpenAttachment,
}) {
  const isEditing = Boolean(eventRecord);
  const initialAsset = assemblies.find((asset) => asset.id === (eventRecord?.assetId || defaultAssetId)) || assemblies[0];
  const [form, setForm] = useState({
    ...blankBackflowEventForm,
    ...(eventRecord ? refrigerantEventFormValue(eventRecord) : {}),
    assetId: initialAsset?.id || "",
    eventType: eventRecord?.eventType || defaultEventType || blankBackflowEventForm.eventType,
    refrigerantType: eventRecord?.refrigerantType || initialAsset?.refrigerantType || "",
  });
  const [pendingAttachments, setPendingAttachments] = useState([]);
  const pendingAttachmentsRef = useRef([]);
  const [validationErrors, setValidationErrors] = useState([]);
  const [isSaving, setIsSaving] = useState(false);
  const selectedAsset = assemblies.find((asset) => asset.id === form.assetId);
  const eventFieldGroups = {
    ADDED: ["poundsAdded", "cylinderTag"],
    RECOVERED: ["poundsRecovered", "cylinderTag", "disposalLocation"],
    TRANSFERRED: ["poundsTransferred", "transferRecipient", "cylinderTag"],
    LEAK_INSPECTION: ["leakInspectionMethod", "leakLocations"],
    REPAIR: ["leakLocations"],
    VERIFICATION_TEST: ["verificationTestType", "verificationTestResult"],
    DISPOSAL: ["poundsRecovered", "disposalLocation"],
  };
  const shows = (field) => (eventFieldGroups[form.eventType] || []).includes(field);
  const update = (key, value) => {
    if (validationErrors.length) {
      setValidationErrors([]);
    }
    setForm((current) => ({ ...current, [key]: value }));
  };
  const hasPositiveQuantity = (value) => Number(value) > 0;

  function validateEventForm() {
    const errors = [];

    if (!form.assetId) {
      errors.push("Select plumbing system.");
    }

    if (!form.eventDate) {
      errors.push("Enter an event date.");
    }

    if (!form.refrigerantType.trim()) {
      errors.push("Enter the refrigerant type.");
    }

    if (form.eventType === "ADDED" && !hasPositiveQuantity(form.poundsAdded)) {
      errors.push("Enter pounds added.");
    }

    if (form.eventType === "RECOVERED") {
      if (!hasPositiveQuantity(form.poundsRecovered)) {
        errors.push("Enter pounds recovered.");
      }
      if (!form.cylinderTag.trim() && !form.disposalLocation.trim()) {
        errors.push("Add a cylinder tag or disposal location.");
      }
    }

    if (form.eventType === "TRANSFERRED") {
      if (!hasPositiveQuantity(form.poundsTransferred)) {
        errors.push("Enter pounds transferred.");
      }
      if (!form.transferRecipient.trim()) {
        errors.push("Enter the transfer recipient.");
      }
    }

    if (form.eventType === "LEAK_INSPECTION" && !form.leakInspectionMethod.trim()) {
      errors.push("Enter the annual test method.");
    }

    if (form.eventType === "VERIFICATION_TEST") {
      if (!form.verificationTestType.trim()) {
        errors.push("Enter the verification type.");
      }
      if (!form.verificationTestResult.trim()) {
        errors.push("Enter the verification result.");
      }
    }

    if (form.eventType === "DISPOSAL") {
      if (!hasPositiveQuantity(form.poundsRecovered)) {
        errors.push("Enter pounds recovered.");
      }
      if (!form.disposalLocation.trim()) {
        errors.push("Enter the disposal location.");
      }
    }

    return errors;
  }

  function selectAsset(assetId) {
    const asset = assemblies.find((item) => item.id === assetId);
    setForm((current) => ({
      ...current,
      assetId,
      refrigerantType: asset?.refrigerantType || current.refrigerantType,
    }));
  }

  async function addAttachment(attachment) {
    if (eventRecord) {
      await onCreateAttachment?.(attachment);
      return;
    }

    const file = attachment.file || null;
    const pendingAttachment = {
      id: `pending-${Date.now()}-${pendingAttachmentsRef.current.length}`,
      documentType: attachment.documentType,
      file,
      url: attachment.url,
      fileName: file?.name || attachment.url || "Attached file",
      mimeType: file?.type || null,
      fileSize: file?.size || null,
      isPending: true,
    };

    pendingAttachmentsRef.current = [...pendingAttachmentsRef.current, pendingAttachment];
    setPendingAttachments(pendingAttachmentsRef.current);
  }

  function removeAttachment(attachmentId) {
    if (eventRecord) {
      onDeleteAttachment?.(attachmentId);
      return;
    }

    pendingAttachmentsRef.current = pendingAttachmentsRef.current.filter(
      (attachment) => attachment.id !== attachmentId,
    );
    setPendingAttachments(pendingAttachmentsRef.current);
  }

  async function saveEvent() {
    const errors = validateEventForm();
    setValidationErrors(errors);
    if (errors.length) return;

    setIsSaving(true);
    try {
      await onSave(
        {
          assetId: form.assetId,
          jobId: form.jobId || null,
          eventType: form.eventType,
          eventDate: form.eventDate,
          refrigerantType: form.refrigerantType || selectedAsset?.refrigerantType || "",
          poundsAdded: form.poundsAdded || null,
          poundsRecovered: form.poundsRecovered || null,
          poundsTransferred: form.poundsTransferred || null,
          cylinderTag: form.cylinderTag,
          transferRecipient: form.transferRecipient,
          leakInspectionMethod: form.leakInspectionMethod,
          leakLocations: form.leakLocationsText
            .split(",")
            .map((item) => item.trim())
            .filter(Boolean),
          verificationTestType: form.verificationTestType,
          verificationTestResult: form.verificationTestResult,
          disposalLocation: form.disposalLocation,
          notes: form.notes,
        },
        pendingAttachmentsRef.current,
      );
    } finally {
      setIsSaving(false);
    }
  }

  function submit(event) {
    event.preventDefault();
    saveEvent();
  }

  return (
    <div
      className="fixed inset-0 z-[60] grid place-items-center bg-slate-950/50 p-2 backdrop-blur-sm sm:p-4"
      onClick={onClose}
    >
      <form
        className="max-h-[calc(100dvh-1rem)] w-full max-w-3xl overflow-hidden rounded-[1.3rem] bg-white p-1 shadow-2xl sm:max-h-[90vh] sm:rounded-[1.7rem] sm:p-2"
        onClick={(event) => event.stopPropagation()}
        onSubmit={submit}
      >
        <div className="modal-scroll-frame max-h-[calc(100dvh-1.5rem)] overflow-y-auto rounded-[1.05rem] bg-white sm:max-h-[calc(90vh-1rem)] sm:rounded-[1.25rem]">
        <div className="flex items-start justify-between border-b border-slate-100 p-4 sm:p-6">
          <div>
            <Badge tone="slate">{isEditing ? "Edit Event" : "Record Event"}</Badge>
            <h2 className="mt-3 text-xl font-bold text-slate-950 sm:text-2xl">
              {isEditing ? "Edit backflow event" : "Add backflow event"}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-2xl border border-slate-200 p-2.5 hover:bg-slate-50"
          >
            <Icon name="x" size={18} />
          </button>
        </div>

        <div className="grid gap-4 p-4 sm:grid-cols-2 sm:p-6">
          {validationErrors.length > 0 && (
            <div className="sm:col-span-2 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm font-semibold text-amber-800">
              <div>Complete these fields before saving:</div>
              <ul className="mt-2 list-disc space-y-1 pl-5">
                {validationErrors.map((error) => (
                  <li key={error}>{error}</li>
                ))}
              </ul>
            </div>
          )}
          {selectedAsset && (
            <div className="sm:col-span-2 rounded-2xl border border-blue-100 bg-blue-50/70 p-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-xs font-bold uppercase tracking-wide text-blue-700">Selected Plumbing System</p>
                  <p className="mt-1 text-base font-bold text-slate-950">{selectedAsset.name}</p>
                  <p className="mt-1 text-sm text-slate-600">
                    {selectedAsset.siteName || "No site"} • {selectedAsset.refrigerantType} •{" "}
                    {Number(selectedAsset.fullChargeLbs || 0).toFixed(3)} lb charge
                  </p>
                </div>
                <Badge tone={selectedAsset.containsOds ? "amber" : "green"}>
                  {selectedAsset.containsOds ? "ODS" : "Non-ODS"}
                </Badge>
              </div>
            </div>
          )}
          <div className="sm:col-span-2">
            <div className="mb-2 text-xs font-bold uppercase tracking-wide text-slate-500">
              Event Type
            </div>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {Object.entries(refrigerantEventTypeLabels).map(([value, label]) => {
                const selected = form.eventType === value;
                return (
                  <button
                    key={value}
                    type="button"
                    onClick={() => update("eventType", value)}
                    className={classNames(
                      "min-h-[4.5rem] rounded-2xl border p-3 text-left transition",
                      selected
                        ? "border-blue-500 bg-blue-50 text-blue-900"
                        : "border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50",
                    )}
                  >
                    <span className="block text-sm font-bold">{label}</span>
                    <span className="mt-1 block text-xs font-semibold text-slate-500">
                      {refrigerantEventTypeHints[value]}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
          <SettingsField label="Plumbing System" span="sm:col-span-2">
            <SettingsSelect
              value={form.assetId}
              onChange={selectAsset}
              options={assemblies.length
                ? assemblies.map((asset) => ({
                    value: asset.id,
                    label: `${asset.name} • ${asset.refrigerantType}`,
                  }))
                : [{ value: "", label: "No refrigerant assemblies" }]}
            />
          </SettingsField>
          <SettingsField label="Job">
            <SettingsSelect
              value={form.jobId}
              onChange={(value) => update("jobId", value)}
              options={[
                { value: "", label: "No linked job" },
                ...jobs.map((job) => ({
                  value: job.dbId || job.id,
                  label: `${job.publicId || job.id} • ${job.customerName || job.customer}`,
                })),
              ]}
            />
          </SettingsField>
          <SettingsField label="Event Date">
            <SettingsInput
              type="date"
              value={form.eventDate}
              onChange={(value) => update("eventDate", value)}
            />
          </SettingsField>
          <SettingsField label="Backflow Type">
            <SettingsInput
              value={form.refrigerantType}
              onChange={(value) => update("refrigerantType", value)}
            />
          </SettingsField>
          {shows("poundsAdded") && (
            <SettingsField label="Pounds Added">
              <SettingsInput
                type="number"
                min="0"
                step="0.001"
                value={form.poundsAdded}
                onChange={(value) => update("poundsAdded", value)}
              />
            </SettingsField>
          )}
          {shows("poundsRecovered") && (
            <SettingsField label="Pounds Recovered">
              <SettingsInput
                type="number"
                min="0"
                step="0.001"
                value={form.poundsRecovered}
                onChange={(value) => update("poundsRecovered", value)}
              />
            </SettingsField>
          )}
          {shows("poundsTransferred") && (
            <SettingsField label="Pounds Transferred">
              <SettingsInput
                type="number"
                min="0"
                step="0.001"
                value={form.poundsTransferred}
                onChange={(value) => update("poundsTransferred", value)}
              />
            </SettingsField>
          )}
          {shows("cylinderTag") && (
            <SettingsField label="Cylinder Tag">
              <SettingsInput value={form.cylinderTag} onChange={(value) => update("cylinderTag", value)} />
            </SettingsField>
          )}
          {shows("transferRecipient") && (
            <SettingsField label="Transfer Recipient">
              <SettingsInput value={form.transferRecipient} onChange={(value) => update("transferRecipient", value)} />
            </SettingsField>
          )}
          {shows("disposalLocation") && (
            <SettingsField label="Disposal Location">
              <SettingsInput value={form.disposalLocation} onChange={(value) => update("disposalLocation", value)} />
            </SettingsField>
          )}
          {shows("leakInspectionMethod") && (
            <SettingsField label="Annual Test Method">
              <SettingsInput
                value={form.leakInspectionMethod}
                onChange={(value) => update("leakInspectionMethod", value)}
              />
            </SettingsField>
          )}
          {shows("leakLocations") && (
            <SettingsField label="Leak Locations" span={form.eventType === "REPAIR" ? "sm:col-span-2" : ""}>
              <SettingsInput
                value={form.leakLocationsText}
                onChange={(value) => update("leakLocationsText", value)}
                placeholder="Comma-separated"
              />
            </SettingsField>
          )}
          {shows("verificationTestType") && (
            <SettingsField label="Verification Type">
              <SettingsInput
                value={form.verificationTestType}
                onChange={(value) => update("verificationTestType", value)}
              />
            </SettingsField>
          )}
          {shows("verificationTestResult") && (
            <SettingsField label="Verification Result">
              <SettingsInput
                value={form.verificationTestResult}
                onChange={(value) => update("verificationTestResult", value)}
              />
            </SettingsField>
          )}
          <SettingsField label="Notes" span="sm:col-span-2">
            <SettingsInput multiline value={form.notes} onChange={(value) => update("notes", value)} />
          </SettingsField>
          <div className="sm:col-span-2">
            <BackflowAttachmentPanel
              attachments={eventRecord?.attachments || pendingAttachments}
              mode="form"
              eventId={eventRecord?.id || ""}
              canManage
              onCreateAttachment={addAttachment}
              onDeleteAttachment={removeAttachment}
              onOpenAttachment={eventRecord ? onOpenAttachment : null}
            />
          </div>
        </div>

        <div className="sticky bottom-0 border-t border-slate-100 bg-white/95 p-4 backdrop-blur sm:p-6">
          {validationErrors.length > 0 && (
            <div className="mb-4 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm font-semibold text-amber-800" role="alert">
              <div>Complete before saving:</div>
              <ul className="mt-1 list-disc space-y-1 pl-5">
                {validationErrors.map((error) => (
                  <li key={error}>{error}</li>
                ))}
              </ul>
            </div>
          )}
          <div className="flex flex-col-reverse gap-3 sm:flex-row sm:flex-wrap sm:justify-end">
          {isEditing && onDelete && (
            <Button type="button" variant="secondary" onClick={onDelete} className="w-full sm:w-auto">
              Delete Event
            </Button>
          )}
          <Button type="button" variant="secondary" onClick={onClose} disabled={isSaving} className="w-full sm:w-auto">
            Cancel
          </Button>
          <Button
            type="button"
            variant="blue"
            onClick={saveEvent}
            disabled={!form.assetId || isSaving}
            className="w-full sm:w-auto"
          >
            {isSaving ? "Saving Event" : isEditing ? "Save Changes" : "Save Event"}
          </Button>
          </div>
        </div>
        </div>
      </form>
    </div>
  );
}

export {
  BackflowAssetModal,
  BackflowCylinderModal,
  BackflowEventDetailModal,
  BackflowEventModal,
};
