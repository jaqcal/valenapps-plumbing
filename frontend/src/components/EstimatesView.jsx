import { useState } from "react";
import Button from "./ui/Button";
import Icon from "./ui/Icon";
import Badge from "./ui/Badge";
import { classNames } from "./ui/classNames";
import { formatCurrency } from "../utils/currency";
import { industryConfig } from "../config/industry";
import ShellCard from "./ui/ShellCard";
import { normalizeText, uniqueSortedValues } from "../utils/text";

function compactDateTime(value) {
  if (!value) return "Not recorded";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Not recorded";
  return date.toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

const recordDateValue = (row) => {
  const date = new Date(row?.createdAt || row?.updatedAt || 0);
  return Number.isNaN(date.getTime()) ? 0 : date.getTime();
};

const sortRowsByRecordDate = (rows = []) =>
  [...rows].sort((a, b) => recordDateValue(b) - recordDateValue(a));

function SimpleModule({ title, subtitle, rows, action, onAction, onRowClick }) {
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("");
  const statusOptions = uniqueSortedValues(rows, "status");
  const normalizedSearch = normalizeText(search);
  const filteredRows = rows.filter((row) => {
    const searchableText = normalizeText(
      [
        row.id,
        row.publicId,
        row.customerName,
        row.name,
        row.problemDescription,
        row.note,
        row.workDone,
        row.recommendedWork,
        row.status,
      ].filter(Boolean).join(" "),
    );

    return (
      (!normalizedSearch || searchableText.includes(normalizedSearch)) &&
      (!status || row.status === status)
    );
  });
  const sortedRows = sortRowsByRecordDate(filteredRows);

  return (
    <ShellCard className="overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 p-5">
        <div>
          <h2 className="text-lg font-bold text-slate-950">{title}</h2>
          <p className="text-sm text-slate-500">{subtitle}</p>
        </div>
        <Button variant="blue" onClick={onAction}>
          <Icon name="plus" size={16} className="mr-2" /> {action}
        </Button>
      </div>

      <div className="grid gap-3 border-b border-slate-100 bg-slate-50/70 p-3 lg:grid-cols-[minmax(18rem,1fr)_minmax(0,auto)_auto] lg:items-center">
        <label className="relative block">
          <Icon
            name="search"
            size={16}
            className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400"
          />
          <input
            type="search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder={`Search ${title.toLowerCase()}`}
            className="w-full rounded-xl border border-slate-200 bg-white py-2.5 pl-10 pr-3 text-sm font-medium text-slate-800 outline-none transition focus:border-blue-300 focus:ring-2 focus:ring-blue-100"
          />
        </label>
        <div className="flex min-w-0 flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setStatus("")}
            className={classNames(
              "inline-flex items-center rounded-full border px-3 py-1.5 text-xs font-semibold transition",
              status
                ? "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                : "border-slate-300 bg-slate-100 text-slate-800",
            )}
          >
            All
          </button>
          {statusOptions.map((option) => (
            <button
              key={option}
              type="button"
              onClick={() => setStatus(status === option ? "" : option)}
              className={classNames(
                "inline-flex items-center rounded-full border px-3 py-1.5 text-xs font-semibold transition",
                status === option
                  ? "border-slate-300 bg-slate-100 text-slate-800"
                  : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50",
              )}
              aria-pressed={status === option}
            >
              {option}
            </button>
          ))}
        </div>
        <div className="text-xs font-semibold text-slate-500 lg:text-right">
          Showing {sortedRows.length} of {rows.length}
        </div>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
            <tr>
              <th className="px-4 py-3 font-bold">Date</th>
              <th className="px-4 py-3 font-bold">Number</th>
              <th className="px-4 py-3 font-bold">{industryConfig.customerLabel}</th>
              <th className="px-4 py-3 font-bold">Details</th>
              <th className="px-4 py-3 font-bold">Status</th>
              <th className="px-4 py-3 font-bold">Amount</th>
            </tr>
          </thead>
          <tbody>
            {sortedRows.map((row) => (
              <tr
                key={row.dbId || row.id || row.name}
                onClick={() => onRowClick?.(row)}
                className="cursor-pointer border-t border-slate-100 transition hover:bg-slate-50"
              >
                <td className="whitespace-nowrap px-4 py-3 text-slate-600">
                  {compactDateTime(row.createdAt || row.updatedAt)}
                </td>
                <td className="whitespace-nowrap px-4 py-3 font-bold text-slate-950">
                  {row.id}
                </td>
                <td className="px-4 py-3 text-slate-600">
                  {row.customerName || row.name}
                </td>
                <td className="max-w-xs truncate px-4 py-3 text-slate-600">
                  {row.problemDescription || row.note || row.workDone || row.recommendedWork || "Click to view or edit"}
                </td>
                <td className="px-4 py-3">
                  <div className="flex flex-wrap gap-2">
                    <Badge tone={row.tone}>{row.status}</Badge>
                    {row.pdfRecord && <Badge tone="slate">PDF</Badge>}
                    {row.badges?.map((badge) => (
                      <Badge key={badge.label} tone={badge.tone}>
                        {badge.label}
                      </Badge>
                    ))}
                  </div>
                </td>
                <td className="whitespace-nowrap px-4 py-3 font-bold text-slate-950">
                  {formatCurrency(row.value)}
                </td>
              </tr>
            ))}
            {!sortedRows.length && (
              <tr>
                <td className="px-4 py-8 text-center text-sm text-slate-500" colSpan={6}>
                  {search || status ? "No matching records." : "No records yet."}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </ShellCard>
  );
}

function EstimatesView({ estimates, onNewEstimate, onEditEstimate }) {
  return (
    <SimpleModule
      title="Estimates"
      subtitle={`Track open proposals and convert approved estimates into ${industryConfig.jobLabelPlural.toLowerCase()}.`}
      action="New Estimate"
      onAction={onNewEstimate}
      onRowClick={onEditEstimate}
      rows={estimates}
    />
  );
}


export default EstimatesView;
