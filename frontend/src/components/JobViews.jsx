import { useState } from "react";
import Button from "./ui/Button";
import Icon from "./ui/Icon";
import Badge from "./ui/Badge";
import { classNames } from "./ui/classNames";
import { industryConfig } from "../config/industry";
import { currencyNumber, formatCurrency } from "../utils/currency";
import { addMonthsDateValue, calendarDateFromValue, localDateValue } from "../utils/dates";
import { invoiceAmountValue } from "../utils/invoices";
import {
  formatScheduleRange,
  jobOverlapsDate,
  jobOverlapsRange,
  scheduleEndValue,
  scheduleStartValue,
} from "../utils/jobs";
import { normalizeText, uniqueSortedValues } from "../utils/text";
import ShellCard from "./ui/ShellCard";
import { SettingsField, SettingsInput } from "./ui/SettingsFields";
import ResizableSplit from "./ui/ResizableSplit";
const statusColumns = [
  "New Request",
  "Scheduled",
  "Dispatched",
  "In Progress",
  "Needs Review",
  "Ready to Invoice",
];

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

const jobCalendarTones = [
  "calendar-event calendar-event-sky",
  "calendar-event calendar-event-sage",
  "calendar-event calendar-event-bronze",
  "calendar-event calendar-event-violet",
  "calendar-event calendar-event-rose",
  "calendar-event calendar-event-cyan",
  "calendar-event calendar-event-slate",
];
const jobCalendarTone = (job) => {
  const value = String(job?.dbId || job?.id || "");
  const hash = [...value].reduce((sum, char) => sum + char.charCodeAt(0), 0);
  return jobCalendarTones[hash % jobCalendarTones.length];
};
const calendarDragMimeType = "application/x-valen-job-calendar";
const parseCalendarDragData = (event) => {
  const rawValue =
    event.dataTransfer.getData(calendarDragMimeType) ||
    event.dataTransfer.getData("text/plain");
  if (!rawValue) return null;

  try {
    const parsed = JSON.parse(rawValue);
    return parsed?.jobId ? parsed : { jobId: rawValue, action: "move" };
  } catch {
    return { jobId: rawValue, action: "move" };
  }
};
const addDaysValue = (dateValue, amount) => {
  const date = calendarDateFromValue(dateValue);
  if (!date) return dateValue;
  date.setDate(date.getDate() + amount);
  return localDateValue(date);
};
const calendarDaySpan = (startValue, endValue) => {
  const start = calendarDateFromValue(startValue);
  const end = calendarDateFromValue(endValue);
  if (!start || !end) return 0;
  return Math.max(0, Math.round((end.getTime() - start.getTime()) / 86400000));
};
const invoiceMatchesJob = (invoice, job) => {
  const invoiceSourceJobId = normalizeText(invoice.sourceJobId);
  const jobIds = [job.dbId, job.publicId, job.id].map(normalizeText).filter(Boolean);

  if (invoiceSourceJobId && jobIds.includes(invoiceSourceJobId)) return true;

  const invoiceText = normalizeText([invoice.note, invoice.notes, invoice.workDone].filter(Boolean).join(" "));
  if (jobIds.some((id) => invoiceText.includes(id))) return true;

  return false;
};
const invoiceIsPaid = (invoice) =>
  normalizeText(invoice?.status) === "paid" ||
  normalizeText(invoice?.paymentStatus) === "paid";
const jobCountLabel = (count) =>
  `${count} ${count === 1 ? industryConfig.jobLabel.toLowerCase() : industryConfig.jobLabelPlural.toLowerCase()}`;
function JobCard({
  job,
  onOpen,
  compact = false,
  draggable = false,
  onDragStart,
  onDragEnd,
}) {
  const tone =
    job.status === "Ready to Invoice"
      ? "green"
      : job.status === "Needs Review"
        ? "amber"
        : "slate";
  return (
    <button
      onClick={() => onOpen(job)}
      draggable={draggable}
      onDragStart={(event) => onDragStart?.(event, job)}
      onDragEnd={onDragEnd}
      className="w-full overflow-hidden rounded-xl border border-slate-200 bg-white p-4 text-left transition hover:border-slate-300 hover:bg-slate-50"
    >
      <div className="flex min-w-0 items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <div className="truncate text-sm font-bold text-slate-950">
            {job.customer}
          </div>
          <div className="mt-1 truncate text-xs text-slate-500">
            {job.id} • {job.type}
          </div>
        </div>
        <span className="shrink-0">
          <Badge tone={tone}>{job.status}</Badge>
        </span>
      </div>
      <div className="mt-4 grid gap-2 text-sm text-slate-600">
        <div className="flex min-w-0 items-center gap-2">
          <Icon name="calendar" size={15} className="shrink-0 text-slate-400" />{" "}
          <span className="min-w-0 break-words">{formatScheduleRange(job)}</span>
        </div>
        <div className="flex min-w-0 items-center gap-2">
          <Icon name="clock" size={15} className="shrink-0 text-slate-400" />{" "}
          <span className="min-w-0 break-words">{job.window}</span>
        </div>
        <div className="flex min-w-0 items-center gap-2">
          <Icon name="user" size={15} className="shrink-0 text-slate-400" />{" "}
          <span className="min-w-0 break-words">
            {compact ? job.tech.split(" ")[0] : job.tech}
          </span>
        </div>
        {!compact && (
          <div className="flex min-w-0 items-start gap-2">
            <Icon name="map" size={15} className="mt-0.5 shrink-0 text-slate-400" />{" "}
            <span className="min-w-0 break-words">{job.address}</span>
          </div>
        )}
      </div>
      <div className="mt-4 flex items-center justify-between">
        <span className="text-sm font-bold text-slate-950">
          {formatCurrency(job.revenue)}
        </span>
        {job.missing.length > 0 ? (
          <Badge tone="amber">{job.missing.length} missing</Badge>
        ) : (
          <Badge tone="green">Clean</Badge>
        )}
      </div>
    </button>
  );
}


function JobsView({ jobs, onOpen, onNewJob, onMoveJob }) {
  const [draggingJobId, setDraggingJobId] = useState("");
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [filters, setFilters] = useState({
    search: "",
    status: "",
    type: "",
    tech: "",
  });
  const activeJobs = jobs.filter((job) => job.status !== "Paid");
  const typeOptions = uniqueSortedValues(activeJobs, "type");
  const techOptions = uniqueSortedValues(activeJobs, "tech");
  const statusCounts = Object.fromEntries(
    statusColumns.map((status) => [
      status,
      activeJobs.filter((job) => job.status === status).length,
    ]),
  );
  const visibleStatusColumns = filters.status
    ? statusColumns.filter((status) => status === filters.status)
    : statusColumns;
  const filteredActiveJobs = activeJobs.filter((job) => {
    const search = normalizeText(filters.search);
    const searchableText = normalizeText(
      [
        job.id,
        job.publicId,
        job.customer,
        job.customerName,
        job.type,
        job.status,
        job.tech,
        job.address,
        job.window,
      ].filter(Boolean).join(" "),
    );

    return (
      (!search || searchableText.includes(search)) &&
      (!filters.status || job.status === filters.status) &&
      (!filters.type || job.type === filters.type) &&
      (!filters.tech || job.tech === filters.tech)
    );
  });
  const hasActiveFilters = Object.values(filters).some(Boolean);
  const activeAdvancedFilterCount = [filters.type, filters.tech].filter(Boolean).length;
  const hasAdvancedFilters = Boolean(filters.type || filters.tech);
  const updateFilter = (key, value) =>
    setFilters((current) => ({ ...current, [key]: value }));
  const clearFilters = () =>
    setFilters({
      search: "",
      status: "",
      type: "",
      tech: "",
    });

  const startDrag = (event, job) => {
    setDraggingJobId(job.id);
    event.dataTransfer.effectAllowed = "move";
    event.dataTransfer.setData("text/plain", job.id);
  };

  const dropJob = (event, status) => {
    event.preventDefault();
    const jobId = event.dataTransfer.getData("text/plain");
    const job = activeJobs.find((item) => item.id === jobId);

    setDraggingJobId("");

    if (job) {
      onMoveJob(job, status);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <h2 className="text-lg font-bold leading-tight text-slate-950">
            Service Pipeline
          </h2>
          <p className="mt-1 text-sm leading-5 text-slate-500">
            A simple visual workflow from new request to paid.
          </p>
        </div>
      </div>
      <div className="grid gap-3 rounded-xl border border-slate-200/80 bg-white p-3 xl:grid-cols-[minmax(18rem,1fr)_minmax(0,auto)_auto] xl:items-center">
        <label className="relative block">
          <Icon
            name="search"
            size={16}
            className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400"
          />
          <input
            type="search"
            value={filters.search}
            onChange={(event) => updateFilter("search", event.target.value)}
            placeholder={`Search ${industryConfig.customerLabel.toLowerCase()}, ${industryConfig.technicianLabel.toLowerCase()}, ${industryConfig.jobLabel.toLowerCase()}, address`}
            className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 pl-10 pr-3 text-sm font-medium text-slate-800 outline-none transition focus:border-blue-300 focus:bg-white focus:ring-2 focus:ring-blue-100"
          />
        </label>
        <div className="flex min-w-0 flex-wrap gap-2">
          <button
            type="button"
            onClick={() => updateFilter("status", "")}
            className={classNames(
              "inline-flex items-center rounded-full border px-3 py-1.5 text-xs font-semibold transition",
              filters.status
                ? "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                : "border-slate-300 bg-slate-100 text-slate-800",
            )}
          >
            All
            <span className="ml-1.5 text-[11px] text-current opacity-70">
              {activeJobs.length}
            </span>
          </button>
          {statusColumns.map((status) => (
            <button
              key={status}
              type="button"
              onClick={() => updateFilter("status", filters.status === status ? "" : status)}
              className={classNames(
                "inline-flex items-center rounded-full border px-3 py-1.5 text-xs font-semibold transition",
                filters.status === status
                  ? "border-slate-300 bg-slate-100 text-slate-800"
                  : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50",
              )}
              aria-pressed={filters.status === status}
            >
              {status}
              <span className="ml-1.5 text-[11px] text-current opacity-70">
                {statusCounts[status] || 0}
              </span>
            </button>
          ))}
        </div>
        <div className="flex w-full gap-2 xl:w-auto xl:justify-end">
          <Button
            variant="secondary"
            onClick={() => setFiltersOpen((current) => !current)}
            aria-expanded={filtersOpen}
            className={classNames(
              "flex-1 xl:flex-none",
              (filtersOpen || hasAdvancedFilters) && "ring-slate-300 text-slate-900",
            )}
          >
            <Icon name="filter" size={16} className="mr-2" /> Advanced
            {hasAdvancedFilters && (
              <span className="ml-2 rounded-full bg-slate-100 px-2 py-0.5 text-xs text-slate-700">
                {activeAdvancedFilterCount}
              </span>
            )}
          </Button>
          <Button variant="blue" onClick={onNewJob} className="flex-1 xl:flex-none">
            <Icon name="plus" size={16} className="mr-2" /> Create {industryConfig.jobLabel}
          </Button>
        </div>
      </div>
      {filtersOpen && (
        <div className="grid gap-3 rounded-xl border border-slate-200 bg-white p-3 sm:grid-cols-2 xl:grid-cols-[12rem_12rem_auto] xl:items-end">
          <label className="block">
            <span className="mb-1 block text-xs font-bold uppercase tracking-wide text-slate-400">
              Type
            </span>
            <select
              value={filters.type}
              onChange={(event) => updateFilter("type", event.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-sm outline-none focus:border-blue-400 focus:bg-white focus:ring-4 focus:ring-blue-50"
            >
              <option value="">All types</option>
              {typeOptions.map((type) => (
                <option key={type} value={type}>
                  {type}
                </option>
              ))}
            </select>
          </label>
          <label className="block">
            <span className="mb-1 block text-xs font-bold uppercase tracking-wide text-slate-400">
              {industryConfig.technicianLabel}
            </span>
            <select
              value={filters.tech}
              onChange={(event) => updateFilter("tech", event.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-sm outline-none focus:border-blue-400 focus:bg-white focus:ring-4 focus:ring-blue-50"
            >
              <option value="">All {industryConfig.technicianLabelPlural.toLowerCase()}</option>
              {techOptions.map((tech) => (
                <option key={tech} value={tech}>
                  {tech}
                </option>
              ))}
            </select>
          </label>
          <div className="flex items-end">
            <Button
              variant="secondary"
              onClick={clearFilters}
              disabled={!hasActiveFilters}
              className="w-full"
            >
              Clear
            </Button>
          </div>
        </div>
      )}
      <div className="grid grid-cols-1 gap-4 pt-1 pb-3 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-6">
        {visibleStatusColumns.map((col) => (
          <div
            key={col}
            onDragOver={(event) => {
              event.preventDefault();
              event.dataTransfer.dropEffect = "move";
            }}
            onDrop={(event) => dropJob(event, col)}
            className={classNames(
              "service-pipeline-column min-h-64 rounded-xl border border-slate-200/70 bg-slate-100/80 p-3 transition",
              draggingJobId && "service-pipeline-column-dragging border-slate-300 bg-white",
            )}
          >
            <div className="mb-3 flex items-center justify-between px-1">
              <h3 className="text-sm font-bold text-slate-700">{col}</h3>
              <span className="rounded-full border border-slate-200 bg-white px-2 py-1 text-xs font-bold text-slate-500">
                {filteredActiveJobs.filter((j) => j.status === col).length}
              </span>
            </div>
            <div className="space-y-3">
              {filteredActiveJobs
                .filter((j) => j.status === col)
                .map((job) => (
                  <JobCard
                    key={job.id}
                    job={job}
                    onOpen={onOpen}
                    compact
                    draggable
                    onDragStart={startDrag}
                    onDragEnd={() => setDraggingJobId("")}
                  />
                ))}
              {filteredActiveJobs.filter((j) => j.status === col).length === 0 && (
                <div className="rounded-xl border border-dashed border-slate-200/80 bg-white/50 px-4 py-5 text-center text-xs text-slate-400">
                  {hasActiveFilters ? "No matches" : "Drop here"}
                </div>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}


function FocusedJobsView({ title, description, jobs, onOpen, onOpenInvoiceDraft, onBack }) {
  const totalRevenue = jobs.reduce(
    (sum, job) => sum + currencyNumber(job.revenue),
    0,
  );

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-slate-950">{title}</h2>
          <p className="mt-1 max-w-2xl text-sm leading-5 text-slate-500">
            {description}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Badge tone="slate">{jobCountLabel(jobs.length)}</Badge>
          <Badge tone="green">{formatCurrency(totalRevenue)}</Badge>
          <Button variant="secondary" onClick={onBack}>
            Back to Dashboard
          </Button>
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {jobs.map((job) => (
          <JobCard
            key={job.id}
            job={job}
            onOpen={
              job.status === "Ready to Invoice"
                ? onOpenInvoiceDraft
                : onOpen
            }
          />
        ))}
        {!jobs.length && (
          <ShellCard className="px-5 py-7 text-center text-sm text-slate-500 md:col-span-2 xl:col-span-3">
            No {industryConfig.jobLabelPlural.toLowerCase()} match this view.
          </ShellCard>
        )}
      </div>
    </div>
  );
}

function JobsCalendarView({
  jobs,
  technicians = [],
  onOpen,
  onNewJob,
  onScheduleJob,
}) {
  const todayValue = localDateValue();
  const maxDateValue = addMonthsDateValue(6);
  const [monthDate, setMonthDate] = useState(() => {
    const today = new Date();
    return new Date(today.getFullYear(), today.getMonth(), 1);
  });
  const [selectedDate, setSelectedDate] = useState(todayValue);
  const [calendarDrag, setCalendarDrag] = useState(null);
  const [draft, setDraft] = useState({
    jobId: "",
    scheduledStart: todayValue,
    scheduledEnd: todayValue,
    window: "",
    assignedUserId: "",
    tech: "",
  });
  const activeJobs = jobs.filter((job) => job.status !== "Paid");
  const unscheduledJobs = activeJobs.filter((job) => !scheduleStartValue(job));
  const scheduledJobs = activeJobs.filter((job) => scheduleStartValue(job));
  const monthStart = new Date(monthDate.getFullYear(), monthDate.getMonth(), 1);
  const gridStart = new Date(monthStart);
  gridStart.setDate(monthStart.getDate() - monthStart.getDay());
  const days = Array.from({ length: 42 }, (_, index) => {
    const date = new Date(gridStart);
    date.setDate(gridStart.getDate() + index);
    return date;
  });
  const weeks = Array.from({ length: 6 }, (_, index) =>
    days.slice(index * 7, index * 7 + 7),
  );
  const selectedDateJobs = scheduledJobs.filter((job) =>
    jobOverlapsDate(job, selectedDate),
  );
  const selectedMonthLabel = monthDate.toLocaleDateString(undefined, {
    month: "long",
    year: "numeric",
  });
  const canGoPrevious =
    monthDate.getFullYear() > new Date().getFullYear() ||
    monthDate.getMonth() > new Date().getMonth();
  const canGoNext = localDateValue(monthDate) < maxDateValue;

  const selectDraftJob = (jobId) => {
    const job = activeJobs.find((item) => item.id === jobId);
    const technician = technicians.find(
      (item) =>
        item.userId === job?.assignedUserId ||
        normalizeText(item.name) === normalizeText(job?.tech),
    );

    setDraft({
      jobId,
      scheduledStart: scheduleStartValue(job) || selectedDate,
      scheduledEnd: scheduleEndValue(job) || selectedDate,
      window: job?.window || "",
      assignedUserId: technician?.userId || job?.assignedUserId || "",
      tech: technician?.name || job?.tech || "",
    });
  };

  const selectTechnician = (value) => {
    const technician = technicians.find(
      (item) => (item.userId || item.name) === value,
    );
    setDraft((current) => ({
      ...current,
      assignedUserId: technician?.userId || "",
      tech: technician?.name || "",
    }));
  };

  const moveMonth = (amount) => {
    setMonthDate((current) => {
      const next = new Date(current);
      next.setMonth(current.getMonth() + amount);
      return next;
    });
  };

  const scheduleDraft = () => {
    const job = activeJobs.find((item) => item.id === draft.jobId);
    if (!job) return;

    const start = draft.scheduledStart || selectedDate;
    const end =
      draft.scheduledEnd && draft.scheduledEnd >= start
        ? draft.scheduledEnd
        : start;

    onScheduleJob(job, {
      scheduledStart: start,
      scheduledEnd: end,
      window: draft.window,
      assignedUserId: draft.assignedUserId,
      tech: draft.tech,
    });
  };

  const beginCalendarDrag = (event, job, action = "move") => {
    const payload = JSON.stringify({ jobId: job.id, action });
    event.dataTransfer.setData(calendarDragMimeType, payload);
    event.dataTransfer.setData("text/plain", payload);
    event.dataTransfer.effectAllowed = action === "move" ? "move" : "copyMove";
    setCalendarDrag({ jobId: job.id, action });
  };

  const finishCalendarDrag = () => {
    setCalendarDrag(null);
  };

  const scheduleJobOnCalendar = (job, scheduledStart, scheduledEnd) => {
    const technician = technicians.find(
      (item) =>
        item.userId === job?.assignedUserId ||
        normalizeText(item.name) === normalizeText(job?.tech),
    );
    const requestedStart = scheduledStart || selectedDate;
    const nextStart =
      requestedStart < todayValue
        ? todayValue
        : requestedStart > maxDateValue
          ? maxDateValue
          : requestedStart;
    const requestedEnd = scheduledEnd && scheduledEnd >= nextStart ? scheduledEnd : nextStart;
    const nextEnd = requestedEnd > maxDateValue ? maxDateValue : requestedEnd;

    setSelectedDate(nextStart);
    setDraft({
      jobId: job.id,
      scheduledStart: nextStart,
      scheduledEnd: nextEnd,
      window: job?.window || "",
      assignedUserId: technician?.userId || job?.assignedUserId || "",
      tech: technician?.name || job?.tech || "",
    });
    onScheduleJob(job, {
      scheduledStart: nextStart,
      scheduledEnd: nextEnd,
      window: job?.window || "",
      assignedUserId: technician?.userId || job?.assignedUserId || "",
      tech: technician?.name || job?.tech || "",
    });
  };

  const dropJobOnDate = (event, dateValue) => {
    const dragData = parseCalendarDragData(event);
    if (!dragData?.jobId) return;
    const job = activeJobs.find((item) => item.id === dragData.jobId);
    if (!job) return;

    event.preventDefault();
    event.stopPropagation();
    const currentStart = scheduleStartValue(job) || dateValue;
    const currentEnd = scheduleEndValue(job) || currentStart;

    if (dragData.action === "resize-start") {
      scheduleJobOnCalendar(job, dateValue, currentEnd >= dateValue ? currentEnd : dateValue);
      return;
    }

    if (dragData.action === "resize-end") {
      scheduleJobOnCalendar(job, currentStart <= dateValue ? currentStart : dateValue, dateValue);
      return;
    }

    scheduleJobOnCalendar(job, dateValue, addDaysValue(dateValue, calendarDaySpan(currentStart, currentEnd)));
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-slate-950">{industryConfig.jobLabelPlural} Calendar</h2>
          <p className="mt-1 text-sm leading-5 text-slate-500">
            Schedule active {industryConfig.jobLabelPlural.toLowerCase()} up to six months out, including multi-day {industryConfig.jobLabelPlural.toLowerCase()}.
          </p>
        </div>
        <Button variant="blue" onClick={onNewJob}>
          <Icon name="plus" size={16} className="mr-2" /> Create {industryConfig.jobLabel}
        </Button>
      </div>

      <ResizableSplit
        storageKey="jobs-calendar-panel-width"
        defaultLeft={61}
        minLeft={42}
        maxLeft={76}
        left={(
          <ShellCard className="overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 p-5">
            <div>
              <h3 className="text-base font-bold text-slate-950">
                {selectedMonthLabel}
              </h3>
              <p className="text-sm text-slate-500">
                {scheduledJobs.length} scheduled • {unscheduledJobs.length} unscheduled
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => moveMonth(-1)}
                disabled={!canGoPrevious}
                className="grid h-10 w-10 place-items-center rounded-2xl border border-slate-200 bg-white text-slate-600 disabled:opacity-40"
                title="Previous month"
              >
                <Icon name="chevron" size={16} className="rotate-180" />
              </button>
              <button
                type="button"
                onClick={() => moveMonth(1)}
                disabled={!canGoNext}
                className="grid h-10 w-10 place-items-center rounded-2xl border border-slate-200 bg-white text-slate-600 disabled:opacity-40"
                title="Next month"
              >
                <Icon name="chevron" size={16} />
              </button>
            </div>
          </div>
          <div className="grid grid-cols-7 border-b border-slate-100 bg-slate-50 text-center text-xs font-bold uppercase tracking-wide text-slate-500">
            {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((day) => (
              <div key={day} className="p-3">{day}</div>
            ))}
          </div>
          <div>
            {weeks.map((week, weekIndex) => {
              const weekStartValue = localDateValue(week[0]);
              const weekEndValue = localDateValue(week[6]);
              const weekJobs = scheduledJobs.filter((job) =>
                jobOverlapsRange(job, weekStartValue, weekEndValue),
              );
              const weekRowHeight = `${Math.max(10, 3 + weekJobs.length * 1.75)}rem`;

              return (
                <div
                  key={weekStartValue}
                  className="relative border-b border-slate-100"
                  style={{ minHeight: weekRowHeight }}
                >
                  <div
                    className="grid h-full grid-cols-7"
                    style={{ minHeight: weekRowHeight }}
                  >
                    {week.map((day) => {
                      const dateValue = localDateValue(day);
                      const isCurrentMonth = day.getMonth() === monthDate.getMonth();
                      const isSelected = dateValue === selectedDate;
                      const isAvailable = dateValue >= todayValue && dateValue <= maxDateValue;

                      return (
                        <button
                          key={dateValue}
                          type="button"
                          onDragOver={(event) => {
                            if (!isAvailable) return;
                            event.preventDefault();
                            event.dataTransfer.dropEffect = "move";
                          }}
                          onDrop={(event) => {
                            if (isAvailable) dropJobOnDate(event, dateValue);
                          }}
                          onClick={() => {
                            if (isAvailable) {
                              setSelectedDate(dateValue);
                              setDraft((current) => ({
                                ...current,
                                scheduledStart: dateValue,
                                scheduledEnd: dateValue,
                              }));
                            }
                          }}
                          disabled={!isAvailable}
                          className={classNames(
                            "flex items-start border-r border-slate-100 p-2 text-left transition",
                            isCurrentMonth ? "bg-white" : "bg-slate-50 text-slate-400",
                            isSelected && "bg-blue-50 ring-2 ring-inset ring-blue-300",
                            calendarDrag && isAvailable && "bg-blue-50/60",
                            !isAvailable && "cursor-not-allowed opacity-50",
                          )}
                        >
                          <span className="text-xs font-bold">{day.getDate()}</span>
                        </button>
                      );
                    })}
                  </div>
                  <div className="pointer-events-none absolute inset-x-0 bottom-2 top-7">
                    <div
                      className="grid grid-cols-7 gap-y-1"
                      style={{
                        gridTemplateRows: `repeat(${Math.max(weekJobs.length, 1)}, minmax(1.625rem, auto))`,
                      }}
                    >
                    {weekJobs.map((job, lane) => {
                      const startIndex = Math.max(
                        0,
                        week.findIndex((day) => localDateValue(day) >= scheduleStartValue(job)),
                      );
                      const endIndex = week.reduce(
                        (last, day, index) =>
                          localDateValue(day) <= scheduleEndValue(job) ? index : last,
                        0,
                      );
                      const startsBeforeWeek = scheduleStartValue(job) < weekStartValue;
                      const endsAfterWeek = scheduleEndValue(job) > weekEndValue;

                      return (
                        <button
                          key={`${job.id}-${weekIndex}`}
                          type="button"
                          draggable
                          onDragStart={(event) => beginCalendarDrag(event, job)}
                          onDragEnd={finishCalendarDrag}
                          onClick={() => onOpen(job)}
                          title={`${job.id} • ${job.customer}`}
                          className={classNames(
                            "pointer-events-auto relative mx-2 flex h-7 cursor-grab items-center overflow-hidden px-2 py-1 text-left text-xs font-semibold shadow-sm transition hover:-translate-y-0.5 hover:brightness-110 active:cursor-grabbing",
                            startsBeforeWeek ? "rounded-l-sm" : "rounded-l-lg",
                            endsAfterWeek ? "rounded-r-sm" : "rounded-r-lg",
                            calendarDrag?.jobId === job.id && "opacity-70 ring-2 ring-blue-300",
                            jobCalendarTone(job),
                          )}
                          style={{
                            gridColumn: `${startIndex + 1} / ${endIndex + 2}`,
                            gridRow: lane + 1,
                          }}
                        >
                          {!startsBeforeWeek && (
                            <span
                              aria-label="Resize schedule start"
                              draggable
                              onClick={(event) => event.stopPropagation()}
                              onDragStart={(event) => {
                                event.stopPropagation();
                                beginCalendarDrag(event, job, "resize-start");
                              }}
                              onDragEnd={finishCalendarDrag}
                              className="absolute inset-y-0 left-0 w-3 cursor-ew-resize rounded-l-lg border-l-2 border-current/25 bg-current/10 opacity-50 transition hover:opacity-100"
                            />
                          )}
                          <span className="min-w-0 truncate px-1">{job.customer}</span>
                          {!endsAfterWeek && (
                            <span
                              aria-label="Resize schedule end"
                              draggable
                              onClick={(event) => event.stopPropagation()}
                              onDragStart={(event) => {
                                event.stopPropagation();
                                beginCalendarDrag(event, job, "resize-end");
                              }}
                              onDragEnd={finishCalendarDrag}
                              className="absolute inset-y-0 right-0 w-3 cursor-ew-resize rounded-r-lg border-r-2 border-current/25 bg-current/10 opacity-50 transition hover:opacity-100"
                            />
                          )}
                        </button>
                      );
                    })}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
          </ShellCard>
        )}
        right={(
        <div className="space-y-5">
          <ShellCard className="p-5">
            <h3 className="text-base font-bold text-slate-950">
              Schedule a {industryConfig.jobLabel}
            </h3>
            <div className="mt-4 grid gap-3">
              <SettingsField label={industryConfig.jobLabel}>
                <select
                  value={draft.jobId}
                  onChange={(event) => selectDraftJob(event.target.value)}
                  className="w-full rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-base outline-none focus:border-blue-400 focus:bg-white focus:ring-4 focus:ring-blue-50 sm:text-sm"
                >
                  <option value="">Select a {industryConfig.jobLabel.toLowerCase()}</option>
                  {activeJobs.map((job) => (
                    <option key={job.id} value={job.id}>
                      {job.id} • {job.customer}
                    </option>
                  ))}
                </select>
              </SettingsField>
              <div className="grid gap-3 sm:grid-cols-2">
                <SettingsField label="Start Date">
                  <SettingsInput
                    type="date"
                    value={draft.scheduledStart}
                    min={todayValue}
                    max={maxDateValue}
                    onChange={(value) =>
                      setDraft((current) => ({
                        ...current,
                        scheduledStart: value,
                        scheduledEnd:
                          current.scheduledEnd && current.scheduledEnd >= value
                            ? current.scheduledEnd
                            : value,
                      }))
                    }
                  />
                </SettingsField>
                <SettingsField label="End Date">
                  <SettingsInput
                    type="date"
                    value={draft.scheduledEnd}
                    min={draft.scheduledStart || todayValue}
                    max={maxDateValue}
                    onChange={(value) =>
                      setDraft((current) => ({ ...current, scheduledEnd: value }))
                    }
                  />
                </SettingsField>
              </div>
              <SettingsField label="Time Window">
                <select
                  value={draft.window}
                  onChange={(event) =>
                    setDraft((current) => ({
                      ...current,
                      window: event.target.value,
                    }))
                  }
                  className="w-full rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-base outline-none focus:border-blue-400 focus:bg-white focus:ring-4 focus:ring-blue-50 sm:text-sm"
                >
                  <option value="">Select a time window</option>
                  {timeWindowOptions.map((window) => (
                    <option key={window} value={window}>
                      {window}
                    </option>
                  ))}
                </select>
              </SettingsField>
              <SettingsField label={`Assigned ${industryConfig.technicianLabel}`}>
                <select
                  value={draft.assignedUserId || draft.tech}
                  onChange={(event) => selectTechnician(event.target.value)}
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
              <Button
                variant="blue"
                onClick={scheduleDraft}
                disabled={!draft.jobId || !draft.scheduledStart}
              >
                <Icon name="calendar" size={16} className="mr-2" /> Save Schedule
              </Button>
            </div>
          </ShellCard>

          <ShellCard className="p-5">
            <h3 className="text-base font-bold text-slate-950">
              {selectedDate}
            </h3>
            <div className="mt-4 space-y-3">
              {selectedDateJobs.map((job) => (
                <JobCard key={job.id} job={job} onOpen={onOpen} compact />
              ))}
              {!selectedDateJobs.length && (
                <div className="rounded-xl border border-slate-100 bg-slate-50/60 px-4 py-5 text-sm text-slate-500">
                  No {industryConfig.jobLabelPlural.toLowerCase()} scheduled.
                </div>
              )}
            </div>
          </ShellCard>

          <ShellCard className="p-5">
            <h3 className="text-base font-bold text-slate-950">
              Unscheduled {industryConfig.jobLabelPlural}
            </h3>
            <div className="mt-4 space-y-3">
              {unscheduledJobs.slice(0, 5).map((job) => (
                <button
                  key={job.id}
                  type="button"
                  draggable
                  onDragStart={(event) => beginCalendarDrag(event, job)}
                  onDragEnd={finishCalendarDrag}
                  onClick={() => onOpen(job)}
                  className="w-full cursor-grab rounded-[1.1rem] border border-slate-200 bg-slate-50 p-3 text-left transition hover:border-blue-200 hover:bg-white active:cursor-grabbing"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="truncate text-sm font-bold text-slate-950">
                        {job.customer}
                      </div>
                      <div className="truncate text-xs text-slate-500">
                        {job.id} • {job.type}
                      </div>
                    </div>
                    <span
                      className="grid h-8 w-8 shrink-0 place-items-center rounded-full border border-slate-200 bg-white text-slate-400"
                      title="Move on calendar"
                    >
                      <Icon name="bars" size={15} />
                    </span>
                  </div>
                </button>
              ))}
              {!unscheduledJobs.length && (
                <div className="text-sm text-slate-500">
                  All active {industryConfig.jobLabelPlural.toLowerCase()} have schedule dates.
                </div>
              )}
            </div>
          </ShellCard>
        </div>
        )}
      />
    </div>
  );
}


function JobHistoryView({ jobs, invoices = [], onOpen, onOpenInvoice }) {
  const paidJobRows = jobs.filter(
    (job) =>
      job.status === "Paid" ||
      invoices.some((invoice) => invoiceIsPaid(invoice) && invoiceMatchesJob(invoice, job)),
  );
  const unmatchedPaidInvoiceRows = invoices
    .filter(invoiceIsPaid)
    .filter(
      (invoice) => !paidJobRows.some((job) => invoiceMatchesJob(invoice, job)),
    )
    .map((invoice) => ({
      ...invoice,
      isInvoiceHistoryRow: true,
      id: invoice.publicId || invoice.id,
      customer: invoice.customerName || invoice.name,
      revenue: invoiceAmountValue(invoice),
      type: invoice.problemDescription || invoice.note || "Paid invoice",
    }));
  const historyRows = [
    ...paidJobRows.map((job) => ({
      ...job,
      hasPaidInvoice: invoices.some(
        (invoice) => invoiceIsPaid(invoice) && invoiceMatchesJob(invoice, job),
      ),
    })),
    ...unmatchedPaidInvoiceRows,
  ];
  const totalRevenue = historyRows.reduce(
    (sum, row) => sum + currencyNumber(row.revenue || row.value),
    0,
  );
  const cleanCloseouts = paidJobRows.filter((job) => !job.missing.length).length;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-slate-950">{industryConfig.jobLabel} History</h2>
          <p className="text-sm text-slate-500">
            Completed paid {industryConfig.jobLabelPlural.toLowerCase()} stay out of the active pipeline but still feed reports.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Badge tone="green">{historyRows.length} completed</Badge>
          <Badge tone="slate">{formatCurrency(totalRevenue)} revenue</Badge>
          <Badge tone="slate">{cleanCloseouts} clean closeouts</Badge>
        </div>
      </div>

      <ShellCard className="overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
              <tr>
                <th className="px-4 py-3 font-bold">{industryConfig.jobLabel}</th>
                <th className="px-4 py-3 font-bold">{industryConfig.customerLabel}</th>
                <th className="px-4 py-3 font-bold">{industryConfig.technicianLabel}</th>
                <th className="px-4 py-3 font-bold">Window</th>
                <th className="px-4 py-3 font-bold">Revenue</th>
                <th className="px-4 py-3 font-bold">Closeout</th>
              </tr>
            </thead>
            <tbody>
              {historyRows.map((job) => (
                <tr
                  key={`${job.isInvoiceHistoryRow ? "invoice" : "job"}-${job.dbId || job.id}`}
                  onClick={() =>
                    job.isInvoiceHistoryRow ? onOpenInvoice?.(job) : onOpen(job)
                  }
                  className="cursor-pointer border-t border-slate-100 transition hover:bg-slate-50"
                >
                  <td className="px-4 py-3 font-bold text-slate-950">{job.id}</td>
                  <td className="px-4 py-3 text-slate-600">{job.customer}</td>
                  <td className="px-4 py-3 text-slate-600">{job.tech || "Invoice"}</td>
                  <td className="px-4 py-3 text-slate-600">{job.window || job.terms || "Paid"}</td>
                  <td className="px-4 py-3 font-bold text-slate-950">
                    {formatCurrency(job.revenue)}
                  </td>
                  <td className="px-4 py-3">
                    <Badge tone={job.isInvoiceHistoryRow || job.hasPaidInvoice ? "green" : job.missing.length ? "amber" : "green"}>
                      {job.isInvoiceHistoryRow || job.hasPaidInvoice
                        ? "Paid"
                        : job.missing.length
                          ? `${job.missing.length} missing`
                          : "Clean"}
                    </Badge>
                  </td>
                </tr>
              ))}
              {!historyRows.length && (
                <tr>
                  <td
                    className="px-4 py-8 text-center text-sm text-slate-500"
                    colSpan={6}
                  >
                    No paid {industryConfig.jobLabelPlural.toLowerCase()} yet.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </ShellCard>
    </div>
  );
}


export { JobsView, FocusedJobsView, JobsCalendarView, JobHistoryView };
