import { useMemo, useState } from "react";
import Button from "./ui/Button";
import Badge from "./ui/Badge";
import Icon from "./ui/Icon";
import { formatCurrency } from "../utils/currency";
import { industryConfig } from "../config/industry";
import { invoiceAmountValue } from "../utils/invoices";

const recordDateValue = (row) => {
  const date = new Date(row?.createdAt || row?.updatedAt || 0);
  return Number.isNaN(date.getTime()) ? 0 : date.getTime();
};

const sortRowsByRecordDate = (rows = []) =>
  [...rows].sort((a, b) => recordDateValue(b) - recordDateValue(a));

const emptyFilters = {
  query: "",
  company: "",
  tags: [],
};

const filterTags = [
  {
    key: "pdf",
    label: "PDF",
    tone: "slate",
    matches: (invoice) => Boolean(invoice.pdfRecord),
  },
  {
    key: "sent",
    label: "Sent",
    tone: "slate",
    matches: (invoice) => invoice.status === "Sent" || Boolean(invoice.pdfRecord?.sentAt),
  },
  {
    key: "paid",
    label: "Paid",
    tone: "green",
    matches: (invoice) => invoice.status === "Paid",
  },
  ...(industryConfig.showQuickBooksModule
    ? [
        {
          key: "qbSynced",
          label: "QB Synced",
          tone: "purple",
          matches: (invoice) =>
            invoice.quickBooksSyncStatus === "SYNCED" || Boolean(invoice.quickBooksInvoiceId),
        },
        {
          key: "qbPaid",
          label: "QB Paid",
          tone: "purple",
          matches: (invoice) => invoice.paymentStatus === "PAID",
        },
      ]
    : []),
  {
    key: "ready",
    label: "Ready",
    tone: "amber",
    matches: (invoice) => invoice.status === "Ready",
  },
];

const filterChipStyles = {
  slate: {
    active: "border-slate-300 bg-slate-100 text-slate-800",
    inactive: "border-slate-200 bg-white text-slate-600 hover:bg-slate-50",
  },
  blue: {
    active: "border-blue-200 bg-blue-100 text-blue-800",
    inactive: "border-slate-200 bg-white text-slate-600 hover:bg-slate-50",
  },
  green: {
    active: "border-emerald-200 bg-emerald-100 text-emerald-800",
    inactive: "border-slate-200 bg-white text-slate-600 hover:bg-slate-50",
  },
  amber: {
    active: "border-amber-200 bg-amber-100 text-amber-800",
    inactive: "border-slate-200 bg-white text-slate-600 hover:bg-slate-50",
  },
  purple: {
    active: "border-violet-200 bg-violet-100 text-violet-800",
    inactive: "border-slate-200 bg-white text-slate-600 hover:bg-slate-50",
  },
};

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

export default function InvoicePipeline({
  invoices = [],
  onNewInvoice,
  onEditInvoice,
  onPreviewQuickBooksInvoices,
  canPullQuickBooksInvoices = false,
  quickBooksConnected = false,
  isPreviewingQuickBooksInvoices = false,
}) {
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [filters, setFilters] = useState(emptyFilters);

  const companies = useMemo(
    () =>
      [
        ...new Set(
          invoices
            .map((invoice) => String(invoice.customerName || invoice.name || "").trim())
            .filter(Boolean),
        ),
      ].sort((a, b) => a.localeCompare(b)),
    [invoices],
  );

  const activeTagSet = useMemo(() => new Set(filters.tags), [filters.tags]);
  const activeFilterCount =
    (filters.query.trim() ? 1 : 0) + (filters.company ? 1 : 0) + filters.tags.length;
  const activeAdvancedFilterCount = filters.company ? 1 : 0;
  const hasActiveFilters = activeFilterCount > 0;

  const filteredInvoices = useMemo(() => {
    const query = filters.query.trim().toLowerCase();

    return invoices.filter((invoice) => {
      const companyName = String(invoice.customerName || invoice.name || "").trim();
      const searchableText = [
        invoice.id,
        invoice.publicId,
        invoice.customerName,
        invoice.name,
        invoice.problemDescription,
        invoice.note,
        invoice.workDone,
        invoice.terms,
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();

      const matchesQuery = !query || searchableText.includes(query);
      const matchesCompany = !filters.company || companyName === filters.company;
      const matchesTags =
        !filters.tags.length ||
        filterTags
          .filter((tag) => activeTagSet.has(tag.key))
          .every((tag) => tag.matches(invoice));

      return matchesQuery && matchesCompany && matchesTags;
    });
  }, [activeTagSet, filters.company, filters.query, filters.tags.length, invoices]);

  const sortedInvoices = sortRowsByRecordDate(filteredInvoices);

  const updateTag = (key) => {
    setFilters((current) => ({
      ...current,
      tags: current.tags.includes(key)
        ? current.tags.filter((tag) => tag !== key)
        : [...current.tags, key],
    }));
  };

  const clearFilters = () => setFilters(emptyFilters);

  return (
    <div className="min-w-0 overflow-hidden rounded-xl border border-slate-200/80 bg-white">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 p-5">
        <div>
          <h2 className="text-lg font-bold text-slate-950">Invoices</h2>
          <p className="text-sm text-slate-500">
            Showing {sortedInvoices.length} of {invoices.length} invoice records.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="secondary"
            onClick={() => setFiltersOpen((open) => !open)}
            aria-expanded={filtersOpen}
            className={filtersOpen || activeAdvancedFilterCount ? "ring-slate-300 text-slate-900" : ""}
          >
            <Icon name="filter" size={16} className="mr-2" />
            Advanced
            {activeAdvancedFilterCount > 0 && (
              <span className="ml-2 rounded-full bg-slate-100 px-2 py-0.5 text-xs text-slate-700">
                {activeAdvancedFilterCount}
              </span>
            )}
          </Button>
          {canPullQuickBooksInvoices && (
            <Button
              variant="secondary"
              onClick={onPreviewQuickBooksInvoices}
              disabled={!quickBooksConnected || isPreviewingQuickBooksInvoices}
              title={quickBooksConnected ? "Preview QuickBooks invoice import" : "Connect QuickBooks before importing invoices"}
            >
              <Icon name="file" size={16} className="mr-2" />
              {isPreviewingQuickBooksInvoices ? "Loading QB" : "Pull from QB"}
            </Button>
          )}
          <Button variant="blue" onClick={onNewInvoice}>
            <Icon name="plus" size={16} className="mr-2" /> Create Invoice
          </Button>
        </div>
      </div>

      <div className="grid gap-3 border-b border-slate-100 bg-slate-50/70 p-3 xl:grid-cols-[minmax(18rem,1fr)_minmax(0,auto)_auto] xl:items-center">
        <label className="relative block">
          <Icon
            name="search"
            size={16}
            className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400"
          />
          <input
            type="search"
            value={filters.query}
            onChange={(event) =>
              setFilters((current) => ({ ...current, query: event.target.value }))
            }
            placeholder="Search invoice #, terms, details"
            className="w-full rounded-xl border border-slate-200 bg-white py-2.5 pl-10 pr-3 text-sm font-medium text-slate-800 outline-none transition focus:border-blue-300 focus:ring-2 focus:ring-blue-100"
          />
        </label>
        <div className="flex min-w-0 flex-wrap gap-2">
          {filterTags.map((tag) => {
            const isActive = activeTagSet.has(tag.key);
            const toneStyle = filterChipStyles[tag.tone] || filterChipStyles.blue;

            return (
              <button
                key={tag.key}
                type="button"
                onClick={() => updateTag(tag.key)}
                className={[
                  "inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold transition",
                  isActive ? toneStyle.active : toneStyle.inactive,
                ].join(" ")}
                aria-pressed={isActive}
              >
                {isActive && <Icon name="check" size={13} />}
                {tag.label}
              </button>
            );
          })}
        </div>
        <div className="flex justify-start xl:justify-end">
          <Button
            variant="ghost"
            onClick={clearFilters}
            disabled={!hasActiveFilters}
          >
            Clear
          </Button>
        </div>
      </div>

      {filtersOpen && (
        <div className="border-b border-slate-100 bg-slate-50/70 p-5">
          <div className="grid gap-3 md:grid-cols-[minmax(220px,0.8fr)_auto] md:items-end">
            <label className="text-sm font-semibold text-slate-700">
              Invoiced company
              <select
                value={filters.company}
                onChange={(event) =>
                  setFilters((current) => ({ ...current, company: event.target.value }))
                }
                className="mt-1 w-full rounded-2xl border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-slate-800 outline-none transition focus:border-blue-300 focus:ring-2 focus:ring-blue-100"
              >
                <option value="">All companies</option>
                {companies.map((company) => (
                  <option key={company} value={company}>
                    {company}
                  </option>
                ))}
              </select>
            </label>
            <Button
              variant="ghost"
              onClick={clearFilters}
              disabled={!hasActiveFilters}
              className="md:mb-0"
            >
              Clear
            </Button>
          </div>
        </div>
      )}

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
            {sortedInvoices.map((invoice) => (
              <tr
                key={invoice.dbId || invoice.id || invoice.name}
                onClick={() => onEditInvoice?.(invoice)}
                className="cursor-pointer border-t border-slate-100 transition hover:bg-slate-50"
              >
                <td className="whitespace-nowrap px-4 py-3 text-slate-600">
                  {compactDateTime(invoice.createdAt || invoice.updatedAt)}
                </td>
                <td className="whitespace-nowrap px-4 py-3 font-bold text-slate-950">
                  {invoice.id}
                </td>
                <td className="px-4 py-3 text-slate-600">
                  {invoice.customerName || invoice.name}
                </td>
                <td className="max-w-xs truncate px-4 py-3 text-slate-600">
                  {invoice.problemDescription ||
                    invoice.note ||
                    invoice.workDone ||
                    "Click to view or edit"}
                </td>
                <td className="px-4 py-3">
                  <div className="flex flex-wrap gap-2">
                    <Badge tone={invoice.tone}>{invoice.status}</Badge>
                    {invoice.pdfRecord && <Badge tone="slate">PDF</Badge>}
                    {invoice.badges?.map((badge) => (
                      <Badge
                        key={badge.label}
                        tone={badge.tone}
                        className={badge.label?.startsWith("QB ") ? "invoice-qb-badge" : ""}
                      >
                        {badge.label}
                      </Badge>
                    ))}
                  </div>
                </td>
                <td className="whitespace-nowrap px-4 py-3 font-bold text-slate-950">
                  {formatCurrency(invoiceAmountValue(invoice))}
                </td>
              </tr>
            ))}
            {!sortedInvoices.length && (
              <tr>
                <td className="px-4 py-8 text-center text-sm text-slate-500" colSpan={6}>
                  {hasActiveFilters ? "No matching invoices." : "No invoices yet."}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
