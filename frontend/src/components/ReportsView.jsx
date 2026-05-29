import { useState } from "react";
import Button from "./ui/Button";
import Icon from "./ui/Icon";
import Badge from "./ui/Badge";
import { classNames } from "./ui/classNames";
import { currencyNumber } from "../utils/currency";
import { invoiceAmountValue } from "../utils/invoices";
import { industryConfig } from "../config/industry";
import { normalizeText } from "../utils/text";
import ShellCard from "./ui/ShellCard";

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

const invoiceCurrencyNumber = (invoice) => currencyNumber(invoiceAmountValue(invoice));

const invoiceIsPaid = (invoice) =>
  normalizeText(invoice?.status) === "paid" ||
  normalizeText(invoice?.paymentStatus) === "paid";

function StatCard({ iconName, label, value, helper, tone = "slate", onClick }) {
  const iconTone = {
    slate: "bg-slate-100 text-slate-700",
    blue: "bg-blue-50 text-blue-700",
    green: "bg-emerald-50 text-emerald-700",
    amber: "bg-amber-50 text-amber-700",
    purple: "bg-violet-50 text-violet-700",
  }[tone];
  const content = (
    <div className="flex items-start justify-between gap-4">
      <div>
        <p className="text-sm font-medium text-slate-500">{label}</p>
        <p className="mt-2 text-3xl font-bold tracking-tight text-slate-950">
          {value}
        </p>
        <p className="mt-1 text-xs text-slate-400">{helper}</p>
      </div>
      <div
        className={classNames(
          "grid h-12 w-12 place-items-center rounded-xl",
          iconTone,
        )}
      >
        <Icon name={iconName} size={22} />
      </div>
    </div>
  );

  if (onClick) {
    return (
      <button
        type="button"
        onClick={onClick}
        className="block w-full rounded-xl text-left transition hover:bg-slate-50 focus:outline-none focus:ring-4 focus:ring-blue-100"
      >
        <ShellCard className="p-5">{content}</ShellCard>
      </button>
    );
  }

  return <ShellCard className="p-5">{content}</ShellCard>;
}

function ReportsView({ jobs, estimates, invoices }) {
  const reportingPeriods = [
    "All Time",
    "This Month",
    "Last Month",
    "Last 6 Months",
    "Last 12 Months",
  ];
  const [selectedPeriod, setSelectedPeriod] = useState("All Time");
  const periodRange = (() => {
    const now = new Date();
    const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);

    if (selectedPeriod === "This Month") {
      return {
        start: monthStart,
        end: new Date(now.getFullYear(), now.getMonth() + 1, 1),
      };
    }

    if (selectedPeriod === "Last Month") {
      return {
        start: new Date(now.getFullYear(), now.getMonth() - 1, 1),
        end: monthStart,
      };
    }

    if (selectedPeriod === "Last 6 Months") {
      return { start: new Date(now.getFullYear(), now.getMonth() - 5, 1), end: null };
    }

    if (selectedPeriod === "Last 12 Months") {
      return { start: new Date(now.getFullYear(), now.getMonth() - 11, 1), end: null };
    }

    return { start: null, end: null };
  })();
  const money = (value) => currencyNumber(value);
  const csvCell = (value) => {
    const text = String(value ?? "");
    return /[",\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
  };
  const reportDateValue = (row, preferredDate) => {
    const value = preferredDate || row?.createdAt || row?.updatedAt;
    if (!value) return 0;
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? 0 : date.getTime();
  };
  const isInSelectedPeriod = (row, preferredDate) => {
    if (!periodRange.start && !periodRange.end) return true;
    const value = reportDateValue(row, preferredDate);
    if (!value) return false;
    if (periodRange.start && value < periodRange.start.getTime()) return false;
    if (periodRange.end && value >= periodRange.end.getTime()) return false;
    return true;
  };
  const filteredJobs = jobs.filter((job) =>
    isInSelectedPeriod(job, job.scheduledStart),
  );
  const filteredEstimates = estimates.filter((estimate) =>
    isInSelectedPeriod(estimate),
  );
  const filteredInvoices = invoices.filter((invoice) =>
    isInSelectedPeriod(invoice),
  );
  const reviewJobs = filteredJobs.filter(
    (job) => job.status === "Needs Review" || job.missing.length > 0,
  ).length;
  const invoiceTotal = Math.round(
    filteredInvoices.reduce((sum, invoice) => sum + invoiceCurrencyNumber(invoice), 0),
  );
  const estimateTotal = Math.round(
    filteredEstimates.reduce((sum, estimate) => sum + money(estimate.value), 0),
  );
  const paidInvoices = filteredInvoices.filter(invoiceIsPaid).length;
  const awaitingPaymentInvoices = filteredInvoices.filter(
    (invoice) => !invoiceIsPaid(invoice),
  ).length;
  const maxJobStatusCount = Math.max(
    1,
    ...jobStatusOptions.map(
      (status) => filteredJobs.filter((job) => job.status === status).length,
    ),
  );
  const statusTones = {
    "New Request": "bg-slate-500",
    Scheduled: "bg-slate-500",
    Dispatched: "bg-slate-500",
    "In Progress": "bg-slate-600",
    "Needs Review": "bg-amber-500",
    "Ready to Invoice": "bg-emerald-500",
    Invoiced: "bg-slate-500",
    Paid: "bg-green-500",
  };
  const reportBars = jobStatusOptions.map((status) => {
    const value = filteredJobs.filter((job) => job.status === status).length;
    return {
      label: status,
      value,
      width: (value / maxJobStatusCount) * 100,
      tone: statusTones[status] || "bg-slate-500",
    };
  });
  const closeoutRows = filteredJobs.map((job) => ({
    id: job.id,
    name: job.customer,
    tech: job.tech,
    status: job.missing.length ? `${job.missing.length} missing` : "Clean",
    tone: job.missing.length ? "amber" : "green",
  }));

  function exportReport() {
    const rows = [
      [`${industryConfig.appName} Report`],
      ["Period", selectedPeriod],
      ["Invoice Pipeline", `$${invoiceTotal.toLocaleString()}`],
      ["Estimate Pipeline", `$${estimateTotal.toLocaleString()}`],
      ["Closeout Issues", reviewJobs],
      ["Paid Invoices", paidInvoices],
      ["Awaiting Payment", awaitingPaymentInvoices],
      [`Tracked ${industryConfig.jobLabelPlural}`, filteredJobs.length],
      ["Invoices", filteredInvoices.length],
      ["Estimates", filteredEstimates.length],
      [],
      [`${industryConfig.jobLabel} Status Breakdown`],
      ...reportBars.map((bar) => [bar.label, bar.value]),
      [],
      [`${industryConfig.technicianLabel} Closeout Report`],
      [industryConfig.jobLabel, industryConfig.customerLabel, industryConfig.technicianLabel, "Closeout Status"],
      ...closeoutRows.map((row) => [row.id, row.name, row.tech, row.status]),
    ];
    const lines = rows.map((row) => row.map(csvCell).join(","));
    const blob = new Blob([lines.join("\n")], {
      type: "text/csv;charset=utf-8",
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `${industryConfig.industryKey}-flow-report-${selectedPeriod.toLowerCase().split(" ").join("-")}.csv`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-slate-950">Reports</h2>
          <p className="text-sm text-slate-500">
            Operational snapshots for revenue, closeouts, estimates, and
            billing.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <label className="relative">
            <Icon
              name="calendar"
              size={16}
              className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400"
            />
            <select
              value={selectedPeriod}
              onChange={(e) => setSelectedPeriod(e.target.value)}
              className="h-full rounded-2xl border border-slate-200 bg-white py-2.5 pl-10 pr-9 text-sm font-semibold text-slate-700 outline-none transition hover:bg-slate-50 focus:border-blue-400 focus:ring-4 focus:ring-blue-50"
            >
              {reportingPeriods.map((period) => (
                <option key={period}>{period}</option>
              ))}
            </select>
          </label>
          <Button variant="blue" onClick={exportReport}>
            <Icon name="file" size={16} className="mr-2" /> Export CSV
          </Button>
        </div>
      </div>
      <ShellCard className="!border-slate-900 !bg-slate-950 p-5 text-white">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="text-sm text-slate-300">
              Selected reporting period
            </div>
            <div className="mt-1 text-2xl font-bold">{selectedPeriod}</div>
          </div>
          <div className="flex flex-wrap gap-3 text-sm">
            <div className="rounded-2xl bg-white/10 px-4 py-3 ring-1 ring-white/10">
              <b>${(invoiceTotal + estimateTotal).toLocaleString()}</b>
              <span className="ml-2 text-slate-300">combined pipeline</span>
            </div>
            <div className="rounded-2xl bg-white/10 px-4 py-3 ring-1 ring-white/10">
              <b>{filteredJobs.length}</b>
              <span className="ml-2 text-slate-300">tracked {industryConfig.jobLabelPlural.toLowerCase()}</span>
            </div>
          </div>
        </div>
      </ShellCard>
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        <StatCard
          iconName="dollar"
          label="Invoice Pipeline"
          value={`$${invoiceTotal.toLocaleString()}`}
          helper={`${filteredInvoices.length} invoices in view`}
          tone="green"
        />
        <StatCard
          iconName="file"
          label="Estimate Pipeline"
          value={`$${estimateTotal.toLocaleString()}`}
          helper={`${filteredEstimates.length} estimates in view`}
          tone="slate"
        />
        <StatCard
          iconName="clipboard"
          label="Closeout Issues"
          value={reviewJobs}
          helper={`${industryConfig.jobLabelPlural} blocking billing`}
          tone="amber"
        />
        <StatCard
          iconName="check"
          label="Paid Invoices"
          value={paidInvoices}
          helper={`${awaitingPaymentInvoices} awaiting payment`}
          tone="green"
        />
      </div>
      <div className="grid gap-6 xl:grid-cols-[1fr_1fr]">
        <ShellCard className="p-5">
          <div className="mb-5 flex items-center justify-between">
            <div>
              <h3 className="text-lg font-bold text-slate-950">
                {industryConfig.jobLabel} Status Breakdown
              </h3>
              <p className="text-sm text-slate-500">
                Simple visual summary for {selectedPeriod}.
              </p>
            </div>
            <Badge tone="slate">Period view</Badge>
          </div>
          <div className="space-y-5">
            {reportBars.map((bar) => (
              <div key={bar.label}>
                <div className="mb-2 flex items-center justify-between text-sm">
                  <span className="font-semibold text-slate-700">
                    {bar.label}
                  </span>
                  <span className="font-bold text-slate-950">{bar.value}</span>
                </div>
                <div className="h-3 overflow-hidden rounded-full bg-slate-100">
                  <div
                    className={classNames("h-full rounded-full", bar.tone)}
                    style={{ width: `${Math.min(100, bar.width)}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </ShellCard>
        <ShellCard className="p-5">
          <div className="mb-5 flex items-center justify-between">
            <div>
              <h3 className="text-lg font-bold text-slate-950">Revenue Mix</h3>
              <p className="text-sm text-slate-500">
                Estimates compared with invoice pipeline.
              </p>
            </div>
            <Badge tone="green">
              ${(invoiceTotal + estimateTotal).toLocaleString()}
            </Badge>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="rounded-xl bg-slate-50 p-5">
              <div className="text-xs font-bold uppercase tracking-wide text-slate-500">
                Estimates
              </div>
              <div className="mt-3 text-3xl font-bold text-slate-950">
                ${estimateTotal.toLocaleString()}
              </div>
              <div className="mt-4 flex h-28 items-end rounded-2xl bg-slate-100 p-3">
                <div
                  className="w-full rounded-xl bg-slate-500"
                  style={{
                    height: `${Math.min(100, Math.max(20, (estimateTotal / Math.max(1, estimateTotal, invoiceTotal)) * 100))}%`,
                  }}
                />
              </div>
            </div>
            <div className="rounded-xl bg-slate-50 p-5">
              <div className="text-xs font-bold uppercase tracking-wide text-slate-500">
                Invoices
              </div>
              <div className="mt-3 text-3xl font-bold text-slate-950">
                ${invoiceTotal.toLocaleString()}
              </div>
              <div className="mt-4 flex h-28 items-end rounded-2xl bg-emerald-100 p-3">
                <div
                  className="w-full rounded-xl bg-emerald-500"
                  style={{
                    height: `${Math.min(100, Math.max(20, (invoiceTotal / Math.max(1, estimateTotal, invoiceTotal)) * 100))}%`,
                  }}
                />
              </div>
            </div>
          </div>
        </ShellCard>
      </div>
      <ShellCard className="overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 p-5">
          <div>
            <h3 className="text-lg font-bold text-slate-950">
              {industryConfig.technicianLabel} Closeout Report
            </h3>
            <p className="text-sm text-slate-500">
              Export includes this table for {selectedPeriod}.
            </p>
          </div>
          <Badge tone="amber">Billing readiness</Badge>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
              <tr>
                <th className="px-4 py-3 font-bold">{industryConfig.customerLabel}</th>
                <th className="px-4 py-3 font-bold">{industryConfig.technicianLabel}</th>
                <th className="px-4 py-3 font-bold">Closeout Status</th>
              </tr>
            </thead>
            <tbody>
              {closeoutRows.map((row) => (
                <tr
                  key={`${row.name}-${row.tech}`}
                  className="border-t border-slate-100"
                >
                  <td className="px-4 py-3 font-bold text-slate-950">{row.name}</td>
                  <td className="px-4 py-3 text-slate-600">{row.tech}</td>
                  <td className="px-4 py-3">
                    <Badge tone={row.tone}>{row.status}</Badge>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </ShellCard>
    </div>
  );
}


export default ReportsView;
