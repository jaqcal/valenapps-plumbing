import { useRef, useState } from "react";
import Button from "./ui/Button";
import Icon from "./ui/Icon";
import Badge from "./ui/Badge";
import { classNames } from "./ui/classNames";
import ShellCard from "./ui/ShellCard";
import { SettingsField, SettingsInput, SettingsSelect } from "./ui/SettingsFields";
import { industryConfig } from "../config/industry";
import { normalizeText } from "../utils/text";
const technicianCloseoutStatuses = ["Needs Review", "Ready to Invoice", "Paid"];
const closeoutChecklistItems = [
  "Before/After photos taken",
  "Notes entered (problem, fix, observations)",
  "Parts/materials used logged",
  "Time on job recorded",
  "Customer signature captured",
];
function technicianAssignedJobs(jobs = [], technician = {}) {
  const technicianName = normalizeText(technician.name);
  const technicianUserId = normalizeText(technician.userId);

  return jobs.filter(
    (job) =>
      (technicianName && normalizeText(job.tech) === technicianName) ||
      (technicianUserId && normalizeText(job.assignedUserId) === technicianUserId),
  );
}

function technicianCloseoutStats(jobs = [], technician = {}) {
  const closeoutJobs = technicianAssignedJobs(jobs, technician).filter((job) =>
    technicianCloseoutStatuses.includes(job.status) || job.missing?.length,
  );

  if (!closeoutJobs.length) {
    return {
      score: 0,
      completedItems: 0,
      totalItems: 0,
      jobCount: 0,
    };
  }

  const completedItems = closeoutJobs.reduce((sum, job) => {
    const missingCount = Math.min(job.missing?.length || 0, closeoutChecklistItems.length);

    return sum + closeoutChecklistItems.length - missingCount;
  }, 0);
  const totalItems = closeoutJobs.length * closeoutChecklistItems.length;

  return {
    score: Math.round((completedItems / totalItems) * 100),
    completedItems,
    totalItems,
    jobCount: closeoutJobs.length,
  };
}
function CustomersView({
  customers,
  onNewCustomer,
  onImportCustomers,
  onPreviewQuickBooksCustomers,
  onEditCustomer,
  canManageCustomers = true,
  canPullQuickBooksCustomers = false,
  quickBooksConnected = false,
  isPreviewingQuickBooksCustomers = false,
}) {
  const [customerSearch, setCustomerSearch] = useState("");
  const sampleCsvHref = `data:text/csv;charset=utf-8,${encodeURIComponent(
    [
      "name,contact,email,phone,address,city,state,zip,plan,equipment,lastVisit,balance,rating,notes",
      "Acme Service Test,Jane Smith,jane@example.com,555-111-2222,123 Main St,San Diego,CA,92101,None,Primary service equipment,New,$0,A,Imported from CSV",
    ].join("\n"),
  )}`;
  const normalizedCustomerSearch = normalizeText(customerSearch);
  const filteredCustomers = customers.filter((customer) => {
    if (!normalizedCustomerSearch) return true;

    return normalizeText(
      [
        customer.name,
        customer.contactName,
        customer.email,
        customer.phone,
        customer.address,
        customer.city,
        customer.state,
        customer.zip,
        customer.plan,
        customer.equipment,
      ].filter(Boolean).join(" "),
    ).includes(normalizedCustomerSearch);
  });

  return (
    <ShellCard className="overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 p-5">
        <div>
          <h2 className="text-lg font-bold text-slate-950">{industryConfig.customerLabel} Records</h2>
          <p className="text-sm text-slate-500">
            Contact info, equipment, maintenance plan, and account health.
          </p>
          {canManageCustomers && (
            <p className="mt-1 text-xs font-semibold text-blue-600">
              Tip: click any {industryConfig.customerLabel.toLowerCase()} row to edit their record.
            </p>
          )}
        </div>

        {canManageCustomers && (
          <div className="flex flex-wrap gap-2">
            {canPullQuickBooksCustomers && (
              <Button
                variant="secondary"
                onClick={onPreviewQuickBooksCustomers}
                disabled={!quickBooksConnected || isPreviewingQuickBooksCustomers}
                title={quickBooksConnected ? `Preview QuickBooks ${industryConfig.customerLabel.toLowerCase()} import` : `Connect QuickBooks before importing ${industryConfig.customerLabelPlural.toLowerCase()}`}
              >
                <Icon name="users" size={16} className="mr-2" />
                {isPreviewingQuickBooksCustomers ? "Loading QB" : "Pull from QB"}
              </Button>
            )}
            <a
              href={sampleCsvHref}
              download="customer-import-template.csv"
              className="hidden items-center justify-center rounded-2xl bg-white px-4 py-2.5 text-sm font-semibold text-slate-600 ring-1 ring-slate-200 transition hover:bg-slate-50 hover:text-slate-950 sm:inline-flex"
            >
              <Icon name="file" size={16} className="mr-2" /> Sample CSV
            </a>
            <label className="inline-flex cursor-pointer items-center justify-center rounded-2xl bg-white px-4 py-2.5 text-sm font-semibold text-slate-800 ring-1 ring-slate-200 transition hover:bg-slate-50">
              <Icon name="file" size={16} className="mr-2" /> Import CSV
              <input
                type="file"
                accept=".csv,text/csv"
                className="hidden"
                onChange={onImportCustomers}
              />
            </label>
            <Button variant="blue" onClick={onNewCustomer}>
              <Icon name="plus" size={16} className="mr-2" /> Add {industryConfig.customerLabel}
            </Button>
          </div>
        )}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 bg-slate-50/70 p-3">
        <label className="relative block min-w-0 flex-1 sm:max-w-md">
          <Icon
            name="search"
            size={16}
            className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400"
          />
          <input
            type="search"
            value={customerSearch}
            onChange={(event) => setCustomerSearch(event.target.value)}
            placeholder={`Search ${industryConfig.customerLabel.toLowerCase()}, contact, address`}
            className="w-full rounded-xl border border-slate-200 bg-white py-2.5 pl-10 pr-3 text-sm font-medium text-slate-800 outline-none transition focus:border-blue-300 focus:ring-2 focus:ring-blue-100"
          />
        </label>
        <div className="text-xs font-semibold text-slate-500">
          Showing {filteredCustomers.length} of {customers.length}
        </div>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
            <tr>
              <th className="px-4 py-3 font-bold">{industryConfig.customerLabel}</th>
              <th className="px-4 py-3 font-bold">Contact</th>
              <th className="px-4 py-3 font-bold">Phone</th>
              <th className="px-4 py-3 font-bold">Email</th>
              <th className="px-4 py-3 font-bold">Address</th>
              <th className="px-4 py-3 font-bold">Plan</th>
              <th className="px-4 py-3 font-bold">Health</th>
            </tr>
          </thead>

          <tbody>
            {filteredCustomers.map((c, index) => (
              <tr
                key={c.id || `${c.name}-${index}`}
                onClick={() =>
                  canManageCustomers &&
                  onEditCustomer(
                    c,
                    customers.findIndex((customer) => customer === c),
                  )
                }
                className={classNames(
                  "border-t border-slate-100 transition hover:bg-slate-50",
                  canManageCustomers && "cursor-pointer",
                )}
              >
                <td className="px-4 py-3 font-bold text-slate-950">{c.name}</td>
                <td className="px-4 py-3 text-slate-600">{c.contactName || "—"}</td>
                <td className="px-4 py-3 text-slate-600">{c.phone || "—"}</td>
                <td className="px-4 py-3 text-slate-600">{c.email || "—"}</td>
                <td className="px-4 py-3 text-slate-600">
                  {[c.address, c.city, c.state, c.zip].filter(Boolean).join(", ") || "—"}
                </td>
                <td className="px-4 py-3">
                  <Badge tone="slate">
                    {c.plan || "None"}
                  </Badge>
                </td>
                <td className="px-4 py-3">
                  <Badge tone={(c.rating || "").includes("A") ? "green" : "amber"}>
                    {c.rating || "A"}
                  </Badge>
                </td>
              </tr>
            ))}
            {!filteredCustomers.length && (
              <tr>
                <td className="px-4 py-8 text-center text-sm text-slate-500" colSpan={7}>
                  No matching {industryConfig.customerLabelPlural.toLowerCase()}.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </ShellCard>
  );
}


function TechniciansView({ technicians, jobs, onNewTechnician, onEditTechnician }) {
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-slate-950">{industryConfig.technicianLabelPlural}</h2>
          <p className="text-sm text-slate-500">
            Manage field tech contact details, availability, and assigned {industryConfig.jobLabelPlural.toLowerCase()}.
          </p>
        </div>
        <Button variant="blue" onClick={onNewTechnician}>
          <Icon name="plus" size={16} className="mr-2" /> Add {industryConfig.technicianLabel}
        </Button>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        {technicians.map((tech) => {
          const assignedJobs = technicianAssignedJobs(jobs, tech);
          const closeoutStats = technicianCloseoutStats(jobs, tech);

          return (
            <ShellCard key={tech.id} className="p-5">
              <div className="flex items-start justify-between gap-4">
                <div className="flex min-w-0 items-start gap-3">
                  <div className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-slate-950 font-bold text-white">
                    {tech.name
                      .split(" ")
                      .map((name) => name[0])
                      .join("")}
                  </div>
                  <div className="min-w-0">
                    <h3 className="truncate text-base font-bold text-slate-950">
                      {tech.name}
                    </h3>
                    <p className="text-sm text-slate-500">{tech.role}</p>
                    <div className="mt-2 flex flex-wrap gap-2">
                      <Badge tone={tech.availability === "Mon-Fri" ? "green" : "slate"}>
                        {tech.availability}
                      </Badge>
                      <Badge tone="slate">
                        {assignedJobs.length} {assignedJobs.length === 1 ? industryConfig.jobLabel.toLowerCase() : industryConfig.jobLabelPlural.toLowerCase()}
                      </Badge>
                    </div>
                  </div>
                </div>
                <Button variant="secondary" onClick={() => onEditTechnician(tech)}>
                  Edit
                </Button>
              </div>

              <div className="mt-5 grid gap-3 text-sm sm:grid-cols-2">
                <div className="rounded-2xl bg-slate-50 p-4">
                  <div className="text-xs font-bold uppercase tracking-wide text-slate-500">
                    Phone
                  </div>
                  <div className="mt-1 font-semibold text-slate-950">
                    {tech.phone || "—"}
                  </div>
                </div>
                <div className="rounded-2xl bg-slate-50 p-4">
                  <div className="text-xs font-bold uppercase tracking-wide text-slate-500">
                    Email
                  </div>
                  <div className="mt-1 truncate font-semibold text-slate-950">
                    {tech.email || "—"}
                  </div>
                </div>
                <div className="rounded-2xl bg-slate-50 p-4">
                  <div className="text-xs font-bold uppercase tracking-wide text-slate-500">
                    Service Territory
                  </div>
                  <div className="mt-1 font-semibold text-slate-950">
                    {tech.serviceArea || "—"}
                  </div>
                </div>
                <div className="rounded-2xl bg-slate-50 p-4">
                  <div className="text-xs font-bold uppercase tracking-wide text-slate-500">
                    Closeout Score
                  </div>
                  <div className="mt-1 font-semibold text-slate-950">
                    {closeoutStats.score}%
                  </div>
                  <div className="mt-1 text-xs text-slate-500">
                    {closeoutStats.totalItems
                      ? `${closeoutStats.completedItems} of ${closeoutStats.totalItems} items`
                      : "No closeout items"}
                  </div>
                </div>
              </div>

              <div className="mt-5">
                <div className="mb-2 text-xs font-bold uppercase tracking-wide text-slate-500">
                  Assigned {industryConfig.jobLabelPlural}
                </div>
                <div className="space-y-2">
                  {assignedJobs.length ? (
                    assignedJobs.map((job) => (
                      <div
                        key={job.id}
                        className="flex items-center justify-between gap-3 rounded-2xl border border-slate-100 bg-slate-50 px-4 py-3 text-sm"
                      >
                        <div>
                          <div className="font-bold text-slate-950">
                            {job.customer}
                          </div>
                          <div className="text-xs text-slate-500">
                            {job.window} • {job.status}
                          </div>
                        </div>
                        <Badge tone={job.status === "Paid" ? "green" : "slate"}>
                          {job.id}
                        </Badge>
                      </div>
                    ))
                  ) : (
                    <div className="rounded-2xl border border-dashed border-slate-200 p-4 text-sm text-slate-500">
                      No jobs assigned.
                    </div>
                  )}
                </div>
              </div>

              {tech.notes && (
                <p className="mt-5 rounded-2xl bg-blue-50 p-4 text-sm leading-6 text-blue-950">
                  {tech.notes}
                </p>
              )}
            </ShellCard>
          );
        })}
      </div>
    </div>
  );
}


const FORM_SECTION_TITLE_CLASS = "text-xs font-bold uppercase tracking-wide text-slate-500";

function TechnicianFormModal({ technician, onClose, onSave, onDelete, onUploadCertification, onOpenCertification }) {
  const isEditing = Boolean(technician);
  const certificationFileRef = useRef(null);
  const [form, setForm] = useState(() =>
    technician || {
      id: `tech-${Date.now()}`,
      name: "",
      email: "",
      phone: "",
      role: "Service Technician",
      availability: "Mon-Fri",
      serviceArea: "",
      defaultWindow: "9:00-11:00 AM",
      routeStartAddress: "",
      certificationType: "",
      certificationNumber: "",
      certificationExpiresAt: "",
      certificationDocumentName: "",
      certificationDocumentStorageKey: "",
      certificationDocumentMimeType: "",
      certificationDocumentSize: null,
      score: 0,
      notes: "",
    },
  );
  const [isUploadingCertification, setIsUploadingCertification] = useState(false);

  const update = (key, value) =>
    setForm((current) => ({ ...current, [key]: value }));
  const updateMany = (values) => setForm((current) => ({ ...current, ...values }));
  const hasCertificationDocument = Boolean(form.certificationDocumentStorageKey || form.certificationDocumentName);
  const certificationDocumentMeta = [
    form.certificationDocumentMimeType,
    form.certificationDocumentSize ? `${Math.round(Number(form.certificationDocumentSize) / 1024)} KB` : "",
  ].filter(Boolean).join(" • ");

  async function uploadCertificationDocument(file) {
    if (!file || !isEditing || !onUploadCertification) return;

    setIsUploadingCertification(true);
    try {
      const document = await onUploadCertification(form.id, file);
      updateMany(document);
    } finally {
      setIsUploadingCertification(false);
      if (certificationFileRef.current) {
        certificationFileRef.current.value = "";
      }
    }
  }

  return (
    <div
      className="fixed inset-0 z-[60] grid place-items-center bg-slate-950/50 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="modal-scroll-frame max-h-[90vh] w-full max-w-3xl overflow-y-auto rounded-[1.7rem] bg-white shadow-2xl"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex items-start justify-between border-b border-slate-100 p-6">
          <div>
            <Badge tone="slate">
              {isEditing ? `Edit ${industryConfig.technicianLabel}` : `New ${industryConfig.technicianLabel}`}
            </Badge>
            <h2 className="mt-3 text-2xl font-bold text-slate-950">
              {isEditing
                ? `Update ${industryConfig.technicianLabel.toLowerCase()} profile`
                : `Add a ${industryConfig.technicianLabel.toLowerCase()}`}
            </h2>
            <p className="mt-1 text-sm text-slate-500">
              Store contact info, availability, service territory, and closeout notes.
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
            <h3 className={FORM_SECTION_TITLE_CLASS}>{industryConfig.technicianLabel}</h3>
            <div className="mt-3 grid gap-4 sm:grid-cols-2">
              <SettingsField label="Name">
                <SettingsInput
                  value={form.name}
                  onChange={(value) => update("name", value)}
                />
              </SettingsField>
              <SettingsField label="Role">
                <SettingsInput
                  value={form.role}
                  onChange={(value) => update("role", value)}
                />
              </SettingsField>
              <SettingsField label="Email">
                <SettingsInput
                  value={form.email}
                  onChange={(value) => update("email", value)}
                />
              </SettingsField>
              <SettingsField label="Phone">
                <SettingsInput
                  value={form.phone}
                  onChange={(value) => update("phone", value)}
                />
              </SettingsField>
            </div>
          </section>

          <section>
            <h3 className={FORM_SECTION_TITLE_CLASS}>Schedule</h3>
            <div className="mt-3 grid gap-4 sm:grid-cols-2">
              <SettingsField label="Availability">
                <SettingsSelect
                  value={form.availability}
                  onChange={(value) => update("availability", value)}
                  options={[
                    "Mon-Fri",
                    "Mon-Thu",
                    "Tue-Sat",
                    "Sat-Sun",
                    "Weekends only",
                    "On call",
                    "Unavailable",
                  ]}
                />
              </SettingsField>
              <SettingsField label="Service Territory">
                <SettingsSelect
                  value={form.serviceArea}
                  onChange={(value) => update("serviceArea", value)}
                  options={[
                    "Primary Service Territory",
                    "North Territory",
                    "South Territory",
                    "East Territory",
                    "West Territory",
                    "On Call",
                  ]}
                />
              </SettingsField>
            </div>
          </section>

          <details className="rounded-xl border border-slate-200 bg-slate-50/60 px-4 py-3">
            <summary className="cursor-pointer text-sm font-bold text-slate-700">
              More details
            </summary>
            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              <SettingsField label="Default Window">
                <SettingsInput
                  value={form.defaultWindow || ""}
                  onChange={(value) => update("defaultWindow", value)}
                />
              </SettingsField>
              <SettingsField label="Route Start Address">
                <SettingsInput
                  value={form.routeStartAddress || ""}
                  onChange={(value) => update("routeStartAddress", value)}
                />
              </SettingsField>
              {industryConfig.showTechnicianCertification && (
                <>
                  <SettingsField label={industryConfig.certificationTypeLabel}>
                    <SettingsSelect
                      value={form.certificationType || ""}
                      onChange={(value) => update("certificationType", value)}
                      options={[
                        "",
                        "Type I",
                        "Type II",
                        "Type III",
                        "Universal",
                      ]}
                    />
                  </SettingsField>
                  <SettingsField label={industryConfig.certificationNumberLabel}>
                    <SettingsInput
                      value={form.certificationNumber || ""}
                      onChange={(value) => update("certificationNumber", value)}
                    />
                  </SettingsField>
                  <SettingsField label={industryConfig.certificationExpirationLabel}>
                    <SettingsInput
                      type="date"
                      value={form.certificationExpiresAt || ""}
                      onChange={(value) => update("certificationExpiresAt", value)}
                    />
                  </SettingsField>
                </>
              )}
            </div>
          </details>

          {industryConfig.showTechnicianCertification && (
            <section>
              <h3 className={FORM_SECTION_TITLE_CLASS}>{industryConfig.certificationSectionLabel}</h3>
              <div className="mt-3 rounded-2xl border border-slate-200 bg-slate-50/70 p-4">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                  <div>
                    <div className="text-xs font-bold uppercase tracking-wide text-slate-500">
                      {industryConfig.certificationDocumentLabel}
                    </div>
                    <div className="mt-1 text-sm font-semibold text-slate-950">
                      {form.certificationDocumentName || "No certificate document uploaded"}
                    </div>
                    <div className="mt-1 text-xs font-semibold text-slate-500">
                      {certificationDocumentMeta || (isEditing
                        ? `Upload the ${industryConfig.certificationDocumentLabel.toLowerCase()}.`
                        : `Save the ${industryConfig.technicianLabel.toLowerCase()} before uploading a document.`)}
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {hasCertificationDocument && onOpenCertification && (
                      <Button
                        type="button"
                        variant="secondary"
                        onClick={() => onOpenCertification(form)}
                      >
                        <Icon name="file" size={16} />
                        Open
                      </Button>
                    )}
                    <Button
                      type="button"
                      variant="secondary"
                      disabled={!isEditing || isUploadingCertification}
                      onClick={() => certificationFileRef.current?.click()}
                    >
                      <Icon name="plus" size={16} />
                      {isUploadingCertification ? "Uploading" : "Upload Proof"}
                    </Button>
                  </div>
                </div>
                <input
                  ref={certificationFileRef}
                  type="file"
                  className="hidden"
                  accept=".pdf,.jpg,.jpeg,.png,.webp,image/*,application/pdf"
                  onChange={(event) => uploadCertificationDocument(event.target.files?.[0])}
                />
              </div>
            </section>
          )}

          <SettingsField label="Notes">
            <SettingsInput
              value={form.notes}
              onChange={(value) => update("notes", value)}
              multiline
            />
          </SettingsField>
        </div>

        <div className="flex flex-wrap justify-end gap-3 border-t border-slate-100 p-6">
          {isEditing && onDelete && (
            <Button variant="secondary" onClick={onDelete}>
              Delete {industryConfig.technicianLabel}
            </Button>
          )}
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button variant="blue" onClick={() => onSave(form)}>
            <Icon name={isEditing ? "check" : "plus"} size={16} className="mr-2" />
            {isEditing ? "Save Changes" : `Save ${industryConfig.technicianLabel}`}
          </Button>
        </div>
      </div>
    </div>
  );
}


const blankCustomerForm = {
  name: "",
  contactName: "",
  email: "",
  phone: "",
  address: "",
  city: "",
  state: "",
  zip: "",
  plan: "None",
  equipment: "",
  lastVisit: "New",
  balance: "$0",
  rating: "A",
  notes: "",
};

function CustomerFormModal({ customer, mode = "create", onClose, onSave, onDelete }) {
  const [form, setForm] = useState(
    customer ? { ...blankCustomerForm, ...customer } : blankCustomerForm,
  );

  const isEdit = mode === "edit";
  const update = (key, value) =>
    setForm((current) => ({ ...current, [key]: value }));

  const renderCustomerField = (key, label, span = "") => (
    <label key={key} className={span}>
      <div className="mb-1.5 text-xs font-bold uppercase tracking-wide text-slate-500">
        {label}
      </div>

      {key === "notes" ? (
        <textarea
          value={form[key] || ""}
          onChange={(e) => update(key, e.target.value)}
          rows={3}
          className="w-full rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm outline-none focus:border-blue-400 focus:bg-white focus:ring-4 focus:ring-blue-50"
        />
      ) : (
        <input
          value={form[key] || ""}
          onChange={(e) => update(key, e.target.value)}
          className="w-full rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm outline-none focus:border-blue-400 focus:bg-white focus:ring-4 focus:ring-blue-50"
        />
      )}
    </label>
  );

  return (
    <div
      className="fixed inset-0 z-[60] grid place-items-center bg-slate-950/50 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="modal-scroll-frame max-h-[90vh] w-full max-w-3xl overflow-y-auto rounded-[1.7rem] bg-white shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between border-b border-slate-100 p-6">
          <div>
            <Badge tone="slate">{isEdit ? `Edit ${industryConfig.customerLabel}` : `New ${industryConfig.customerLabel}`}</Badge>
            <h2 className="mt-3 text-2xl font-bold text-slate-950">
              {isEdit
                ? `Edit ${industryConfig.customerLabel.toLowerCase()} record`
                : `Add a ${industryConfig.customerLabel.toLowerCase()}`}
            </h2>
            <p className="mt-1 text-sm text-slate-500">
              Store contact info, maintenance plan, equipment, billing status, and notes.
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
            <h3 className={FORM_SECTION_TITLE_CLASS}>{industryConfig.customerLabel}</h3>
            <div className="mt-3 grid gap-4 sm:grid-cols-2">
              {renderCustomerField("name", `${industryConfig.customerLabel} / Company Name`, "sm:col-span-2")}
              {renderCustomerField("contactName", "Primary Contact")}
              {renderCustomerField("email", "Email")}
              {renderCustomerField("phone", "Phone")}
              {renderCustomerField("plan", "Maintenance Plan")}
            </div>
          </section>

          <section>
            <h3 className={FORM_SECTION_TITLE_CLASS}>Service Address</h3>
            <div className="mt-3 grid gap-4 sm:grid-cols-3">
              {renderCustomerField("address", "Street Address", "sm:col-span-3")}
              {renderCustomerField("city", "City")}
              {renderCustomerField("state", "State")}
              {renderCustomerField("zip", "ZIP")}
            </div>
          </section>

          <details className="rounded-xl border border-slate-200 bg-slate-50/60 px-4 py-3">
            <summary className="cursor-pointer text-sm font-bold text-slate-700">
              More details
            </summary>
            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              {renderCustomerField("equipment", "Plumbing System", "sm:col-span-2")}
              {renderCustomerField("balance", "Balance")}
              {renderCustomerField("lastVisit", "Last Visit")}
              {renderCustomerField("rating", "Health Rating")}
              {renderCustomerField("notes", "Notes", "sm:col-span-2")}
            </div>
          </details>
        </div>

        <div className="flex flex-wrap justify-end gap-3 border-t border-slate-100 p-6">
          {isEdit && onDelete && (
            <Button variant="secondary" onClick={onDelete}>
              Delete {industryConfig.customerLabel}
            </Button>
          )}
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button variant="blue" onClick={() => onSave(form)}>
            <Icon name={isEdit ? "check" : "plus"} size={16} className="mr-2" />
            {isEdit ? "Save Changes" : `Save ${industryConfig.customerLabel}`}
          </Button>
        </div>
      </div>
    </div>
  );
}


function QuickBooksCustomerImportModal({
  preview,
  onClose,
  onCommit,
  isImporting = false,
}) {
  const rows = preview?.rows || [];
  const importableIds = rows
    .filter((row) => ["create", "update"].includes(row.action))
    .map((row) => row.quickBooksCustomerId);
  const [selectedIds, setSelectedIds] = useState(() => new Set(importableIds));
  const summary = preview?.summary || {
    total: 0,
    create: 0,
    update: 0,
    possibleDuplicate: 0,
    skip: 0,
  };
  const importableCount = summary.create + summary.update;
  const selectedCount = selectedIds.size;
  const toggleSelected = (id) => {
    setSelectedIds((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };
  const selectAllImportable = () => setSelectedIds(new Set(importableIds));
  const clearSelected = () => setSelectedIds(new Set());

  return (
    <div
      className="fixed inset-0 z-[60] grid place-items-center bg-slate-950/50 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="modal-scroll-frame max-h-[90vh] w-full max-w-5xl overflow-y-auto rounded-[1.7rem] bg-white shadow-2xl"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4 border-b border-slate-100 p-6">
          <div>
            <Badge tone="purple">QuickBooks Preview</Badge>
            <h2 className="mt-3 text-2xl font-bold text-slate-950">
              Pull customers from QuickBooks
            </h2>
            <p className="mt-1 text-sm text-slate-500">
              Review the customer records Valen found before anything is imported.
            </p>
          </div>

          <button
            onClick={onClose}
            className="rounded-2xl border border-slate-200 p-2.5 hover:bg-slate-50"
          >
            <Icon name="x" size={18} />
          </button>
        </div>

        <div className="grid gap-3 border-b border-slate-100 p-6 sm:grid-cols-5">
          {[
            ["Total", summary.total],
            ["New", summary.create],
            ["Updates", summary.update],
            ["Possible Dupes", summary.possibleDuplicate || 0],
            ["Skipped", summary.skip],
          ].map(([label, value]) => (
            <div key={label} className="rounded-2xl border border-slate-100 bg-slate-50 p-4">
              <div className="text-xs font-bold uppercase tracking-wide text-slate-500">
                {label}
              </div>
              <div className="mt-1 text-2xl font-bold text-slate-950">{value}</div>
            </div>
          ))}
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
              <tr>
                <th className="p-4 font-bold">Import</th>
                <th className="p-4 font-bold">Action</th>
                <th className="p-4 font-bold">{industryConfig.customerLabel}</th>
                <th className="p-4 font-bold">Contact</th>
                <th className="p-4 font-bold">Phone</th>
                <th className="p-4 font-bold">Email</th>
                <th className="p-4 font-bold">Address</th>
                <th className="p-4 font-bold">Match</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.quickBooksCustomerId} className="border-t border-slate-100">
                  <td className="p-4">
                    <input
                      type="checkbox"
                      checked={selectedIds.has(row.quickBooksCustomerId)}
                      disabled={!["create", "update"].includes(row.action) || isImporting}
                      onChange={() => toggleSelected(row.quickBooksCustomerId)}
                      className="h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                      aria-label={`Import ${row.name}`}
                    />
                  </td>
                  <td className="p-4">
                    <Badge
                      tone={
                        row.action === "create"
                          ? "green"
                          : row.action === "possible_duplicate"
                            ? "amber"
                            : "blue"
                      }
                    >
                      {row.action === "create"
                        ? "New"
                        : row.action === "possible_duplicate"
                          ? "Review"
                          : "Update"}
                    </Badge>
                  </td>
                  <td className="p-4 font-bold text-slate-950">{row.name}</td>
                  <td className="p-4 text-slate-600">{row.contactName || "—"}</td>
                  <td className="p-4 text-slate-600">{row.phone || "—"}</td>
                  <td className="p-4 text-slate-600">{row.email || "—"}</td>
                  <td className="p-4 text-slate-600">
                    {[row.address, row.city, row.state, row.zip].filter(Boolean).join(", ") || "—"}
                  </td>
                  <td className="p-4 text-slate-600">
                    {row.existingCustomer
                      ? `${row.matchReason}: ${row.existingCustomer.name}`
                      : row.action === "possible_duplicate"
                        ? "Skipped until reviewed"
                        : "—"}
                  </td>
                </tr>
              ))}
              {!rows.length && (
                <tr>
                  <td className="px-4 py-8 text-center text-sm text-slate-500" colSpan={8}>
                    No customers found.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 p-6">
          <p className="max-w-2xl text-xs font-semibold text-slate-500">
            {summary.possibleDuplicate
              ? `${selectedCount} of ${importableCount} selected. ${summary.possibleDuplicate} possible duplicate customer${summary.possibleDuplicate === 1 ? "" : "s"} will be skipped until reviewed manually.`
              : preview?.hasMore
                ? "Showing the first batch of QuickBooks customers."
                : `${selectedCount} of ${importableCount} customer${importableCount === 1 ? "" : "s"} selected for import.`}
          </p>
          <div className="flex flex-wrap gap-3">
            <Button variant="ghost" onClick={clearSelected} disabled={isImporting || selectedCount === 0}>
              Clear
            </Button>
            <Button
              variant="secondary"
              onClick={selectAllImportable}
              disabled={isImporting || selectedCount === importableCount}
            >
              Select All
            </Button>
            <Button variant="secondary" onClick={onClose} disabled={isImporting}>
              Cancel
            </Button>
            <Button
              variant="blue"
              onClick={() => onCommit([...selectedIds])}
              disabled={isImporting || selectedCount === 0}
            >
              <Icon name="check" size={16} className="mr-2" />
              {isImporting ? "Importing" : `Import ${selectedCount}`}
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}


export { CustomersView, TechniciansView, TechnicianFormModal, CustomerFormModal, QuickBooksCustomerImportModal };
