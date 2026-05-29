import { useState } from "react";
import Button from "./ui/Button";
import Badge from "./ui/Badge";
import Icon from "./ui/Icon";
import { industryConfig } from "../config/industry";
import { formatCurrency } from "../utils/currency";
import { addMonthsDateValue, localDateValue } from "../utils/dates";

const timeWindowOptions = Array.from({ length: 14 }, (_, index) => {
  const hour = index + 6;
  const nextHour = hour + 1;
  const formatHour = (value) => {
    const suffix = value >= 12 ? "PM" : "AM";
    const hour12 = value > 12 ? value - 12 : value;
    return `${hour12}:00 ${suffix}`;
  };

  return `${formatHour(hour)}-${formatHour(nextHour)}`;
});

function CreateJobModal({
  onClose,
  onCreate,
  customers,
  technicians = [],
  defaultTech = "Tara Price",
  defaultWindow = "4:00-6:00 PM",
}) {
  const defaultTechnician = technicians.find((technician) => technician.name === defaultTech);
  const [form, setForm] = useState({
    customerId: "",
    customer: "",
    type: "No heat / furnace issue",
    tech: defaultTechnician?.name || defaultTech,
    assignedUserId: defaultTechnician?.userId || "",
    scheduledStart: "",
    scheduledEnd: "",
    window: timeWindowOptions.includes(defaultWindow) ? defaultWindow : "",
    address: "",
    revenue: "",
    notes: "",
    priority: "Urgent",
  });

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

  const findCustomer = (value, allowPartial = false) => {
    const search = value.trim().toLowerCase();
    if (!search) return null;

    return (
      customers.find((item) => item.name.toLowerCase() === search) ||
      (allowPartial
        ? customers.find((item) => item.name.toLowerCase().includes(search))
        : null)
    );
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
      customer: customer?.name || "",
      address: customerAddress || "",
    }));
  };
  const fieldClass =
    "w-full rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-base outline-none focus:border-blue-400 focus:bg-white focus:ring-4 focus:ring-blue-50 sm:text-sm";
  const sectionTitleClass = "text-xs font-bold uppercase tracking-wide text-slate-500";

  return (
    <div
      className="fixed inset-0 z-[60] grid place-items-center bg-slate-950/50 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="max-h-[calc(100dvh-1rem)] w-full max-w-2xl overflow-hidden rounded-[1.3rem] bg-white p-1 shadow-2xl sm:max-h-[90vh] sm:rounded-[1.7rem] sm:p-2"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="modal-scroll-frame max-h-[calc(100dvh-1.5rem)] overflow-y-auto rounded-[1.05rem] bg-white sm:max-h-[calc(90vh-1rem)] sm:rounded-[1.25rem]">
          <div className="flex items-start justify-between gap-4 border-b border-slate-100 p-6">
            <div>
              <Badge tone="slate">New {industryConfig.jobLabel}</Badge>
              <h2 className="mt-3 text-2xl font-bold text-slate-950">
                Create a {industryConfig.jobLabel.toLowerCase()}
              </h2>
              <p className="mt-1 text-sm text-slate-500">
                Create a scheduled {industryConfig.jobLabel.toLowerCase()} and assign it to your pipeline.
              </p>
            </div>
            <button
              onClick={onClose}
              className="shrink-0 rounded-2xl border border-slate-200 p-2.5 hover:bg-slate-50"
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
                  <input
                    list="create-job-customers"
                    value={form.customer}
                    onChange={(e) => updateCustomerText(e.target.value)}
                    onBlur={() => {
                      const customer = findCustomer(form.customer, false);
                      if (customer) selectCustomer(customer.id);
                    }}
                    placeholder={`Search or select a ${industryConfig.customerLabel.toLowerCase()}`}
                    className={fieldClass}
                  />
                  <datalist id="create-job-customers">
                    {customers.map((customer) => (
                      <option key={customer.id} value={customer.name} />
                    ))}
                  </datalist>
                </label>

                <label>
                  <div className="mb-1.5 text-xs font-bold uppercase tracking-wide text-slate-500">
                    Service Address
                  </div>
                  <input
                    value={form.address}
                    onChange={(e) => update("address", e.target.value)}
                    className={fieldClass}
                  />
                </label>
              </div>
            </section>

            <section>
              <h3 className={sectionTitleClass}>Schedule</h3>
              <div className="mt-3 grid gap-4 sm:grid-cols-3">
                <label>
                  <div className="mb-1.5 text-xs font-bold uppercase tracking-wide text-slate-500">
                    Assigned {industryConfig.technicianLabel}
                  </div>
                  <select
                    value={form.assignedUserId || form.tech}
                    onChange={(e) => selectTechnician(e.target.value)}
                    className={fieldClass}
                  >
                    <option value="">Select a {industryConfig.technicianLabel.toLowerCase()}</option>
                    {technicians.map((technician) => (
                      <option key={technician.id} value={technician.userId || technician.name}>
                        {technician.name} • {technician.availability}
                      </option>
                    ))}
                  </select>
                </label>

                <label>
                  <div className="mb-1.5 text-xs font-bold uppercase tracking-wide text-slate-500">
                    Start Date
                  </div>
                  <input
                    type="date"
                    value={form.scheduledStart}
                    min={localDateValue()}
                    max={addMonthsDateValue(6)}
                    onChange={(e) =>
                      setForm((current) => ({
                        ...current,
                        scheduledStart: e.target.value,
                        scheduledEnd:
                          current.scheduledEnd && current.scheduledEnd >= e.target.value
                            ? current.scheduledEnd
                            : e.target.value,
                      }))
                    }
                    className={`${fieldClass} native-date-input`}
                  />
                </label>

                <label>
                  <div className="mb-1.5 text-xs font-bold uppercase tracking-wide text-slate-500">
                    Time Window
                  </div>
                  <select
                    value={form.window}
                    onChange={(e) => update("window", e.target.value)}
                    className={fieldClass}
                  >
                    <option value="">Select a time window</option>
                    {timeWindowOptions.map((window) => (
                      <option key={window} value={window}>
                        {window}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
            </section>

            <section>
              <h3 className={sectionTitleClass}>Work</h3>
              <div className="mt-3 grid gap-4 sm:grid-cols-2">
                <label>
                  <div className="mb-1.5 text-xs font-bold uppercase tracking-wide text-slate-500">
                    Issue / {industryConfig.jobLabel} Type
                  </div>
                  <input
                    value={form.type}
                    onChange={(e) => update("type", e.target.value)}
                    className={fieldClass}
                  />
                </label>

                <label>
                  <div className="mb-1.5 text-xs font-bold uppercase tracking-wide text-slate-500">
                    Estimated Revenue
                  </div>
                  <input
                    value={form.revenue}
                    onChange={(e) => update("revenue", e.target.value)}
                    onBlur={() => update("revenue", formatCurrency(form.revenue))}
                    placeholder="$0.00"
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
                    placeholder={`Add ${industryConfig.jobLabel.toLowerCase()} notes for the team`}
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
                    End Date
                  </div>
                  <input
                    type="date"
                    value={form.scheduledEnd}
                    min={form.scheduledStart || localDateValue()}
                    max={addMonthsDateValue(6)}
                    onChange={(e) => update("scheduledEnd", e.target.value)}
                    className={`${fieldClass} native-date-input`}
                  />
                </label>

                <label>
                  <div className="mb-1.5 text-xs font-bold uppercase tracking-wide text-slate-500">
                    Priority
                  </div>
                  <select
                    value={form.priority}
                    onChange={(e) => update("priority", e.target.value)}
                    className={fieldClass}
                  >
                    <option>Normal</option>
                    <option>Urgent</option>
                    <option>Commercial</option>
                    <option>Maintenance</option>
                  </select>
                </label>
              </div>
            </details>
          </div>

          <div className="flex flex-wrap justify-end gap-3 border-t border-slate-100 p-6">
            <Button variant="secondary" onClick={onClose}>
              Cancel
            </Button>
            <Button variant="blue" onClick={() => onCreate(form)}>
              <Icon name="plus" size={16} className="mr-2" /> Save {industryConfig.jobLabel}
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}

export default CreateJobModal;
