import { lazy, Suspense, useCallback, useEffect, useRef, useState } from "react";
import { Routes, Route, Navigate, useLocation, useNavigate } from "react-router-dom";
import valenLogo from "./assets/valen-v-mark.png";
import { industryConfig } from "./config/industry";
import Button from "./components/ui/Button";
import Icon from "./components/ui/Icon";
import Badge from "./components/ui/Badge";
import { currencyNumber, formatCurrency, normalizeCurrencyValue } from "./utils/currency";
import { localDateValue } from "./utils/dates";
import { invoiceAmountValue } from "./utils/invoices";
import { formatScheduleRange, jobOverlapsDate } from "./utils/jobs";
import { refrigerantEventTypeLabels } from "./utils/refrigerant";
import { normalizeText } from "./utils/text";
import { useInvoices } from "./hooks/useInvoices";
import { useEstimates } from "./hooks/useEstimates";
import ShellCard from "./components/ui/ShellCard";
import {
  getAuthToken,
  clearAuthToken,
  refreshSessionApi,
  logoutApi,
  getTwoFactorStatusApi,
  startTwoFactorSetupApi,
  enableTwoFactorApi,
  disableTwoFactorApi,
  getCustomers,
  getMe,
  createCustomerApi,
  updateCustomerApi,
  deleteCustomerApi,
  previewQuickBooksCustomerImportApi,
  importQuickBooksCustomersApi,
  previewQuickBooksInvoiceImportApi,
  importQuickBooksInvoicesApi,
  getJobs,
  getTechniciansApi,
  createTechnicianApi,
  updateTechnicianApi,
  getTechnicianCertificationUploadUrlApi,
  getTechnicianCertificationDownloadUrlApi,
  deleteTechnicianApi,
  getBackflowAssembliesApi,
  createBackflowAssetApi,
  updateBackflowAssetApi,
  deleteBackflowAssetApi,
  getBackflowCylindersApi,
  createBackflowCylinderApi,
  updateBackflowCylinderApi,
  deleteBackflowCylinderApi,
  getBackflowEventsApi,
  getBackflowAuditLogApi,
  createBackflowEventApi,
  updateBackflowEventApi,
  deleteBackflowEventApi,
  getBackflowEventAttachmentsApi,
  createBackflowEventAttachmentApi,
  uploadBackflowEventAttachmentFileApi,
  getBackflowEventAttachmentDownloadUrlApi,
  deleteBackflowEventAttachmentApi,
  downloadBackflowEventAuditPacketApi,
  downloadBackflowReportCsvApi,
  downloadBackflowReportPdfApi,
  downloadBackflowReportAuditPacketApi,
  sendBackflowReportApi,
  sendBackflowReportAuditPacketApi,
  getBackflowMonthlyRecoveryApi,
  downloadBackflowMonthlyRecoveryCsvApi,
  downloadBackflowMonthlyRecoveryPdfApi,
  sendBackflowMonthlyRecoveryApi,
  createJobApi,
  updateJobApi,
  deleteJobApi,
  getJobAttachmentsApi,
  uploadJobAttachmentFileApi,
  getJobAttachmentDownloadUrlApi,
  deleteJobAttachmentApi,
  getEstimates,
  createEstimateApi,
  updateEstimateApi,
  deleteEstimateApi,
  downloadEstimatePdfApi,
  sendEstimatePdfApi,
  getInvoices,
  createInvoiceApi,
  updateInvoiceApi,
  deleteInvoiceApi,
  downloadInvoicePdfApi,
  previewInvoicePdfApi,
  sendInvoicePdfApi,
  syncInvoiceToQuickBooksApi,
  refreshInvoiceFromQuickBooksApi,
  getEmailSettingsApi,
  saveEmailSettingsApi,
  testEmailSettingsApi,
  getAppSettingsApi,
  saveAppSettingsApi,
  getFeaturesApi,
  updateFeatureEntitlementApi,
  getBillingStatusApi,
  startProCheckoutApi,
  openBillingPortalApi,
  getQuickBooksStatusApi,
  getQuickBooksDiagnosticsApi,
  replayQuickBooksWebhookEventApi,
  getQuickBooksConnectUrlApi,
  disconnectQuickBooksApi,
  getUsersApi,
  createUserInviteApi,
  updateUserRoleApi,
  updateUserApi,
  deleteUserApi,
  getSuperAdminStatsApi,
  getSuperAdminNotificationConfigApi,
  sendSuperAdminNotificationTestApi,
  approveCompanyApi,
  denyCompanyApi,
  denyCompanyUserApi,
  deleteCompanyApi,
} from "./api/api";

const Login = lazy(() => import("./components/Login"));
const CreateJobModal = lazy(() => import("./components/CreateJobModal"));
const CreateEstimateModal = lazy(() => import("./components/CreateEstimateModal"));
const CustomersView = lazy(() =>
  import("./components/CustomerTechnicianManagement").then((module) => ({
    default: module.CustomersView,
  })),
);
const CustomerFormModal = lazy(() =>
  import("./components/CustomerTechnicianManagement").then((module) => ({
    default: module.CustomerFormModal,
  })),
);
const DispatchView = lazy(() => import("./components/DispatchView"));
const EstimatesView = lazy(() => import("./components/EstimatesView"));
const InvoiceModal = lazy(() => import("./components/InvoiceModal"));
const InvoicePipeline = lazy(() => import("./components/InvoicePipeline"));
const JobDetailModal = lazy(() => import("./components/JobDetailModal"));
const FocusedJobsView = lazy(() =>
  import("./components/JobViews").then((module) => ({
    default: module.FocusedJobsView,
  })),
);
const JobsView = lazy(() =>
  import("./components/JobViews").then((module) => ({
    default: module.JobsView,
  })),
);
const JobsCalendarView = lazy(() =>
  import("./components/JobViews").then((module) => ({
    default: module.JobsCalendarView,
  })),
);
const JobHistoryView = lazy(() =>
  import("./components/JobViews").then((module) => ({
    default: module.JobHistoryView,
  })),
);
const TechniciansView = lazy(() =>
  import("./components/CustomerTechnicianManagement").then((module) => ({
    default: module.TechniciansView,
  })),
);
const TechnicianFormModal = lazy(() =>
  import("./components/CustomerTechnicianManagement").then((module) => ({
    default: module.TechnicianFormModal,
  })),
);
const QuickBooksCustomerImportModal = lazy(() =>
  import("./components/CustomerTechnicianManagement").then((module) => ({
    default: module.QuickBooksCustomerImportModal,
  })),
);
const BackflowAssetModal = lazy(() =>
  import("./components/BackflowModals").then((module) => ({
    default: module.BackflowAssetModal,
  })),
);
const BackflowCylinderModal = lazy(() =>
  import("./components/BackflowModals").then((module) => ({
    default: module.BackflowCylinderModal,
  })),
);
const BackflowEventDetailModal = lazy(() =>
  import("./components/BackflowModals").then((module) => ({
    default: module.BackflowEventDetailModal,
  })),
);
const BackflowEventModal = lazy(() =>
  import("./components/BackflowModals").then((module) => ({
    default: module.BackflowEventModal,
  })),
);
const BackflowEventsView = lazy(() => import("./components/BackflowEventsView"));
const BackflowUsageView = lazy(() =>
  import("./components/BackflowViews").then((module) => ({
    default: module.BackflowUsageView,
  })),
);
const BackflowCalendarView = lazy(() =>
  import("./components/BackflowViews").then((module) => ({
    default: module.BackflowCalendarView,
  })),
);
const BackflowReportsView = lazy(() =>
  import("./components/BackflowViews").then((module) => ({
    default: module.BackflowReportsView,
  })),
);
const ReportsView = lazy(() => import("./components/ReportsView"));
const SettingsView = lazy(() => import("./components/SettingsView"));
const SuperAdminView = lazy(() => import("./components/SuperAdminView"));
const LegalPagesModule = lazy(() =>
  import("./components/LegalPages").then((module) => ({
    default: module.LegalPage,
  })),
);

/* =========================================================
   VALEN APPS SERVICE OPERATIONS APP
   Single-file Canvas version

   Logical sections:
   1. Shared UI Components
   2. Demo Data
   3. Layout Components
   4. Feature Modules / Pages
   5. Modal Components
   6. App State + Routing
   ========================================================= */

/* =========================================================
   1. SHARED UI COMPONENTS
   ========================================================= */


/* =========================================================
   2. DEMO DATA + CONSTANTS
   ========================================================= */

const nav = [
  ["Platform", "shield", "Platform"],
  ["Dashboard", "home", "Work"],
  ["Jobs", "clipboard", "Work"],
  ["Dispatch", "calendar", "Work"],
  ["Jobs Calendar", "calendar", "Work"],
  ["Job History", "file", "Work"],
  ["Customers", "users", "People"],
  ["Technicians", "user", "People"],
  ["Estimates", "file", "Billing"],
  ["Invoices", "dollar", "Billing"],
  ["Reports", "bars", "Billing"],
  ["Backflow", "gauge", "Admin"],
  ["Settings", "settings", "Admin"],
].filter(([label]) => industryConfig.showBackflowModule || label !== "Backflow");
const navGroupOrder = ["Platform", "Work", "People", "Billing", "Admin"];
const navDisplayLabels = {
  Jobs: industryConfig.jobLabelPlural,
  "Jobs Calendar": `${industryConfig.jobLabelPlural} Calendar`,
  "Job History": `${industryConfig.jobLabel} History`,
  Customers: industryConfig.customerLabelPlural,
  Technicians: industryConfig.technicianLabelPlural,
};

const navDisplayLabel = (label) => navDisplayLabels[label] || label;
const jobCountLabel = (count) =>
  `${count} ${count === 1 ? industryConfig.jobLabel.toLowerCase() : industryConfig.jobLabelPlural.toLowerCase()}`;
const industryLabel = (label) => label.toLowerCase();
const industryCountLabel = (count, singular, plural) =>
  `${count} ${industryLabel(count === 1 ? singular : plural)}`;

const refrigerantSubPages = industryConfig.showBackflowModule
  ? [
      ["Backflow Assemblies", "gauge"],
      ["Backflow Calendar", "calendar"],
      ["Record Event", "clipboard"],
      ["Compliance Reports", "bars"],
    ]
  : [];

const roleLabels = {
  SUPER_ADMIN: "Super Admin",
  ADMIN: "Admin",
  BOOKKEEPER: "Bookkeeper",
  SERVICE_MANAGER: "Service Manager",
  TECHNICIAN: industryConfig.technicianLabel,
};

const roleNavAccess = {
  SUPER_ADMIN: ["Platform"],
  ADMIN: [
    ...nav.map(([label]) => label).filter((label) => label !== "Platform"),
    ...refrigerantSubPages.map(([label]) => label),
  ],
  SERVICE_MANAGER: [
    ...nav.map(([label]) => label).filter((label) => label !== "Platform"),
    ...refrigerantSubPages.map(([label]) => label),
  ],
  BOOKKEEPER: [
    "Dashboard",
    "Jobs",
    "Jobs Calendar",
    "Job History",
    "Customers",
    "Backflow",
    "Estimates",
    "Invoices",
    "Reports",
    "Settings",
  ],
  TECHNICIAN: ["Dashboard", "Customers"],
};

function pagesForRole(role) {
  return roleNavAccess[role] || roleNavAccess.TECHNICIAN;
}

const appStoragePrefix = `${industryConfig.industryKey}-flow`;
const settingsStorageKey = `${appStoragePrefix}-settings`;
const techniciansStorageKey = `${appStoragePrefix}-technicians`;
const defaultSettings = {
  theme: "light",
  sidebarStyle: "Expanded",
  accentColor: "Blue",
  defaultLandingPage: "Dashboard",
  companyName: "",
  companyAddress: "",
  replyToEmail: "",
  phone: "",
  serviceArea: "",
  emailSignature: "Thank you,",
  estimateExpiration: "30 days",
  estimateTerms: "Estimate is valid for the listed period.",
  invoiceTerms: "Net 15",
  invoiceNote: "Thank you for your business.",
  invoiceLogoDataUrl: "",
  invoiceLogoName: "",
  invoiceTemplate: "classic",
  invoiceHeading: "Invoice",
  invoiceNumberPrefix: "INV",
  invoiceAccentColor: "#2563eb",
  invoicePaymentInstructions: "Please remit payment by the due date listed on this invoice.",
  invoiceFooterText: "Thank you for your business.",
  defaultTechnician: "",
  defaultWindow: "9:00-11:00 AM",
  routeStartAddress: "",
};

const defaultEmailSettings = {
  smtpHost: "",
  smtpPort: 587,
  smtpSecure: false,
  smtpUsername: "",
  smtpPassword: "",
  smtpFrom: "",
  hasPassword: false,
};

const defaultFeatureState = {
  items: [],
  enabled: {},
};

const defaultBillingStatus = {
  configured: false,
  stripeCustomerId: null,
  stripeSubscriptionId: null,
  stripeSubscriptionStatus: null,
  stripePriceId: null,
  stripeCurrentPeriodEnd: null,
  pro: {
    active: false,
    featureKeys: [],
  },
  features: defaultFeatureState,
};

const defaultQuickBooksStatus = {
  connected: false,
  configured: false,
  environment: "sandbox",
};

const defaultQuickBooksDiagnostics = null;

function companyStorageKey(baseKey, user) {
  return user?.companyId ? `${baseKey}:${user.companyId}` : baseKey;
}

function loadCompanyTechnicians(user) {
  try {
    return JSON.parse(localStorage.getItem(companyStorageKey(techniciansStorageKey, user)) || "[]");
  } catch {
    return [];
  }
}

function defaultsForUser(user) {
  const companyName = user?.companyName || "";

  return {
    ...defaultSettings,
    companyName,
    emailSignature: companyName ? `Thank you,\n${companyName}` : defaultSettings.emailSignature,
    invoiceFooterText: companyName
      ? `Thank you for choosing ${companyName}.`
      : defaultSettings.invoiceFooterText,
  };
}

const statusColumns = [
  "New Request",
  "Scheduled",
  "Dispatched",
  "In Progress",
  "Needs Review",
  "Ready to Invoice",
];
const urgentCallbackStatuses = statusColumns.slice(0, 4);

const technicianCloseoutStatuses = ["Needs Review", "Ready to Invoice", "Paid"];
const pipelineCloseoutStatuses = [
  "Dispatched",
  "In Progress",
  "Needs Review",
  "Ready to Invoice",
];

const closeoutChecklistItems = [
  "Before/After photos taken",
  "Notes entered (problem, fix, observations)",
  "Parts/materials used logged",
  "Time on job recorded",
  "Customer signature captured",
];

const classNames = (...items) => items.filter(Boolean).join(" ");
const confirmDelete = (label) =>
  window.confirm(`Delete ${label}? This action cannot be undone.`);
const dispatchOrderValue = (job, index = 0) =>
  job?.dispatchOrder !== null &&
  job?.dispatchOrder !== undefined &&
  Number.isFinite(Number(job.dispatchOrder))
    ? Number(job.dispatchOrder)
    : index + 1;
const sortJobsByDispatchOrder = (jobs) =>
  [...jobs].sort(
    (a, b) =>
      dispatchOrderValue(a, 9999) - dispatchOrderValue(b, 9999) ||
      String(a.window || "").localeCompare(String(b.window || "")) ||
      String(a.id || "").localeCompare(String(b.id || "")),
  );
const scheduleDateTimeValue = (dateValue, endOfDay = false) =>
  dateValue ? `${dateValue}T${endOfDay ? "23:59:00" : "08:00:00"}` : null;

function parseCsvRows(text) {
  const rows = [];
  let row = [];
  let cell = "";
  let inQuotes = false;

  for (let index = 0; index < text.length; index += 1) {
    const char = text[index];
    const nextChar = text[index + 1];

    if (char === '"' && inQuotes && nextChar === '"') {
      cell += '"';
      index += 1;
    } else if (char === '"') {
      inQuotes = !inQuotes;
    } else if (char === "," && !inQuotes) {
      row.push(cell.trim());
      cell = "";
    } else if ((char === "\n" || char === "\r") && !inQuotes) {
      if (char === "\r" && nextChar === "\n") index += 1;
      row.push(cell.trim());
      if (row.some(Boolean)) rows.push(row);
      row = [];
      cell = "";
    } else {
      cell += char;
    }
  }

  row.push(cell.trim());
  if (row.some(Boolean)) rows.push(row);

  return rows;
}

function customersFromCsv(text) {
  const rows = parseCsvRows(text);
  if (rows.length < 2) return [];

  const headers = rows[0].map((header) =>
    normalizeText(header).replace(/[^a-z0-9]/g, ""),
  );
  const headerMap = {
    name: ["name", "customer", "customername", "company", "companyname"],
    contactName: ["contact", "contactname", "primarycontact"],
    email: ["email", "emailaddress"],
    phone: ["phone", "phonenumber", "mobile"],
    address: ["address", "street", "streetaddress", "serviceaddress"],
    city: ["city"],
    state: ["state"],
    zip: ["zip", "zipcode", "postalcode"],
    plan: ["plan", "serviceplan"],
    equipment: ["equipment", "system", "unit"],
    lastVisit: ["lastvisit", "lastservice"],
    balance: ["balance", "accountbalance"],
    rating: ["rating", "health", "healthrating"],
    notes: ["notes", "note"],
  };
  const indexFor = (field) =>
    headers.findIndex((header) => headerMap[field].includes(header));

  return rows
    .slice(1)
    .map((row) => {
      const customer = {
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

      Object.keys(headerMap).forEach((field) => {
        const index = indexFor(field);
        if (index >= 0) customer[field] = row[index] || customer[field];
      });

      return customer;
    })
    .filter((customer) => customer.name.trim());
}

function getCloseoutHealth(jobs = []) {
  const closeoutJobs = jobs.filter((job) =>
    pipelineCloseoutStatuses.includes(job.status),
  );
  const totalItems = closeoutJobs.length * closeoutChecklistItems.length;
  const completedItems = closeoutJobs.reduce((sum, job) => {
    const missingCount = Math.min(job.missing?.length || 0, closeoutChecklistItems.length);
    return sum + closeoutChecklistItems.length - missingCount;
  }, 0);
  const completion = totalItems
    ? Math.round((completedItems / totalItems) * 100)
    : 100;

  return {
    jobCount: closeoutJobs.length,
    totalItems,
    completedItems,
    completion,
  };
}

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

/* =========================================================
   3. LAYOUT COMPONENTS
   ========================================================= */

function Sidebar({
  active,
  setActive,
  open,
  setOpen,
  userRole,
  closeoutHealth,
  user,
  refrigerantEnabled = true,
  onLockedBackflow,
  sidebarStyle = "Expanded",
  onSidebarStyleToggle,
}) {
  const availablePages = pagesForRole(userRole);
  const availableNav = nav.filter(([label]) => availablePages.includes(label));
  const showCloseoutHealth = !["TECHNICIAN", "SUPER_ADMIN"].includes(userRole);
  const closeoutCompletion = closeoutHealth?.completion ?? 100;
  const closeoutJobCount = closeoutHealth?.jobCount ?? 0;
  const missingCloseoutItems = Math.max(
    0,
    (closeoutHealth?.totalItems ?? 0) - (closeoutHealth?.completedItems ?? 0),
  );
  const companyName = user?.companyName || "Your Company";
  const isCompact = sidebarStyle === "Compact";
  const refrigerantSubPageLabels = refrigerantSubPages.map(([label]) => label);
  const refrigerantActive =
    active === "Backflow" || refrigerantSubPageLabels.includes(active);
  const [refrigerantExpanded, setBackflowExpanded] = useState(refrigerantActive);
  const showBackflowSubnav = refrigerantActive && refrigerantExpanded;
  const groupedNav = navGroupOrder
    .map((group) => ({
      group,
      items: availableNav.filter((item) => (item[2] || "Work") === group),
    }))
    .filter(({ items }) => items.length);

  const renderNavItem = ([label, iconName]) => {
    const isBackflow = label === "Backflow";
    const isSettings = label === "Settings";
    const isActive =
      active === label ||
      (isBackflow && refrigerantSubPageLabels.includes(active));

    return (
      <div key={label} className="relative">
        <button
          onClick={() => {
            if (isBackflow) {
              if (!refrigerantEnabled) {
                onLockedBackflow?.();
                setOpen(false);
                return;
              }

              const nextExpanded = !refrigerantExpanded;
              setBackflowExpanded(nextExpanded);
              if (nextExpanded && !refrigerantSubPageLabels.includes(active)) {
                setActive("Backflow Assemblies");
              }
            } else {
              setActive(label);
              setBackflowExpanded(false);
              setOpen(false);
            }
          }}
          title={isCompact ? navDisplayLabel(label) : undefined}
          className={classNames(
            "relative flex w-full items-center gap-3 rounded-xl px-4 py-3 text-left text-sm font-medium transition",
            isCompact && "lg:justify-center lg:px-0",
            isActive
              ? "bg-white text-slate-950 ring-1 ring-white/40"
              : "text-slate-300 hover:bg-white/10 hover:text-white",
          )}
        >
          <Icon name={iconName} size={18} />
          <span className={classNames("flex-1", isCompact && "lg:hidden")}>
            {navDisplayLabel(label)}
          </span>
          {isBackflow && (
            <span
              className={classNames(
                "transition",
                isCompact ? "lg:absolute lg:right-1.5 lg:top-1/2 lg:-translate-y-1/2" : "",
                refrigerantExpanded && "rotate-90",
              )}
            >
              <Icon name="chevron" size={15} />
            </span>
          )}
        </button>
        {isSettings && (
          <button
            type="button"
            onClick={() => {
              onSidebarStyleToggle?.();
              setOpen(false);
            }}
            title={isCompact ? "Expand sidebar" : undefined}
            className={classNames(
              "mt-1 flex w-full items-center gap-3 rounded-xl px-4 py-2 text-left text-xs font-semibold text-slate-500 transition hover:bg-white/10 hover:text-slate-200",
              isCompact && "lg:justify-center lg:px-0",
            )}
          >
            <Icon name="menu" size={15} />
            <span className={classNames("flex-1", isCompact && "lg:hidden")}>
              {isCompact ? "Expand menu" : "Compact menu"}
            </span>
          </button>
        )}
        {isBackflow && showBackflowSubnav && (
          <div className={classNames(
            "ml-4 mt-1 space-y-1 border-l border-white/10 pl-3",
            isCompact && "lg:hidden",
          )}>
            {refrigerantSubPages.map(([subLabel, subIcon]) => (
              <button
                key={subLabel}
                onClick={() => {
                  if (!refrigerantEnabled) {
                    onLockedBackflow?.();
                    setOpen(false);
                    return;
                  }

                  setActive(subLabel);
                  setOpen(false);
                }}
                className={classNames(
                  "flex w-full items-center gap-2 rounded-xl px-3 py-2 text-left text-xs font-semibold transition",
                  active === subLabel
                    ? "bg-sky-400/15 text-sky-100"
                    : "text-slate-400 hover:bg-white/10 hover:text-white",
                )}
              >
                <Icon name={subIcon} size={14} />
                {subLabel.replace("Backflow ", "")}
              </button>
            ))}
          </div>
        )}
        {isBackflow && showBackflowSubnav && isCompact && (
          <div className="mt-1 hidden space-y-1 rounded-xl border border-white/10 bg-white/[0.04] p-1 lg:block">
            {refrigerantSubPages.map(([subLabel, subIcon]) => (
              <button
                key={subLabel}
                title={subLabel.replace("Backflow ", "")}
                onClick={() => {
                  if (!refrigerantEnabled) {
                    onLockedBackflow?.();
                    setOpen(false);
                    return;
                  }

                  setActive(subLabel);
                  setOpen(false);
                }}
                className={classNames(
                  "grid h-9 w-full place-items-center rounded-xl transition",
                  active === subLabel
                    ? "bg-sky-400/15 text-sky-100"
                    : "text-slate-400 hover:bg-white/10 hover:text-white",
                )}
              >
                <Icon name={subIcon} size={15} />
              </button>
            ))}
          </div>
        )}
      </div>
    );
  };

  return (
    <aside
      className={classNames(
        "fixed inset-y-0 left-0 z-40 w-72 overflow-hidden bg-slate-950 text-white transition-all duration-300 lg:static lg:translate-x-0",
        isCompact ? "lg:w-24" : "lg:w-72",
        open ? "translate-x-0" : "-translate-x-full",
      )}
    >
      <div className={classNames("flex h-full flex-col overflow-y-auto overscroll-contain", isCompact ? "p-5 lg:p-4" : "p-5")}>
        <div className={classNames("flex items-center justify-between", isCompact && "lg:justify-center")}>
          <div className="flex items-center gap-3">
            <div className="brand-logo-shell grid h-11 w-11 place-items-center rounded-xl bg-white shadow-sm ring-1 ring-white/70">
              <img
                src={valenLogo}
                alt={industryConfig.appName}
                className="h-8 w-8 object-contain drop-shadow-[0_7px_7px_rgba(15,23,42,0.28)]"
              />
            </div>
            <div className={classNames(isCompact && "lg:hidden")}>
              <div className="text-lg font-bold tracking-tight">{industryConfig.appName}</div>
            </div>
          </div>
          <button
            className="rounded-xl p-2 hover:bg-white/10 lg:hidden"
            onClick={() => setOpen(false)}
          >
            <Icon name="x" size={19} />
          </button>
        </div>
        <div className={classNames("mt-7 rounded-xl border border-white/10 bg-white/[0.06] p-4", isCompact && "lg:hidden")}>
          <div className="flex items-center gap-2 text-sm font-semibold">
            <Icon name="sparkles" size={16} className="text-sky-300" />
            {companyName}
          </div>
        </div>
        <nav className="mt-7 space-y-5">
          {groupedNav.map(({ group, items }) => (
            <div key={group} className="space-y-1.5">
              <div className={classNames(
                "px-4 text-[0.68rem] font-bold uppercase tracking-[0.18em] text-slate-500",
                isCompact && "lg:px-0",
              )}>
                <span className={classNames(isCompact && "lg:hidden")}>{group}</span>
                <span
                  aria-hidden="true"
                  className={classNames(
                    "hidden",
                    isCompact && "lg:mx-auto lg:block lg:h-px lg:w-8 lg:rounded-full lg:bg-slate-700/80",
                  )}
                />
              </div>
              {items.map(renderNavItem)}
            </div>
          ))}
        </nav>
        {showCloseoutHealth && (
          <button
            type="button"
            onClick={() => {
              setActive("Dashboard");
              setOpen(false);
            }}
            className={classNames(
              "mt-5 w-full rounded-xl border border-white/10 bg-white/[0.06] p-4 text-left text-white transition hover:border-white/20 hover:bg-white/[0.1]",
              isCompact && "lg:hidden",
            )}
          >
            <div className="flex items-center justify-between">
              <div>
                <div className="text-sm font-bold">Closeout Queue</div>
                <div className="mt-1 text-xs text-slate-400">
                  {closeoutJobCount
                    ? `${jobCountLabel(closeoutJobCount)} in review`
                    : "No closeouts waiting"}
                </div>
              </div>
              <Icon name="chevron-right" size={18} className="text-slate-400" />
            </div>
            <div className="mt-4 grid grid-cols-2 gap-2">
              <div className="rounded-lg bg-slate-950/50 p-3">
                <div className="text-lg font-bold">{missingCloseoutItems}</div>
                <div className="mt-0.5 text-[0.68rem] font-semibold uppercase tracking-[0.14em] text-slate-500">
                  Missing
                </div>
              </div>
              <div className="rounded-lg bg-slate-950/50 p-3">
                <div className="text-lg font-bold">{closeoutCompletion}%</div>
                <div className="mt-0.5 text-[0.68rem] font-semibold uppercase tracking-[0.14em] text-slate-500">
                  Complete
                </div>
              </div>
            </div>
            <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-slate-800">
              <div
                className="h-full rounded-full bg-blue-500"
                style={{ width: `${closeoutCompletion}%` }}
              />
            </div>
          </button>
        )}
      </div>
    </aside>
  );
}

function Header({
  active,
  setOpen,
  onNewJob,
  onLogout,
  user,
  searchQuery,
  onSearchChange,
  searchResults,
  onSearchSelect,
}) {
  const [mobileSearchOpen, setMobileSearchOpen] = useState(false);
  const hasSearch = searchQuery.trim().length > 0;
  const currentDate = new Intl.DateTimeFormat(undefined, {
    weekday: "long",
    month: "long",
    day: "numeric",
  }).format(new Date());
  const displayName =
    [user?.firstName, user?.lastName].filter(Boolean).join(" ").trim() ||
    user?.email;
  const roleLabel = roleLabels[user?.role] || "";
  const isSuperAdmin = user?.role === "SUPER_ADMIN";
  const canCreateJobFromHeader = !["SUPER_ADMIN", "TECHNICIAN"].includes(user?.role);

  return (
    <header className="sticky top-0 z-30 border-b border-slate-200/80 bg-white/90 px-3 py-3 backdrop-blur sm:px-4 lg:px-8">
      <div className="flex flex-wrap items-start justify-between gap-3 sm:items-center">
        <div className="flex min-w-0 flex-1 items-start gap-3 sm:items-center">
          <button
            className="shrink-0 rounded-2xl border border-slate-200 bg-white p-2.5 lg:hidden"
            onClick={() => setOpen(true)}
          >
            <Icon name="menu" size={18} />
          </button>
          <div className="min-w-0">
            <h1 className="truncate text-2xl font-bold tracking-tight text-slate-950">
              {active}
            </h1>
            <p className="max-w-[13rem] text-sm leading-5 text-slate-500 sm:max-w-none">
              {currentDate} • {isSuperAdmin ? "Platform operations" : "Service operations"}
            </p>
          </div>
        </div>
        <div className="flex w-full flex-wrap items-center justify-between gap-2 sm:w-auto sm:shrink-0 sm:justify-end sm:gap-3">
          {user && (
            <div className="max-w-[7.5rem] text-right sm:max-w-none">
              <div className="truncate text-sm font-medium text-slate-600">
                {displayName}
              </div>
              {roleLabel && (
                <div className="text-xs font-semibold text-slate-400">
                  {roleLabel}
                </div>
              )}
            </div>
          )}

          <button
            onClick={onLogout}
            className="rounded-2xl border border-slate-200 bg-white px-3 py-2.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 hover:text-slate-950 sm:px-4"
          >
            Logout
          </button>

          {!isSuperAdmin && (
            <button
              type="button"
              onClick={() => setMobileSearchOpen((open) => !open)}
              className="grid h-11 w-11 place-items-center rounded-2xl border border-slate-200 bg-white text-slate-500 transition hover:bg-slate-50 hover:text-slate-900 md:hidden"
              aria-label="Search"
            >
              <Icon name={mobileSearchOpen ? "x" : "search"} size={18} />
            </button>
          )}

          {!isSuperAdmin && (
          <div className="relative hidden md:block">
            <Icon
              name="search"
              size={17}
              className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400"
            />
            <input
              value={searchQuery}
              onChange={(event) => onSearchChange(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter" && searchResults[0]) {
                  onSearchSelect(searchResults[0]);
                }
                if (event.key === "Escape") {
                  onSearchChange("");
                }
              }}
              className="w-80 rounded-2xl border border-slate-200 bg-slate-50 py-3 pl-10 pr-4 text-sm outline-none transition focus:border-blue-400 focus:bg-white focus:ring-4 focus:ring-blue-50"
              placeholder={`Search ${industryConfig.customerLabelPlural.toLowerCase()}, ${industryConfig.jobLabelPlural.toLowerCase()}, ${industryConfig.technicianLabelPlural.toLowerCase()}...`}
            />
            {hasSearch && (
              <div className="absolute right-0 top-full z-50 mt-2 w-[28rem] overflow-hidden rounded-[1.2rem] border border-slate-200 bg-white shadow-2xl shadow-slate-300/60">
                {searchResults.length ? (
                  <div className="max-h-96 overflow-y-auto p-2">
                    {searchResults.map((result) => (
                      <button
                        key={result.id}
                        onMouseDown={(event) => event.preventDefault()}
                        onClick={() => onSearchSelect(result)}
                        className="flex w-full items-start gap-3 rounded-2xl p-3 text-left transition hover:bg-slate-100"
                      >
                        <div className="mt-0.5 grid h-9 w-9 shrink-0 place-items-center rounded-2xl bg-slate-100 text-slate-600">
                          <Icon name={result.icon} size={16} />
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-3">
                            <div className="truncate text-sm font-bold text-slate-950">
                              {result.title}
                            </div>
                            <Badge tone={result.tone}>{result.type}</Badge>
                          </div>
                          <div className="mt-1 truncate text-xs text-slate-500">
                            {result.meta}
                          </div>
                        </div>
                      </button>
                    ))}
                  </div>
                ) : (
                  <div className="p-5 text-sm text-slate-500">
                    No matches found.
                  </div>
                )}
              </div>
            )}
          </div>
          )}
          {canCreateJobFromHeader && (
            <Button variant="blue" onClick={onNewJob} className="hidden sm:inline-flex">
              <Icon name="plus" size={16} className="mr-2" /> New {industryConfig.jobLabel}
            </Button>
          )}
        </div>
        {!isSuperAdmin && mobileSearchOpen && (
          <div className="relative w-full md:hidden">
            <Icon
              name="search"
              size={17}
              className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400"
            />
            <input
              value={searchQuery}
              onChange={(event) => onSearchChange(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter" && searchResults[0]) {
                  onSearchSelect(searchResults[0]);
                  setMobileSearchOpen(false);
                }
                if (event.key === "Escape") {
                  onSearchChange("");
                  setMobileSearchOpen(false);
                }
              }}
              className="w-full rounded-2xl border border-slate-200 bg-slate-50 py-3 pl-10 pr-4 text-sm outline-none transition focus:border-blue-400 focus:bg-white focus:ring-4 focus:ring-blue-50"
              placeholder={`Search ${industryConfig.customerLabelPlural.toLowerCase()}, ${industryConfig.jobLabelPlural.toLowerCase()}, ${industryConfig.technicianLabelPlural.toLowerCase()}...`}
              autoFocus
            />
            {hasSearch && (
              <div className="absolute left-0 right-0 top-full z-50 mt-2 overflow-hidden rounded-[1.2rem] border border-slate-200 bg-white shadow-2xl shadow-slate-300/60">
                {searchResults.length ? (
                  <div className="max-h-80 overflow-y-auto p-2">
                    {searchResults.map((result) => (
                      <button
                        key={result.id}
                        onMouseDown={(event) => event.preventDefault()}
                        onClick={() => {
                          onSearchSelect(result);
                          setMobileSearchOpen(false);
                        }}
                        className="flex w-full items-start gap-3 rounded-2xl p-3 text-left transition hover:bg-slate-100"
                      >
                        <div className="mt-0.5 grid h-9 w-9 shrink-0 place-items-center rounded-2xl bg-slate-100 text-slate-600">
                          <Icon name={result.icon} size={16} />
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-3">
                            <div className="truncate text-sm font-bold text-slate-950">
                              {result.title}
                            </div>
                            <Badge tone={result.tone}>{result.type}</Badge>
                          </div>
                          <div className="mt-1 truncate text-xs text-slate-500">
                            {result.meta}
                          </div>
                        </div>
                      </button>
                    ))}
                  </div>
                ) : (
                  <div className="p-5 text-sm text-slate-500">
                    No matches found.
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </header>
  );
}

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

  return (
    <ShellCard className="p-5">{content}</ShellCard>
  );
}

/* =========================================================
   4. FEATURE MODULES / PAGES
   ========================================================= */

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

function Dashboard({
  jobs,
  technicians,
  onOpen,
  onOpenInvoiceDraft,
  onNewJob,
  onGoJobs,
  onOpenJobList,
}) {
  const activeJobs = jobs.filter((job) => job.status !== "Paid");
  const todaysScheduledJobs = jobs.filter((job) =>
    job.status !== "Paid" && jobOverlapsDate(job, localDateValue()),
  );
  const invoiceReadyJobs = jobs.filter(
    (job) => job.status === "Ready to Invoice",
  );
  const invoiceReadyPipelineTotal = invoiceReadyJobs.reduce(
    (sum, job) => sum + currencyNumber(job.revenue),
    0,
  );
  const openCallbacks = jobs.filter(
    (job) =>
      job.status !== "Paid" &&
      (job.status === "Needs Review" || job.missing.length > 0),
  );
  const needsReviewJobs = jobs.filter((job) => job.status === "Needs Review");
  const closeoutHealth = getCloseoutHealth(jobs);
  const missingCloseoutItems = closeoutHealth.totalItems - closeoutHealth.completedItems;
  const dashboardSummaryItems = [
    {
      key: "today",
      iconName: "truck",
      label: "Today",
      value: todaysScheduledJobs.length,
      helper: `${jobCountLabel(activeJobs.length)} active`,
      tone: "blue",
      onClick: () => onOpenJobList("today"),
    },
    {
      key: "needsReview",
      iconName: "alert",
      label: "Needs review",
      value: needsReviewJobs.length,
      helper: `${openCallbacks.length} closeout issues`,
      tone: "amber",
      onClick: () => onOpenJobList("needsReview"),
    },
    {
      key: "readyToBill",
      iconName: "dollar",
      label: "Ready to bill",
      value: formatCurrency(invoiceReadyPipelineTotal),
      helper: `${jobCountLabel(invoiceReadyJobs.length)} ready`,
      tone: "green",
      onClick: () => onOpenJobList("readyToBill"),
    },
    {
      key: "closeoutHealth",
      iconName: "shield",
      label: "Missing closeouts",
      value: missingCloseoutItems,
      helper: `${closeoutHealth.completion}% complete`,
      tone: "amber",
      onClick: () => onOpenJobList("closeoutHealth"),
    },
  ];

  return (
    <div className="space-y-6">
      <ShellCard className="dashboard-hero-card overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-blue-100/80 p-5">
          <div>
            <Badge tone="slate">Today</Badge>
            <h2 className="mt-3 text-2xl font-bold tracking-tight text-slate-950">
              Service operations
            </h2>
            <p className="mt-1 text-sm text-slate-500">
              {industryConfig.jobLabelPlural}, closeouts, and billing work that need attention now.
            </p>
          </div>
          <div className="flex w-full flex-wrap gap-3 sm:w-auto">
            <Button variant="blue" onClick={onNewJob} className="flex-1 sm:flex-none">
              <Icon name="plus" size={16} className="mr-2" /> Create {industryConfig.jobLabel}
            </Button>
            <Button variant="secondary" onClick={onGoJobs} className="flex-1 sm:flex-none">
              <Icon name="clipboard" size={16} className="mr-2" /> Review Closeouts
            </Button>
          </div>
        </div>

        <div className="dashboard-summary-grid grid gap-0 divide-y divide-blue-100/70 sm:grid-cols-2 sm:divide-x sm:divide-y-0 xl:grid-cols-4">
          {dashboardSummaryItems.map((item) => (
            <button
              key={item.key}
              type="button"
              onClick={item.onClick}
              className="dashboard-summary-tile group flex min-w-0 items-center gap-4 p-5 text-left transition focus:outline-none focus:ring-4 focus:ring-blue-100"
            >
              <div
                className={classNames(
                  "grid h-11 w-11 shrink-0 place-items-center rounded-xl",
                  item.tone === "green" && "bg-emerald-50 text-emerald-700",
                  item.tone === "amber" && "bg-amber-50 text-amber-700",
                  item.tone === "blue" && "bg-blue-50 text-blue-700",
                )}
              >
                <Icon name={item.iconName} size={20} />
              </div>
              <div className="min-w-0">
                <div className="text-sm font-semibold text-slate-500">
                  {item.label}
                </div>
                <div className="mt-1 text-2xl font-bold tracking-tight text-slate-950">
                  {item.value}
                </div>
                <div className="mt-1 truncate text-xs text-slate-400">
                  {item.helper}
                </div>
              </div>
            </button>
          ))}
        </div>

        <div className="closeout-progress-panel border-t border-blue-100/80 px-5 py-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="text-sm font-semibold text-slate-600">
              Closeout completion
            </div>
            <div className="text-sm font-bold text-slate-950">
              {closeoutHealth.completedItems} of {closeoutHealth.totalItems} items complete
            </div>
          </div>
          <div className="closeout-progress-track mt-3 h-2 overflow-hidden rounded-full">
            <div
              className="closeout-progress-fill h-full rounded-full"
              style={{ width: `${closeoutHealth.completion}%` }}
            />
          </div>
        </div>
      </ShellCard>
      <div className="grid gap-6 xl:grid-cols-[1.25fr_.75fr]">
        <ShellCard className="p-5">
          <div className="mb-5 flex items-center justify-between">
            <div>
              <h2 className="text-lg font-bold text-slate-950">
                Needs Action
              </h2>
              <p className="text-sm text-slate-500">
                {industryConfig.jobLabelPlural} that need review, missing info, or billing action.
              </p>
            </div>
            <Badge tone="slate">Live board</Badge>
          </div>
          <div className="grid gap-3 md:grid-cols-2">
            {jobs
              .filter(
                (j) =>
                  j.status === "Needs Review" ||
                  j.status === "Ready to Invoice" ||
                  j.missing.length,
              )
              .map((job) => (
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
          </div>
        </ShellCard>
        <ShellCard className="p-5">
          <div className="mb-5 flex items-center justify-between">
            <div>
              <h2 className="text-lg font-bold text-slate-950">{industryConfig.technicianLabelPlural}</h2>
              <p className="text-sm text-slate-500">
                Status and closeout reliability.
              </p>
            </div>
            <Badge tone="green">{technicians.length} active</Badge>
          </div>
          <div className="space-y-3">
            {technicians.map((tech) => {
              const assignedJobs = technicianAssignedJobs(jobs, tech);
              const closeoutStats = technicianCloseoutStats(jobs, tech);

              return (
              <div
                key={tech.id}
                className="rounded-xl border border-slate-100 bg-slate-50 p-4"
              >
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <div className="grid h-11 w-11 place-items-center rounded-xl bg-white font-bold text-slate-700 ring-1 ring-slate-200">
                      {tech.name
                        .split(" ")
                        .map((n) => n[0])
                        .join("")}
                    </div>
                    <div>
                      <div className="text-sm font-bold text-slate-950">
                        {tech.name}
                      </div>
                      <div className="text-xs text-slate-500">
                        {tech.availability} • {jobCountLabel(assignedJobs.length)}
                      </div>
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="text-sm font-bold text-slate-950">
                      {closeoutStats.score}%
                    </div>
                    <div className="text-xs text-slate-400">score</div>
                  </div>
                </div>
                <div className="mt-3 h-3 overflow-hidden rounded-full bg-white/20">
                  <div
                    className="h-full rounded-full bg-blue-600"
                    style={{ width: `${closeoutStats.score}%` }}
                  />
                </div>
                <div className="mt-2 text-xs text-slate-500">
                  {closeoutStats.totalItems
                    ? `${closeoutStats.completedItems} of ${closeoutStats.totalItems} closeout items complete`
                    : "No closeout items yet"}
                </div>
              </div>
              );
            })}
          </div>
        </ShellCard>
      </div>
    </div>
  );
}

function LazyFallback({ label = "Loading...", isDark = false }) {
  return (
    <div
      className={classNames(
        "grid min-h-40 place-items-center rounded-xl border p-6 text-sm font-semibold",
        isDark
          ? "border-slate-700 bg-slate-900 text-slate-300 shadow-xl shadow-slate-950/20"
          : "border-slate-200 bg-white text-slate-500",
      )}
    >
      <span className={classNames("animate-pulse", isDark ? "text-slate-300" : "text-slate-500")}>
        {label}
      </span>
    </div>
  );
}

function fullNameForUser(user) {
  return [user?.firstName, user?.lastName].filter(Boolean).join(" ").trim();
}

function customerServiceAddress(customer) {
  return [customer?.address, customer?.city, customer?.state, customer?.zip]
    .filter(Boolean)
    .join(", ");
}

function technicianForUser(user, technicians) {
  const email = normalizeText(user?.email);
  const fullName = normalizeText(fullNameForUser(user));

  return technicians.find(
    (technician) =>
      normalizeText(technician.email) === email ||
      normalizeText(technician.name) === fullName,
  );
}

function technicianFromUser(user) {
  return {
    id: `user-${user.id}`,
    userId: user.id,
    name: fullNameForUser(user) || user.email,
    role: "Technician",
    email: user.email || "",
    phone: "",
    availability: "Mon-Fri",
    serviceArea: "",
    score: 0,
    defaultWindow: "",
    routeStartAddress: "",
    notes: "Created from accepted technician invite.",
    linkedUser: true,
  };
}

function mergeTechniciansWithUsers(technicians = [], users = [], currentUser = null) {
  const technicianUsers = [...users, currentUser]
    .filter(Boolean)
    .filter(
      (user, index, all) =>
        user.role === "TECHNICIAN" &&
        user.status !== "SUSPENDED" &&
        all.findIndex((item) => item.id === user.id) === index,
    );

  return technicianUsers.reduce((items, user) => {
    const email = normalizeText(user.email);
    const fullName = normalizeText(fullNameForUser(user));
    const existing = items.find(
      (technician) =>
        normalizeText(technician.email) === email ||
        normalizeText(technician.name) === fullName,
    );

    if (existing) return items;

    return [technicianFromUser(user), ...items];
  }, technicians);
}

function jobsForTechnician(jobs, technician, user) {
  if (user?.id) {
    return jobs.filter((job) => job.assignedUserId === user.id);
  }

  const technicianName = normalizeText(technician?.name || fullNameForUser(user));
  if (!technicianName) return [];

  return jobs.filter((job) => normalizeText(job.tech) === technicianName);
}

function TechnicianDashboard({
  jobs,
  technician,
  companyAddress = "",
  onOpen,
  onGoCustomers,
  onRouteOrderChange,
}) {
  const activeJobs = jobs.filter((job) => job.status !== "Paid");
  const pendingNeeds = activeJobs.filter(
    (job) => job.status === "Needs Review" || job.missing.length > 0,
  );
  const technicianRouteStartAddress = technician?.routeStartAddress || "";
  const routeStartAddress = technicianRouteStartAddress || companyAddress || "";
  const routeStartHelper = technicianRouteStartAddress
    ? `Starts at ${industryConfig.technicianLabel.toLowerCase()} address`
    : companyAddress
      ? "Starts at company address"
      : `Starts at first ${industryConfig.jobLabel.toLowerCase()}`;
  const jobsSectionRef = useRef(null);
  const routeSectionRef = useRef(null);
  const pendingNeedsSectionRef = useRef(null);
  const scrollToSection = (sectionRef) => {
    sectionRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  return (
    <div className="min-w-0 space-y-6 overflow-hidden">
      <section className="rounded-xl border border-slate-200 bg-white p-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <Badge tone="slate">{industryConfig.technicianLabel} Dashboard</Badge>
            <h2 className="mt-3 text-2xl font-bold tracking-tight text-slate-950">
              {technician?.name ? `${technician.name}'s route` : "Today's route"}
            </h2>
            <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-500">
              Your assigned {industryConfig.jobLabelPlural.toLowerCase()}, route map, and {industryConfig.jobLabel.toLowerCase()} needs for today.
            </p>
          </div>
          <Button variant="secondary" onClick={onGoCustomers}>
            <Icon name="users" size={16} className="mr-2" /> {industryConfig.customerLabelPlural}
          </Button>
        </div>
      </section>

      <div className="grid gap-4 md:grid-cols-3">
        <StatCard
          iconName="truck"
          label={`Today's ${industryConfig.jobLabelPlural}`}
          value={activeJobs.length}
          helper={`${pendingNeeds.length} need attention`}
          onClick={() => scrollToSection(jobsSectionRef)}
        />
        <StatCard
          iconName="map"
          label="Route Stops"
          value={activeJobs.filter((job) => job.address).length}
          helper={routeStartHelper}
          tone="slate"
          onClick={() => scrollToSection(routeSectionRef)}
        />
        <StatCard
          iconName="alert"
          label="Pending Needs"
          value={pendingNeeds.length}
          helper={`Missing ${industryConfig.jobLabel.toLowerCase()} details`}
          tone="amber"
          onClick={() => scrollToSection(pendingNeedsSectionRef)}
        />
      </div>

      <div
        ref={jobsSectionRef}
        className="grid min-w-0 scroll-mt-28 gap-6 xl:grid-cols-[minmax(0,0.85fr)_minmax(0,1.15fr)]"
      >
        <ShellCard className="overflow-hidden p-5">
          <div className="mb-5 flex min-w-0 flex-wrap items-start justify-between gap-3">
            <div className="min-w-0">
              <h2 className="text-lg font-bold text-slate-950">My {industryConfig.jobLabelPlural}</h2>
              <p className="text-sm text-slate-500">
                {industryConfig.jobLabelPlural} assigned to you for today.
              </p>
            </div>
            <Badge tone="green">{activeJobs.length} assigned</Badge>
          </div>
          <div className="min-w-0 space-y-3">
            {activeJobs.map((job) => (
              <JobCard key={job.id} job={job} onOpen={onOpen} />
            ))}
            {!activeJobs.length && (
              <div className="rounded-xl border border-dashed border-slate-200 p-6 text-sm text-slate-500">
                No {industryConfig.jobLabelPlural.toLowerCase()} are assigned to you today.
              </div>
            )}
          </div>
        </ShellCard>

        <div ref={routeSectionRef} className="min-w-0 scroll-mt-28">
          <DispatchView
            jobs={activeJobs}
            onOpen={onOpen}
            onRouteOrderChange={onRouteOrderChange}
            routeStartAddress={routeStartAddress}
            technicians={technician ? [technician] : []}
            routeOriginMode="technician"
          />
        </div>
      </div>

      <div ref={pendingNeedsSectionRef} className="scroll-mt-28">
        <ShellCard className="overflow-hidden p-5">
          <div className="mb-5 flex min-w-0 flex-wrap items-start justify-between gap-3">
            <div className="min-w-0">
              <h2 className="text-lg font-bold text-slate-950">Pending Needs</h2>
              <p className="text-sm text-slate-500">
                Items that need attention before closeout.
              </p>
            </div>
            <Badge tone="amber">{pendingNeeds.length} open</Badge>
          </div>
          <div className="grid min-w-0 gap-3 md:grid-cols-2">
            {pendingNeeds.map((job) => (
              <JobCard key={job.id} job={job} onOpen={onOpen} />
            ))}
            {!pendingNeeds.length && (
              <div className="rounded-xl border border-dashed border-slate-200 p-6 text-sm text-slate-500 md:col-span-2">
                No pending needs for your assigned {industryConfig.jobLabelPlural.toLowerCase()}.
              </div>
            )}
          </div>
        </ShellCard>
      </div>
    </div>
  );
}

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
function Toast({ message, tone, onClose }) {
  const normalizedMessage = String(message || "").toLowerCase();
  const parsedMessage = (() => {
    try {
      return JSON.parse(message);
    } catch {
      return null;
    }
  })();
  const parsedStatusCode = Number(parsedMessage?.statusCode || 0);
  const inferredTone =
    tone ||
    (parsedStatusCode >= 400 ||
    normalizedMessage.includes("could not") ||
    normalizedMessage.includes("failed") ||
    normalizedMessage.includes("error") ||
    normalizedMessage.includes("not verified") ||
    normalizedMessage.includes("timed out")
      ? "red"
      : normalizedMessage.includes("testing")
        ? "blue"
        : "green");
  const toneClass =
    inferredTone === "red"
      ? "bg-red-500"
      : inferredTone === "blue"
        ? "bg-blue-600"
        : "bg-emerald-500";
  const iconName = inferredTone === "red" ? "alert" : inferredTone === "blue" ? "send" : "check";
  const detail =
    inferredTone === "red"
      ? "Check the settings and try again."
      : inferredTone === "blue"
        ? "Testing SMTP connection."
        : "Data updated successfully.";

  useEffect(() => {
    const timer = setTimeout(onClose, 2600);
    return () => clearTimeout(timer);
  }, [onClose]);

  return (
    <div className="fixed bottom-5 right-5 z-[70] max-w-sm rounded-[1.2rem] border border-slate-200 bg-white p-4 shadow-2xl shadow-slate-300/70">
      <div className="flex items-start gap-3">
        <div
          className={classNames(
            "grid h-9 w-9 place-items-center rounded-2xl text-white",
            toneClass,
          )}
        >
          <Icon name={iconName} size={18} />
        </div>
        <div className="flex-1">
          <div className="text-sm font-bold text-slate-950">{message}</div>
          <div className="mt-1 text-xs text-slate-500">
            {detail}
          </div>
        </div>
        <button
          onClick={onClose}
          className="rounded-xl p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
        >
          <Icon name="x" size={16} />
        </button>
      </div>
    </div>
  );
}

function openDocumentEmail({
  type,
  recipient,
  publicId,
  customerName,
  value,
  validUntil,
  equipment,
  recommendedWork,
  terms,
  note,
  companyName = "Your service company",
  emailSignature = "Thank you,",
}) {
  const isEstimate = type === "Estimate";
  const subject = `${type} ${publicId || ""} from ${companyName}`.trim();
  const details = isEstimate
    ? [
        ["Customer", customerName],
        ["Amount", value],
        ["Valid For", validUntil],
        ["Plumbing System", equipment],
      ]
    : [
        ["Customer", customerName],
        ["Amount", value],
        ["Terms", terms],
      ];
  const notes = isEstimate ? recommendedWork : note;
  const action = isEstimate
    ? "Reply to approve this estimate or ask a question."
    : "Reply if you need any changes to this invoice.";
  const intro = isEstimate
    ? "Your service estimate is ready for review."
    : "Your invoice is ready for payment.";

  const body = [
    `Hi ${customerName || "there"},`,
    "",
    intro,
    "",
    "Summary",
    ...details
      .filter(([, detail]) => detail)
      .map(([label, detail]) => `${label}: ${detail}`),
    "",
    ...(notes ? ["Notes", notes, ""] : []),
    action,
    "",
    emailSignature,
  ].join("\n");

  window.location.href = `mailto:${recipient}?subject=${encodeURIComponent(
    subject,
  )}&body=${encodeURIComponent(body)}`;
}

function downloadBlob(blob, fileName) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

function invoicePdfSettings(settings) {
  return {
    companyName: settings.companyName,
    replyToEmail: settings.replyToEmail,
    phone: settings.phone,
    serviceArea: settings.serviceArea,
    invoiceLogoDataUrl: settings.invoiceLogoDataUrl,
    invoiceTemplate: settings.invoiceTemplate,
    invoiceHeading: settings.invoiceHeading,
    invoiceNumberPrefix: settings.invoiceNumberPrefix,
    invoiceAccentColor: settings.invoiceAccentColor,
    invoiceTerms: settings.invoiceTerms,
    invoiceNote: settings.invoiceNote,
    invoicePaymentInstructions: settings.invoicePaymentInstructions,
    invoiceFooterText: settings.invoiceFooterText,
  };
}

function estimatePdfSettings(settings) {
  return {
    companyName: settings.companyName,
    replyToEmail: settings.replyToEmail,
    phone: settings.phone,
    serviceArea: settings.serviceArea,
    invoiceLogoDataUrl: settings.invoiceLogoDataUrl,
    invoiceAccentColor: settings.invoiceAccentColor,
    estimateExpiration: settings.estimateExpiration,
    estimateTerms: settings.estimateTerms,
    invoiceFooterText: settings.invoiceFooterText,
  };
}

async function createBackendEstimatePdf(estimate, settings) {
  const estimateId = estimate.dbId || estimate.id;
  const estimateNumber = estimate.publicId || estimate.id;
  const { blob, fileName, pdfRecord } = await downloadEstimatePdfApi(
    estimateId,
    estimatePdfSettings(settings),
  );

  return {
    blob,
    record: pdfRecord || {
      fileName,
      generatedAt: new Date().toISOString(),
      estimateId,
      estimateNumber,
    },
  };
}

async function downloadEstimatePdf(estimate, settings) {
  const { blob, record } = await createBackendEstimatePdf(estimate, settings);
  downloadBlob(blob, record.fileName);
  return record;
}

async function createBackendInvoicePdf(invoice, settings) {
  const invoiceId = invoice.dbId || invoice.id;
  const invoiceNumber = invoice.publicId || invoice.id;
  const { blob, fileName, pdfRecord } = await downloadInvoicePdfApi(
    invoiceId,
    invoicePdfSettings(settings),
  );

  return {
    blob,
    record: pdfRecord || {
      fileName,
      generatedAt: new Date().toISOString(),
      invoiceId,
      invoiceNumber,
    },
  };
}

async function downloadInvoicePdf(invoice, settings) {
  const { blob, record } = await createBackendInvoicePdf(invoice, settings);
  downloadBlob(blob, record.fileName);
  return record;
}

/* =========================================================
   5. MODAL COMPONENTS
   ========================================================= */

function QuickBooksInvoiceImportModal({
  preview,
  onClose,
  onCommit,
  isImporting = false,
}) {
  const rows = preview?.rows || [];
  const importableIds = rows
    .filter((row) => ["create", "update"].includes(row.action))
    .map((row) => row.quickBooksInvoiceId);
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
              Pull invoices from QuickBooks
            </h2>
            <p className="mt-1 text-sm text-slate-500">
              Review the invoice records Valen found before anything is imported.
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
                <th className="p-4 font-bold">Invoice</th>
                <th className="p-4 font-bold">Customer</th>
                <th className="p-4 font-bold">Status</th>
                <th className="p-4 font-bold">Amount</th>
                <th className="p-4 font-bold">Match</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.quickBooksInvoiceId} className="border-t border-slate-100">
                  <td className="p-4">
                    <input
                      type="checkbox"
                      checked={selectedIds.has(row.quickBooksInvoiceId)}
                      disabled={!["create", "update"].includes(row.action) || isImporting}
                      onChange={() => toggleSelected(row.quickBooksInvoiceId)}
                      className="h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                      aria-label={`Import ${row.publicId}`}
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
                  <td className="p-4 font-bold text-slate-950">{row.publicId}</td>
                  <td className="p-4 text-slate-600">{row.customerName || "—"}</td>
                  <td className="p-4 text-slate-600">{row.status || row.paymentStatus || "—"}</td>
                  <td className="p-4 font-bold text-slate-950">{row.value || "—"}</td>
                  <td className="p-4 text-slate-600">
                    {row.existingInvoice
                      ? `${row.matchReason}: ${row.existingInvoice.publicId}`
                      : row.action === "possible_duplicate"
                        ? "Skipped until reviewed"
                        : "—"}
                  </td>
                </tr>
              ))}
              {!rows.length && (
                <tr>
                  <td className="px-4 py-8 text-center text-sm text-slate-500" colSpan={7}>
                    No invoices found.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 p-6">
          <p className="max-w-2xl text-xs font-semibold text-slate-500">
            {summary.possibleDuplicate
              ? `${selectedCount} of ${importableCount} selected. ${summary.possibleDuplicate} possible duplicate invoice${summary.possibleDuplicate === 1 ? "" : "s"} will be skipped until reviewed manually.`
              : preview?.hasMore
                ? "Showing the first batch of QuickBooks invoices."
                : `${selectedCount} of ${importableCount} invoice${importableCount === 1 ? "" : "s"} selected for import.`}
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

function LockedFeatureModal({ userRole, onClose, onOpenBilling }) {
  const canManageBilling = userRole === "ADMIN";

  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-slate-950/60 p-4">
      <div className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-2xl">
        <div className="flex items-start justify-between gap-4">
          <div>
            <Badge tone="amber">Feature Disabled</Badge>
            <h2 className="mt-3 text-xl font-bold text-slate-950">
              Backflow tracking is locked
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
            aria-label="Close"
          >
            <Icon name="x" size={18} />
          </button>
        </div>

        <p className="mt-3 text-sm leading-6 text-slate-500">
          Backflow tracking is part of the Pro Plan. Upgrade this company to unlock refrigerant usage, cylinder tracking, compliance reports, and audit packets.
        </p>

        <div className="mt-5 flex flex-wrap justify-end gap-2">
          <Button type="button" variant="secondary" onClick={onClose}>
            Not Now
          </Button>
          <Button
            type="button"
            variant="blue"
            onClick={onOpenBilling}
            disabled={!canManageBilling}
          >
            {canManageBilling ? "Open Billing Settings" : "Ask an Admin"}
          </Button>
        </div>
      </div>
    </div>
  );
}

/* =========================================================
   6. APP STATE + PAGE ROUTING
   ========================================================= */

export default function App() {
  const navigate = useNavigate();
  const location = useLocation();
  const isLegalPath = ["/privacy", "/eula"].includes(location.pathname);
  const [token, setToken] = useState(getAuthToken());
  const [checkingAuth, setCheckingAuth] = useState(true);
  const [authMessage, setAuthMessage] = useState("");
  const [user, setUser] = useState(null);
  const [users, setUsers] = useState([]);
  const [settings, setSettings] = useState(defaultSettings);
  const [settingsLoaded, setSettingsLoaded] = useState(false);
  const [emailSettings, setEmailSettings] = useState(defaultEmailSettings);
  const [features, setFeatures] = useState(defaultFeatureState);
  const [billingStatus, setBillingStatus] = useState(defaultBillingStatus);
  const [superAdminStats, setSuperAdminStats] = useState(null);
  const [superAdminNotificationConfig, setSuperAdminNotificationConfig] = useState(null);
  const [twoFactorStatus, setTwoFactorStatus] = useState(null);
  const [twoFactorSetup, setTwoFactorSetup] = useState(null);
  const [isLoadingSuperAdminStats, setIsLoadingSuperAdminStats] = useState(false);
  const [quickBooksStatus, setQuickBooksStatus] = useState(defaultQuickBooksStatus);
  const [quickBooksDiagnostics, setQuickBooksDiagnostics] = useState(defaultQuickBooksDiagnostics);
  const [isLoadingQuickBooksDiagnostics, setIsLoadingQuickBooksDiagnostics] = useState(false);
  const [replayingQuickBooksWebhookEventId, setReplayingQuickBooksWebhookEventId] = useState("");
  const [isStartingCheckout, setIsStartingCheckout] = useState(false);
  const [isOpeningBillingPortal, setIsOpeningBillingPortal] = useState(false);
  const [isTestingEmailSettings, setIsTestingEmailSettings] = useState(false);
  const [isPreviewingInvoicePdf, setIsPreviewingInvoicePdf] = useState(false);
  const [active, setActive] = useState(defaultSettings.defaultLandingPage);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [jobs, setJobs] = useState([]);
  const [technicians, setTechnicians] = useState([]);
  const [customers, setCustomers] = useState([]);
  const [refrigerantAssemblies, setBackflowAssemblies] = useState([]);
  const [refrigerantCylinders, setBackflowCylinders] = useState([]);
  const [refrigerantEvents, setBackflowEvents] = useState([]);
  const [refrigerantAuditLog, setBackflowAuditLog] = useState([]);
  const [isLoadingBackflows, setIsLoadingBackflows] = useState(false);
  const [creatingBackflowAsset, setCreatingBackflowAsset] = useState(false);
  const [editingBackflowAsset, setEditingBackflowAsset] = useState(null);
  const [creatingBackflowCylinder, setCreatingBackflowCylinder] = useState(false);
  const [editingBackflowCylinder, setEditingBackflowCylinder] = useState(null);
  const [recordingBackflowEventDraft, setRecordingBackflowEventDraft] = useState(null);
  const [editingBackflowEvent, setEditingBackflowEvent] = useState(null);
  const [viewingBackflowEvent, setViewingBackflowEvent] = useState(null);
  const [editingEstimate, setEditingEstimate] = useState(null);
  const [showEstimateModal, setShowEstimateModal] = useState(false);
  const [editingInvoice, setEditingInvoice] = useState(null);
  const [selectedJob, setSelectedJob] = useState(null);
  const [creating, setCreating] = useState(false);
  const [creatingTechnician, setCreatingTechnician] = useState(false);
  const [editingTechnician, setEditingTechnician] = useState(null);
  const [creatingCustomer, setCreatingCustomer] = useState(false);
  const [customerDraft, setCustomerDraft] = useState(null);
  const [pendingCustomerJob, setPendingCustomerJob] = useState(null);
  const [editingCustomer, setEditingCustomer] = useState(null);
  const [quickBooksCustomerImportPreview, setQuickBooksCustomerImportPreview] = useState(null);
  const [isPreviewingQuickBooksCustomers, setIsPreviewingQuickBooksCustomers] = useState(false);
  const [isImportingQuickBooksCustomers, setIsImportingQuickBooksCustomers] = useState(false);
  const [quickBooksInvoiceImportPreview, setQuickBooksInvoiceImportPreview] = useState(null);
  const [isPreviewingQuickBooksInvoices, setIsPreviewingQuickBooksInvoices] = useState(false);
  const [isImportingQuickBooksInvoices, setIsImportingQuickBooksInvoices] = useState(false);
  const [creatingInvoice, setCreatingInvoice] = useState(false);
  const [invoiceDraft, setInvoiceDraft] = useState(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [focusedJobListKey, setFocusedJobListKey] = useState("");
  const [toast, setToast] = useState(null);
  const [lockedFeaturePrompt, setLockedFeaturePrompt] = useState(null);
  const [settingsInitialTab, setSettingsInitialTab] = useState("");
  const [settingsTabRequestId, setSettingsTabRequestId] = useState(0);
  const {
    estimates,
    hydrateEstimates,
    mapEstimate,
    resetEstimates,
    setEstimates,
  } = useEstimates({
    active,
    checkingAuth,
    setToast,
    token,
    user,
  });
  const {
    hydrateInvoices,
    invoices,
    mapInvoice,
    refreshInvoices,
    resetInvoices,
    setInvoices,
  } = useInvoices({
    active,
    checkingAuth,
    setToast,
    token,
    user,
  });

  useEffect(() => {
    if (!window.matchMedia("(max-width: 1023px)").matches) return;

    const frameId = window.requestAnimationFrame(() => {
      window.scrollTo({ top: 0, left: 0, behavior: "auto" });
    });

    return () => window.cancelAnimationFrame(frameId);
  }, [active]);

  useEffect(() => {
    document.body.classList.toggle("overflow-hidden", sidebarOpen);

    return () => {
      document.body.classList.remove("overflow-hidden");
    };
  }, [sidebarOpen]);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const quickBooksResult = params.get("quickbooks");
    if (!quickBooksResult) return;

    const frameId = window.requestAnimationFrame(() => {
      setActive("Settings");
      if (quickBooksResult === "connected") {
        setToast("QuickBooks connected");
        refreshQuickBooksStatus();
      } else if (quickBooksResult === "error") {
        setToast(params.get("message") || "QuickBooks connection failed");
      }
    });

    params.delete("quickbooks");
    params.delete("message");
    params.delete("mode");
    const nextUrl = `${window.location.pathname}${params.toString() ? `?${params}` : ""}`;
    window.history.replaceState({}, "", nextUrl);

    return () => window.cancelAnimationFrame(frameId);
  }, []);

  const resetCompanyState = () => {
    setUsers([]);
    setSettings(defaultsForUser(null));
    setSettingsLoaded(false);
    setEmailSettings(defaultEmailSettings);
    setFeatures(defaultFeatureState);
    setSuperAdminStats(null);
    setIsLoadingSuperAdminStats(false);
    setQuickBooksStatus(defaultQuickBooksStatus);
    setQuickBooksDiagnostics(defaultQuickBooksDiagnostics);
    setReplayingQuickBooksWebhookEventId("");
    resetInvoices();
    resetEstimates();
    setJobs([]);
    setTechnicians([]);
    setCustomers([]);
    setBackflowAssemblies([]);
    setBackflowCylinders([]);
    setBackflowEvents([]);
    setBackflowAuditLog([]);
    setCreatingBackflowAsset(false);
    setEditingBackflowAsset(null);
    setCreatingBackflowCylinder(false);
    setEditingBackflowCylinder(null);
    setRecordingBackflowEventDraft(null);
    setEditingBackflowEvent(null);
    setViewingBackflowEvent(null);
  };

  const refreshBackflowAssemblies = useCallback(async (options = {}) => {
    if (!token || !user || !["ADMIN", "SERVICE_MANAGER"].includes(user.role)) return;

    setIsLoadingBackflows(true);
    try {
      const [assetData, cylinderData, eventData, auditData] = await Promise.all([
        getBackflowAssembliesApi(),
        getBackflowCylindersApi({ limit: 200 }),
        getBackflowEventsApi(),
        getBackflowAuditLogApi({ limit: 25 }),
      ]);
      setBackflowAssemblies(assetData.items || []);
      setBackflowCylinders(cylinderData.items || []);
      setBackflowEvents(eventData.items || []);
      setBackflowAuditLog(auditData.items || []);
    } catch (err) {
      console.error(err);
      if (!options.quiet) {
        setToast(err.message || "Could not load backflow assemblies");
      }
    } finally {
      setIsLoadingBackflows(false);
    }
  }, [token, user]);

  useEffect(() => {
    if (!refrigerantSubPages.some(([label]) => label === active)) return;

    const frameId = window.requestAnimationFrame(() => {
      refreshBackflowAssemblies({ quiet: true });
    });

    return () => window.cancelAnimationFrame(frameId);
  }, [active, refreshBackflowAssemblies]);

  useEffect(() => {
    if (user?.companyId) {
      localStorage.setItem(companyStorageKey(settingsStorageKey, user), JSON.stringify(settings));
    }
    document.body.classList.toggle("app-dark-body", settings.theme === "dark");
  }, [settings, user]);

  useEffect(() => {
    if (!token || checkingAuth || !settingsLoaded) return;

    const timeout = setTimeout(() => {
      saveAppSettingsApi(settings).catch((err) => {
        console.error(err);
      });
    }, 500);

    return () => clearTimeout(timeout);
  }, [settings, token, checkingAuth, settingsLoaded]);

  async function handleLogin(newToken) {
    setAuthMessage("");
    setToken(newToken);

    const data = await getMe();
    setUser(data.user);

    navigate("/dashboard");
  }

  useEffect(() => {
    async function verifyAuth() {
      const savedToken = getAuthToken();

      if (!savedToken) {
        const refreshed = await refreshSessionApi();

        if (!refreshed?.token) {
          setCheckingAuth(false);
          return;
        }

        setUser(refreshed.user);
        setToken(refreshed.token);
        setCheckingAuth(false);
        return;
      }

      try {
        const data = await getMe();
        setUser(data.user);
        setToken(savedToken);
      } catch {
        clearAuthToken();
        setToken(null);
        if (!isLegalPath) {
          navigate("/login");
        }
      } finally {
        setCheckingAuth(false);
      }
    }

    verifyAuth();
  }, [isLegalPath, navigate]);

  async function handleLogout() {
    await logoutApi();
    setToken(null);
    setUser(null);
    resetCompanyState();
    setAuthMessage("Session expired. Please log in again.");
    navigate("/login");
  }

  async function refreshSuperAdminStats(options = {}) {
    setIsLoadingSuperAdminStats(true);
    try {
      const [stats, notificationConfig] = await Promise.all([
        getSuperAdminStatsApi(),
        getSuperAdminNotificationConfigApi(),
      ]);
      const twoFactor = await getTwoFactorStatusApi();
      setSuperAdminStats(stats);
      setSuperAdminNotificationConfig(notificationConfig);
      setTwoFactorStatus(twoFactor);
      if (twoFactor.enabled) {
        setTwoFactorSetup(null);
      }
    } catch (err) {
      console.error(err);
      if (!options.quiet) {
        setToast(err.message || "Could not load platform stats");
      }
    } finally {
      setIsLoadingSuperAdminStats(false);
    }
  }

  async function sendSuperAdminNotificationTest() {
    setIsLoadingSuperAdminStats(true);
    try {
      const result = await sendSuperAdminNotificationTestApi();
      setSuperAdminNotificationConfig(result.result || null);
      const sent = result.result?.sent || 0;
      const failed = result.result?.failed || 0;
      const failure = result.result?.failures?.[0];
      setToast(
        failed
          ? failure?.responseText || failure?.message || `Notification test failed: ${failed} failed`
          : `Notification test sent: ${sent} delivered`,
      );
    } catch (err) {
      console.error(err);
      setToast(err.message || "Could not send notification test");
    } finally {
      setIsLoadingSuperAdminStats(false);
    }
  }

  async function startTwoFactorSetup() {
    setIsLoadingSuperAdminStats(true);
    try {
      const setup = await startTwoFactorSetupApi();
      setTwoFactorSetup(setup);
      setTwoFactorStatus((current) => ({ ...(current || {}), enabled: false, pendingSetup: true }));
      setToast("Two-factor setup started");
    } catch (err) {
      console.error(err);
      setToast(err.message || "Could not start two-factor setup");
    } finally {
      setIsLoadingSuperAdminStats(false);
    }
  }

  async function enableTwoFactor(code) {
    setIsLoadingSuperAdminStats(true);
    try {
      const status = await enableTwoFactorApi(code);
      setTwoFactorStatus(status);
      setTwoFactorSetup(null);
      setUser((current) => (current ? { ...current, twoFactorEnabled: true } : current));
      setToast("Two-factor authentication enabled");
    } catch (err) {
      console.error(err);
      setToast(err.message || "Could not enable two-factor authentication");
    } finally {
      setIsLoadingSuperAdminStats(false);
    }
  }

  async function disableTwoFactor(password, code) {
    setIsLoadingSuperAdminStats(true);
    try {
      const status = await disableTwoFactorApi(password, code);
      setTwoFactorStatus(status);
      setTwoFactorSetup(null);
      setUser((current) => (current ? { ...current, twoFactorEnabled: false } : current));
      setToast("Two-factor authentication disabled");
    } catch (err) {
      console.error(err);
      setToast(err.message || "Could not disable two-factor authentication");
    } finally {
      setIsLoadingSuperAdminStats(false);
    }
  }

  async function approveCompany(companyId, options = {}) {
    if (options.billingOverride) {
      const confirmed = window.confirm(
        "Approve this company without payment? This will mark the account as comped and activate the pending admin.",
      );
      if (!confirmed) return;
    }

    try {
      const result = await approveCompanyApi(companyId, options);
      await refreshSuperAdminStats({ quiet: true });
      setToast(
        result.billingOverride
          ? `${result.approvedAdminCount || 0} admin approved without payment`
          : `${result.approvedAdminCount || 0} admin approved`,
      );
    } catch (err) {
      console.error(err);
      setToast(err.message || "Could not approve company");
    }
  }

  async function denyCompany(company) {
    const pendingCount = company?.pendingAdmins?.length || 0;
    const confirmed = window.confirm(
      `Deny ${pendingCount} pending admin request${pendingCount === 1 ? "" : "s"} for ${company.name}?`,
    );
    if (!confirmed) return;

    try {
      const result = await denyCompanyApi(company.id);
      await refreshSuperAdminStats({ quiet: true });
      setToast(`${result.deniedAdminCount || 0} admin request denied`);
    } catch (err) {
      console.error(err);
      setToast(err.message || "Could not deny company request");
    }
  }

  async function denyCompanyUser(company, admin) {
    const adminName = [admin.firstName, admin.lastName].filter(Boolean).join(" ") || admin.email;
    const confirmed = window.confirm(`Deny ${adminName}'s request for ${company.name}?`);
    if (!confirmed) return;

    try {
      await denyCompanyUserApi(company.id, admin.id);
      await refreshSuperAdminStats({ quiet: true });
      setToast("User request denied");
    } catch (err) {
      console.error(err);
      setToast(err.message || "Could not deny user request");
    }
  }

  async function deleteCompany(company) {
    const confirmed = window.confirm(
      `Permanently delete ${company.name} and all of its users, customers, jobs, estimates, invoices, settings, and integrations? This cannot be undone.`,
    );
    if (!confirmed) return;

    try {
      const result = await deleteCompanyApi(company.id);
      await refreshSuperAdminStats({ quiet: true });
      setToast(`${result.companyName || company.name} deleted`);
    } catch (err) {
      console.error(err);
      setToast(err.message || "Could not delete company");
    }
  }

  useEffect(() => {
    if (!token || checkingAuth || user?.role !== "SUPER_ADMIN") return;

    const frameId = window.requestAnimationFrame(() => {
      setActive("Platform");
      setSettingsLoaded(true);
      refreshSuperAdminStats();
    });

    return () => window.cancelAnimationFrame(frameId);
  }, [token, checkingAuth, user]);

  useEffect(() => {
    if (!token || checkingAuth || !user) return;
    if (user.role === "SUPER_ADMIN") return;

    async function loadData() {
      try {
        const canLoadOfficeData = ["ADMIN", "SERVICE_MANAGER", "BOOKKEEPER"].includes(
          user.role,
        );
        const canLoadAdminFeatureData = user.role === "ADMIN";
        const canManageTechnicians = ["ADMIN", "SERVICE_MANAGER"].includes(user.role);
        const canLoadCustomers = canLoadOfficeData || user.role === "TECHNICIAN";
        const [
          customerData,
          jobData,
          technicianData,
          estimateData,
          invoiceData,
          emailSettingsData,
          appSettingsData,
          featureData,
          billingData,
        ] = await Promise.all([
          canLoadCustomers ? getCustomers() : Promise.resolve({ items: [] }),
          getJobs(),
          user.role !== "TECHNICIAN" ? getTechniciansApi().catch((err) => {
            console.error(err);
            return { items: loadCompanyTechnicians(user) };
          }) : Promise.resolve({ items: [] }),
          canLoadOfficeData ? getEstimates() : Promise.resolve({ items: [] }),
          canLoadOfficeData ? getInvoices() : Promise.resolve({ items: [] }),
          canLoadOfficeData ? getEmailSettingsApi() : Promise.resolve({}),
          canLoadOfficeData ? getAppSettingsApi() : Promise.resolve({}),
          canLoadAdminFeatureData ? getFeaturesApi() : Promise.resolve(defaultFeatureState),
          canLoadAdminFeatureData
            ? getBillingStatusApi().catch((err) => {
                console.error(err);
                return defaultBillingStatus;
              })
            : Promise.resolve(defaultBillingStatus),
        ]);
        const localTechnicians = loadCompanyTechnicians(user);
        const technicianItems = technicianData.items || [];
        const localTechniciansToMigrate = localTechnicians.filter(
          (localTechnician) =>
            !technicianItems.some(
              (technician) =>
                normalizeText(technician.name) === normalizeText(localTechnician.name) ||
                (technician.email &&
                  normalizeText(technician.email) === normalizeText(localTechnician.email)),
            ),
        );
        let migratedTechnicians = [];
        if (canManageTechnicians) {
          try {
            migratedTechnicians = await Promise.all(
              localTechniciansToMigrate.map((technician) =>
                createTechnicianApi({
                  name: technician.name,
                  role: technician.role || "Technician",
                  email: technician.email || "",
                  phone: technician.phone || "",
                  availability: technician.availability || "Mon-Fri",
                  serviceArea: technician.serviceArea || "",
                  score: technician.score || 0,
                  defaultWindow: technician.defaultWindow || "",
                  routeStartAddress: technician.routeStartAddress || "",
                  notes: technician.notes || "",
                }),
              ),
            );
          } catch (err) {
            console.error(err);
          }
        }

        setSettings({
          ...defaultsForUser(user),
          ...appSettingsData,
        });
        setSettingsLoaded(true);
        setTechnicians([...technicianItems, ...migratedTechnicians]);

        setEmailSettings({
          ...defaultEmailSettings,
          ...emailSettingsData,
          smtpPassword: "",
        });
        const loadedFeatures = billingData?.features?.items?.length
          ? billingData.features
          : featureData || defaultFeatureState;
        setFeatures(loadedFeatures);
        setBillingStatus(billingData || defaultBillingStatus);
        if (
          industryConfig.showQuickBooksModule &&
          canLoadAdminFeatureData &&
          loadedFeatures?.enabled?.quickbooks
        ) {
          try {
            setQuickBooksStatus(await getQuickBooksStatusApi());
          } catch (err) {
            console.error(err);
            setQuickBooksStatus(defaultQuickBooksStatus);
            setQuickBooksDiagnostics(defaultQuickBooksDiagnostics);
          }
        } else {
          setQuickBooksStatus(defaultQuickBooksStatus);
          setQuickBooksDiagnostics(defaultQuickBooksDiagnostics);
        }

        if (user.role === "ADMIN") {
          const userData = await getUsersApi();
          setUsers(userData.items || []);
        } else {
          setUsers([]);
        }

        setCustomers(customerData.items || []);

        setJobs(
          sortJobsByDispatchOrder((jobData.items || []).map((job) => ({
            ...job,
            dbId: job.id,
            id: job.publicId || job.id,
            customer: job.customerName,
            missing: job.missing || [],
          }))),
        );

        hydrateEstimates(estimateData.items || []);

        hydrateInvoices(invoiceData.items || []);

      } catch (err) {
        console.error(err);
        setSettingsLoaded(true);
        setToast("Could not load some app data. Please refresh and try again.");
      }
    }

    loadData();
  }, [token, checkingAuth, hydrateEstimates, hydrateInvoices, navigate, user]);

  if (isLegalPath) {
    return (
      <Suspense fallback={<LazyFallback label="Loading document..." />}>
        <Routes>
          <Route path="/privacy" element={<LegalPagesModule type="privacy" />} />
          <Route path="/eula" element={<LegalPagesModule type="eula" />} />
        </Routes>
      </Suspense>
    );
  }

  if (checkingAuth) {
    return (
      <div className="grid min-h-screen place-items-center bg-slate-50 text-slate-600">
        Checking session...
      </div>
    );
  }

  if (!token) {
    return (
      <Suspense fallback={<LazyFallback label="Loading..." />}>
        <Routes>
          <Route path="/privacy" element={<LegalPagesModule type="privacy" />} />
          <Route path="/eula" element={<LegalPagesModule type="eula" />} />
          <Route
            path="/login"
            element={<Login onLogin={handleLogin} message={authMessage} />}
          />
          <Route path="*" element={<Navigate to="/login" replace />} />
        </Routes>
      </Suspense>
    );
  }

  function findCustomerForJobForm(form) {
    const customerName = normalizeText(form.customer);

    return (
      customers.find((customer) => customer.id === form.customerId) ||
      (customerName
        ? customers.find((customer) => normalizeText(customer.name) === customerName)
        : null)
    );
  }

  function openCreateCustomer(draft = null, pendingJob = null) {
    setCustomerDraft(draft);
    setPendingCustomerJob(pendingJob);
    setCreatingCustomer(true);
  }

  function closeCreateCustomer() {
    setCreatingCustomer(false);
    setCustomerDraft(null);
    setPendingCustomerJob(null);
  }

  async function createJob(form) {
    try {
      const revenue = normalizeCurrencyValue(form.revenue) || "0.00";
      const matchedCustomer = findCustomerForJobForm(form);
      const customerName = matchedCustomer?.name || form.customer;

      const created = await createJobApi({
        customerId: matchedCustomer?.id || null,
        customerName,
        type: form.type,
        status: "Scheduled",
        priority: form.priority,
        tech: form.tech,
        assignedUserId: form.assignedUserId || null,
        window: form.window,
        scheduledStart: scheduleDateTimeValue(form.scheduledStart),
        scheduledEnd: scheduleDateTimeValue(form.scheduledEnd || form.scheduledStart, true),
        address: form.address,
        revenue,
        missing: closeoutChecklistItems,
        closeoutNotes: form.notes || null,
      });

      const newJob = {
        ...created,
        dbId: created.id,
        id: created.publicId || created.id,
        customer: created.customerName,
        missing: created.missing || closeoutChecklistItems,
      };

      setJobs((current) => [newJob, ...current]);
      setCreating(false);
      setActive("Jobs");

      const typedCustomerName = form.customer.trim();
      const needsCustomerRecord = typedCustomerName && !matchedCustomer;
      if (needsCustomerRecord) {
        openCreateCustomer(
          {
            name: typedCustomerName,
            address: form.address || "",
          },
          {
            dbId: created.id,
            id: newJob.id,
          },
        );
        setToast(
          `${industryConfig.jobLabel} created. Add the new ${industryLabel(industryConfig.customerLabel)} record.`,
        );
        return;
      }

      setToast(`${industryConfig.jobLabel} created`);
    } catch {
      setToast(`Could not save ${industryLabel(industryConfig.jobLabel)}`);
    }
  }

  async function moveJob(job, status) {
    if (job.status === status) return;

    const previousJobs = jobs;
    const movePayload = {
      customerId: job.customerId ?? null,
      customerName: job.customerName || job.customer,
      type: job.type,
      status,
      priority: job.priority || "Normal",
      tech: job.tech ?? null,
      assignedUserId: job.assignedUserId ?? null,
      window: job.window ?? null,
      scheduledStart: job.scheduledStart ?? null,
      scheduledEnd: job.scheduledEnd ?? null,
      address: job.address ?? null,
      revenue: job.revenue || "$0",
      missing: Array.isArray(job.missing) ? job.missing : [],
      dispatchOrder: Number.isInteger(job.dispatchOrder) ? job.dispatchOrder : null,
      closeoutNotes: job.closeoutNotes ?? null,
      closeoutParts: job.closeoutParts ?? null,
      closeoutTime: job.closeoutTime ?? null,
    };

    setJobs((current) =>
      current.map((item) => (item.id === job.id ? { ...item, status } : item)),
    );
    setSelectedJob((current) =>
      current?.id === job.id ? { ...current, status } : current,
    );

    if (!job.dbId) {
      setToast(`${industryConfig.jobLabel} moved`);
      return;
    }

    try {
      await updateJobApi(job.dbId, movePayload);
      setToast(`${industryConfig.jobLabel} moved`);
    } catch (err) {
      console.error(err);
      setJobs(previousJobs);
      setToast(`Could not move ${industryLabel(industryConfig.jobLabel)}`);
    }
  }

  async function scheduleJob(job, form) {
    const scheduledStart = scheduleDateTimeValue(form.scheduledStart);
    const scheduledEnd = scheduleDateTimeValue(
      form.scheduledEnd || form.scheduledStart,
      true,
    );
    const updatedJob = {
      ...job,
      status: job.status === "New Request" ? "Scheduled" : job.status,
      tech: form.tech,
      assignedUserId: form.assignedUserId || null,
      window: form.window,
      scheduledStart,
      scheduledEnd,
    };
    const previousJobs = jobs;

    setJobs((current) =>
      current.map((item) => (item.id === job.id ? updatedJob : item)),
    );
    setSelectedJob((current) =>
      current?.id === job.id ? { ...current, ...updatedJob } : current,
    );

    if (!job.dbId) {
      setToast(`${industryConfig.jobLabel} scheduled`);
      return;
    }

    try {
      await updateJobApi(job.dbId, {
        status: updatedJob.status,
        tech: form.tech,
        assignedUserId: form.assignedUserId || null,
        window: form.window,
        scheduledStart,
        scheduledEnd,
      });
      setToast(`${industryConfig.jobLabel} scheduled`);
    } catch (err) {
      console.error(err);
      setJobs(previousJobs);
      setToast(`Could not schedule ${industryLabel(industryConfig.jobLabel)}`);
    }
  }

  async function updateJob(job, form) {
    const missing = closeoutChecklistItems.filter(
      (item) => !form.closeoutItems?.[item],
    );
    const revenue = normalizeCurrencyValue(form.revenue) || "0.00";
    const matchedCustomer = findCustomerForJobForm(form);
    const customerName = matchedCustomer?.name || form.customer;
    const updatedJob = {
      ...job,
      customerId: matchedCustomer?.id || null,
      customerName,
      customer: customerName,
      type: form.type,
      status: form.status,
      priority: form.priority,
      tech: form.tech,
      assignedUserId: form.assignedUserId || null,
      window: form.window,
      scheduledStart: scheduleDateTimeValue(form.scheduledStart),
      scheduledEnd: scheduleDateTimeValue(form.scheduledEnd || form.scheduledStart, true),
      address: form.address,
      revenue,
      missing,
      closeoutNotes: form.closeoutNotes,
      closeoutParts: form.closeoutParts,
      closeoutTime: form.closeoutTime,
    };

    const previousJobs = jobs;

    setJobs((current) =>
      current.map((item) => (item.id === job.id ? updatedJob : item)),
    );
    setSelectedJob(updatedJob);

    if (!job.dbId) {
      setSelectedJob(null);
      setToast(`${industryConfig.jobLabel} updated`);
      return;
    }

    try {
      await updateJobApi(job.dbId, {
        customerId: matchedCustomer?.id || null,
        customerName,
        type: form.type,
        status: form.status,
        priority: form.priority,
        tech: form.tech,
        assignedUserId: form.assignedUserId || null,
        window: form.window,
        scheduledStart: scheduleDateTimeValue(form.scheduledStart),
        scheduledEnd: scheduleDateTimeValue(form.scheduledEnd || form.scheduledStart, true),
        address: form.address,
        revenue,
        missing,
        closeoutNotes: form.closeoutNotes,
        closeoutParts: form.closeoutParts,
        closeoutTime: form.closeoutTime,
      });
      setSelectedJob(null);
      setToast(`${industryConfig.jobLabel} updated`);
    } catch (err) {
      console.error(err);
      setJobs(previousJobs);
      setSelectedJob(job);
      setToast(`Could not update ${industryLabel(industryConfig.jobLabel)}`);
    }
  }

  function mergeJobAttachments(jobDbId, attachments) {
    const updateAttachments = (jobRecord) =>
      jobRecord?.dbId === jobDbId ? { ...jobRecord, attachments } : jobRecord;

    setJobs((current) => current.map(updateAttachments));
    setSelectedJob((current) => updateAttachments(current));
  }

  async function refreshJobAttachments(job) {
    if (!job?.dbId) return [];

    const data = await getJobAttachmentsApi(job.dbId);
    const attachments = data.items || [];
    mergeJobAttachments(job.dbId, attachments);
    return attachments;
  }

  async function createJobAttachment(job, file) {
    if (!job?.dbId || !file) return;

    try {
      const created = await uploadJobAttachmentFileApi(job.dbId, file);
      const attachments = [created, ...(job.attachments || [])];
      mergeJobAttachments(job.dbId, attachments);
      setToast(`${industryConfig.jobLabel} photo uploaded`);
    } catch (err) {
      console.error(err);
      setToast(err.message || `Could not upload ${industryLabel(industryConfig.jobLabel)} photo`);
    }
  }

  async function openJobAttachment(job, attachment) {
    if (!job?.dbId || !attachment?.id) return;

    try {
      const data = await getJobAttachmentDownloadUrlApi(job.dbId, attachment.id);
      if (data.downloadUrl) {
        window.open(data.downloadUrl, "_blank", "noopener,noreferrer");
      }
    } catch (err) {
      console.error(err);
      setToast(err.message || `Could not open ${industryLabel(industryConfig.jobLabel)} photo`);
    }
  }

  async function deleteJobAttachment(job, attachmentId) {
    if (!job?.dbId || !attachmentId) return;
    if (!confirmDelete(`this ${industryLabel(industryConfig.jobLabel)} photo`)) return;

    try {
      await deleteJobAttachmentApi(job.dbId, attachmentId);
      mergeJobAttachments(
        job.dbId,
        (job.attachments || []).filter((attachment) => attachment.id !== attachmentId),
      );
      setToast(`${industryConfig.jobLabel} photo deleted`);
    } catch (err) {
      console.error(err);
      setToast(err.message || `Could not delete ${industryLabel(industryConfig.jobLabel)} photo`);
    }
  }

  async function updateRouteOrder(orderedRouteJobs) {
    const updates = orderedRouteJobs
      .filter((job) => job.dbId)
      .map((job, index) => ({
        ...job,
        dispatchOrder: index + 1,
      }));

    setJobs((current) =>
      sortJobsByDispatchOrder(
        current.map((job) => {
          const update = updates.find((item) => item.id === job.id);
          return update ? { ...job, dispatchOrder: update.dispatchOrder } : job;
        }),
      ),
    );

    try {
      await Promise.all(
        updates.map((job) =>
          updateJobApi(job.dbId, { dispatchOrder: job.dispatchOrder }),
        ),
      );
      setToast("Route order saved");
    } catch (err) {
      console.error(err);
      setToast("Could not save route order");
    }
  }

  async function deleteJob(job) {
    if (!confirmDelete(job.id || `this ${industryLabel(industryConfig.jobLabel)}`)) return;

    try {
      if (job.dbId) {
        await deleteJobApi(job.dbId);
      }

      setJobs((current) => current.filter((item) => item.id !== job.id));
      setSelectedJob(null);
      setToast(`${industryConfig.jobLabel} deleted`);
    } catch (err) {
      console.error(err);
      setToast(`Could not delete ${industryLabel(industryConfig.jobLabel)}`);
    }
  }

  function openInvoiceFromJob(job) {
    const customer =
      customers.find((item) => item.id === job.customerId) ||
      customers.find(
        (item) =>
          normalizeText(item.name) ===
          normalizeText(job.customerName || job.customer),
      );

    setSelectedJob(null);
    setInvoiceDraft({
      sourceJobId: job.dbId || job.id,
      sourceJobPublicId: job.publicId || job.id,
      customerId: customer?.id || job.customerId || "",
      name: customer?.name || job.customerName || job.customer || "New Invoice",
      customerName:
        customer?.name || job.customerName || job.customer || "New Invoice",
      customerEmail: customer?.email || "",
      terms: settings.invoiceTerms || "Net 15",
      status: "Ready",
      value: formatCurrency(job.revenue),
      problemDescription: job.type || "",
      workDone: job.missing?.length
        ? ""
        : `Completed service for ${job.type || job.customer || "job"}.`,
      notes: `Created from job ${job.publicId || job.id}.`,
    });
    setCreatingInvoice(true);
  }

  function openJobCard(job) {
    setSelectedJob(job);
  }

  function openBlankInvoice() {
    setInvoiceDraft(null);
    setCreatingInvoice(true);
  }

  function closeCreateInvoice() {
    setCreatingInvoice(false);
    setInvoiceDraft(null);
  }

  const findJobBySourceId = (sourceJobId) =>
    jobs.find((job) =>
      [job.dbId, job.publicId, job.id]
        .map(normalizeText)
        .includes(normalizeText(sourceJobId)),
    );

  async function moveInvoicedJobOutOfPipeline(sourceJobId) {
    const sourceJob = findJobBySourceId(sourceJobId);
    if (!sourceJob || sourceJob.status !== "Ready to Invoice") return;

    const updatedJob = { ...sourceJob, status: "Invoiced" };

    setJobs((current) =>
      current.map((job) => (job.id === sourceJob.id ? updatedJob : job)),
    );
    setSelectedJob((current) =>
      current?.id === sourceJob.id ? updatedJob : current,
    );

    if (!sourceJob.dbId) return;

    try {
      await updateJobApi(sourceJob.dbId, { status: "Invoiced" });
    } catch (err) {
      console.error(err);
      setJobs((current) =>
        current.map((job) => (job.id === sourceJob.id ? sourceJob : job)),
      );
      setToast(
        `Invoice created, but the ${industryLabel(industryConfig.jobLabel)} could not be moved out of the pipeline`,
      );
    }
  }

  async function createTechnician(form) {
    try {
      const technician = await createTechnicianApi({
        ...form,
        score: Number(form.score) || 0,
      });

      setTechnicians((current) => [technician, ...current]);
      setCreatingTechnician(false);
      setToast(`${industryConfig.technicianLabel} added`);
      setActive("Technicians");
    } catch (err) {
      console.error(err);
      setToast(err.message || `Could not add ${industryLabel(industryConfig.technicianLabel)}`);
    }
  }

  async function updateTechnician(form) {
    try {
      const updatedTechnician = await updateTechnicianApi(form.id, {
        ...form,
        score: Number(form.score) || 0,
      });

      setTechnicians((current) =>
        current.some((technician) => technician.id === updatedTechnician.id)
          ? current.map((technician) =>
              technician.id === updatedTechnician.id ? updatedTechnician : technician,
            )
          : [updatedTechnician, ...current],
      );
      setJobs((current) =>
        current.map((job) =>
          job.tech === editingTechnician.name
            ? { ...job, tech: updatedTechnician.name }
            : job,
        ),
      );
      setEditingTechnician(null);
      setToast(`${industryConfig.technicianLabel} updated`);
    } catch (err) {
      console.error(err);
      setToast(err.message || `Could not update ${industryLabel(industryConfig.technicianLabel)}`);
    }
  }

  async function uploadTechnicianCertificationDocument(technicianId, file) {
    try {
      const upload = await getTechnicianCertificationUploadUrlApi(technicianId, {
        fileName: file.name,
        mimeType: file.type || "application/octet-stream",
        fileSize: file.size,
      });
      const uploadResponse = await fetch(upload.uploadUrl, {
        method: upload.method || "PUT",
        headers: file.type ? { "Content-Type": file.type } : {},
        body: file,
      });

      if (!uploadResponse.ok) {
        throw new Error("Could not upload certification document");
      }

      const existingTechnician =
        technicians.find((technician) => technician.id === technicianId) ||
        (editingTechnician?.id === technicianId ? editingTechnician : null) ||
        {};
      const updatedTechnician = await updateTechnicianApi(technicianId, {
        ...existingTechnician,
        ...upload.document,
        score: Number(existingTechnician.score) || 0,
      });
      setTechnicians((current) =>
        current.map((technician) =>
          technician.id === updatedTechnician.id ? updatedTechnician : technician,
        ),
      );
      setEditingTechnician((current) =>
        current?.id === updatedTechnician.id ? updatedTechnician : current,
      );
      setToast("Certification proof uploaded");
      return {
        certificationDocumentName: updatedTechnician.certificationDocumentName || "",
        certificationDocumentStorageKey: updatedTechnician.certificationDocumentStorageKey || "",
        certificationDocumentMimeType: updatedTechnician.certificationDocumentMimeType || "",
        certificationDocumentSize: updatedTechnician.certificationDocumentSize || null,
      };
    } catch (err) {
      console.error(err);
      setToast(err.message || "Could not upload certification proof");
      throw err;
    }
  }

  async function openTechnicianCertificationDocument(technician) {
    try {
      const data = await getTechnicianCertificationDownloadUrlApi(technician.id);
      if (!data.downloadUrl) {
        setToast("No certification document link is available");
        return;
      }
      window.open(data.downloadUrl, "_blank", "noopener,noreferrer");
    } catch (err) {
      console.error(err);
      setToast(err.message || "Could not open certification proof");
    }
  }

  async function deleteTechnician() {
    if (!confirmDelete(editingTechnician.name || `this ${industryLabel(industryConfig.technicianLabel)}`)) return;
    if (editingTechnician.linkedUser) {
      setEditingTechnician(null);
      setToast(
        `Change this ${industryLabel(industryConfig.technicianLabel)}'s role in User Access to remove them`,
      );
      setActive("Technicians");
      return;
    }

    try {
      await deleteTechnicianApi(editingTechnician.id);
      setTechnicians((current) =>
        current.filter((technician) => technician.id !== editingTechnician.id),
      );
      setEditingTechnician(null);
      setToast(`${industryConfig.technicianLabel} deleted`);
      setActive("Technicians");
    } catch (err) {
      console.error(err);
      setToast(err.message || `Could not delete ${industryLabel(industryConfig.technicianLabel)}`);
    }
  }

  function openTechnicianProfile(technician) {
    setEditingTechnician(technician);
    setActive("Technicians");
  }

  async function createCustomer(form) {
    try {
      const created = await createCustomerApi(form);
      setCustomers((current) => [created, ...current]);
      closeCreateCustomer();

      if (pendingCustomerJob) {
        const updatedAddress = customerServiceAddress(created);
        setJobs((current) =>
          current.map((job) =>
            job.id === pendingCustomerJob.id || job.dbId === pendingCustomerJob.dbId
              ? {
                  ...job,
                  customerId: created.id,
                  customerName: created.name,
                  customer: created.name,
                  address: updatedAddress || job.address,
                }
              : job,
          ),
        );
        setSelectedJob((current) =>
          current &&
          (current.id === pendingCustomerJob.id ||
            current.dbId === pendingCustomerJob.dbId)
            ? {
                ...current,
                customerId: created.id,
                customerName: created.name,
                customer: created.name,
                address: updatedAddress || current.address,
              }
            : current,
        );

        try {
          await updateJobApi(pendingCustomerJob.dbId, {
            customerId: created.id,
            customerName: created.name,
            address: updatedAddress || undefined,
          });
          setToast(
            `${industryConfig.customerLabel} added and linked to ${industryLabel(industryConfig.jobLabel)}`,
          );
        } catch (err) {
          console.error(err);
          setToast(
            `${industryConfig.customerLabel} added, but the ${industryLabel(industryConfig.jobLabel)} could not be linked`,
          );
        }

        setActive("Jobs");
        return;
      }

      setToast(`${industryConfig.customerLabel} added`);
      setActive("Customers");
    } catch (err) {
      console.error(err);
      setToast(`Could not save ${industryLabel(industryConfig.customerLabel)}`);
    }
  }

  async function importCustomersFromCsv(event) {
    const file = event.target.files?.[0];
    event.target.value = "";

    if (!file) return;

    try {
      const importedCustomers = customersFromCsv(await file.text());

      if (!importedCustomers.length) {
        setToast(`No ${industryLabel(industryConfig.customerLabel)} rows found in CSV`);
        return;
      }

      const createdCustomers = [];
      for (const customer of importedCustomers) {
        createdCustomers.push(await createCustomerApi(customer));
      }

      setCustomers((current) => [...createdCustomers, ...current]);
      setToast(
        `Imported ${industryCountLabel(
          createdCustomers.length,
          industryConfig.customerLabel,
          industryConfig.customerLabelPlural,
        )}`,
      );
      setActive("Customers");
    } catch (err) {
      console.error(err);
      setToast(`Could not import ${industryLabel(industryConfig.customerLabelPlural)}`);
    }
  }

  async function previewQuickBooksCustomerImport() {
    try {
      setIsPreviewingQuickBooksCustomers(true);
      const preview = await previewQuickBooksCustomerImportApi();
      setQuickBooksCustomerImportPreview(preview);
      if (!preview.rows?.length) {
        setToast("No QuickBooks customers found to import");
      }
    } catch (err) {
      console.error(err);
      setToast(err.message || "Could not preview QuickBooks customers");
    } finally {
      setIsPreviewingQuickBooksCustomers(false);
    }
  }

  async function commitQuickBooksCustomerImport(quickBooksCustomerIds = []) {
    try {
      setIsImportingQuickBooksCustomers(true);
      const result = await importQuickBooksCustomersApi(quickBooksCustomerIds);
      const customerData = await getCustomers();
      setCustomers(customerData.items || []);
      setQuickBooksCustomerImportPreview(null);
      const skippedText = result.summary.possibleDuplicate
        ? `, skipped ${result.summary.possibleDuplicate} possible duplicate${result.summary.possibleDuplicate === 1 ? "" : "s"}`
        : "";
      setToast(
        `Pulled ${result.summary.create} new and updated ${result.summary.update} customer${result.summary.update === 1 ? "" : "s"} from QuickBooks${skippedText}`,
      );
      setActive("Customers");
    } catch (err) {
      console.error(err);
      setToast(err.message || "Could not import QuickBooks customers");
    } finally {
      setIsImportingQuickBooksCustomers(false);
    }
  }

  async function previewQuickBooksInvoiceImport() {
    try {
      setIsPreviewingQuickBooksInvoices(true);
      const preview = await previewQuickBooksInvoiceImportApi();
      setQuickBooksInvoiceImportPreview(preview);
      if (!preview.rows?.length) {
        setToast("No QuickBooks invoices found to import");
      }
    } catch (err) {
      console.error(err);
      setToast(err.message || "Could not preview QuickBooks invoices");
    } finally {
      setIsPreviewingQuickBooksInvoices(false);
    }
  }

  async function commitQuickBooksInvoiceImport(quickBooksInvoiceIds = []) {
    try {
      setIsImportingQuickBooksInvoices(true);
      const result = await importQuickBooksInvoicesApi(quickBooksInvoiceIds);
      const invoiceData = await getInvoices();
      hydrateInvoices(invoiceData.items || []);
      setQuickBooksInvoiceImportPreview(null);
      const skippedText = result.summary.possibleDuplicate
        ? `, skipped ${result.summary.possibleDuplicate} possible duplicate${result.summary.possibleDuplicate === 1 ? "" : "s"}`
        : "";
      setToast(
        `Pulled ${result.summary.create} new and updated ${result.summary.update} invoice${result.summary.update === 1 ? "" : "s"} from QuickBooks${skippedText}`,
      );
      setActive("Invoices");
    } catch (err) {
      console.error(err);
      setToast(err.message || "Could not import QuickBooks invoices");
    } finally {
      setIsImportingQuickBooksInvoices(false);
    }
  }

  function openEditCustomer(customer, index) {
    setEditingCustomer({ ...customer, index });
  }

  async function updateCustomer(form) {
    try {
      const updated = await updateCustomerApi(editingCustomer.id, form);
      const updatedAddress = customerServiceAddress(updated);
      setCustomers((current) =>
        current.map((customer) =>
          customer.id === updated.id ? updated : customer,
        ),
      );
      setJobs((current) =>
        current.map((job) =>
          job.customerId === updated.id
            ? {
                ...job,
                customer: updated.name,
                customerName: updated.name,
                address: updatedAddress,
              }
            : job,
        ),
      );
      setSelectedJob((current) =>
        current?.customerId === updated.id
          ? {
              ...current,
              customer: updated.name,
              customerName: updated.name,
              address: updatedAddress,
            }
          : current,
      );
      setEditingCustomer(null);
      setToast(`${industryConfig.customerLabel} updated`);
      setActive("Customers");
    } catch {
      setToast(`Could not update ${industryLabel(industryConfig.customerLabel)}`);
    }
  }

  async function deleteCustomer() {
    if (!confirmDelete(editingCustomer.name || `this ${industryLabel(industryConfig.customerLabel)}`)) return;

    try {
      await deleteCustomerApi(editingCustomer.id);
      setCustomers((current) =>
        current.filter((customer) => customer.id !== editingCustomer.id),
      );
      setEditingCustomer(null);
      setToast(`${industryConfig.customerLabel} deleted`);
      setActive("Customers");
    } catch (err) {
      console.error(err);
      setToast(`Could not delete ${industryLabel(industryConfig.customerLabel)}`);
    }
  }

  async function createBackflowAsset(form) {
    try {
      const created = await createBackflowAssetApi(form);
      setBackflowAssemblies((current) => [created, ...current]);
      setCreatingBackflowAsset(false);
      setToast("Backflow asset added");
      setActive("Backflow Assemblies");
    } catch (err) {
      console.error(err);
      setToast(err.message || "Could not create backflow assembly");
    }
  }

  async function updateBackflowAsset(form) {
    try {
      const updated = await updateBackflowAssetApi(editingBackflowAsset.id, form);
      setBackflowAssemblies((current) =>
        current.map((asset) => (asset.id === updated.id ? updated : asset)),
      );
      setEditingBackflowAsset(null);
      setToast("Backflow asset updated");
      setActive("Backflow Assemblies");
    } catch (err) {
      console.error(err);
      setToast(err.message || "Could not update backflow assembly");
    }
  }

  async function deleteBackflowAsset() {
    if (!confirmDelete(editingBackflowAsset.name || "this backflow assembly")) return;

    try {
      await deleteBackflowAssetApi(editingBackflowAsset.id);
      setBackflowAssemblies((current) =>
        current.filter((asset) => asset.id !== editingBackflowAsset.id),
      );
      setEditingBackflowAsset(null);
      setToast("Backflow asset deleted");
      setActive("Backflow Assemblies");
    } catch (err) {
      console.error(err);
      setToast(err.message || "Could not delete backflow assembly");
    }
  }

  async function createBackflowCylinder(form) {
    try {
      const created = await createBackflowCylinderApi(form);
      setBackflowCylinders((current) => [created, ...current]);
      setCreatingBackflowCylinder(false);
      setToast("Backflow cylinder added");
    } catch (err) {
      console.error(err);
      setToast(err.message || "Could not create test kit");
    }
  }

  async function updateBackflowCylinder(form) {
    try {
      const updated = await updateBackflowCylinderApi(editingBackflowCylinder.id, form);
      setBackflowCylinders((current) =>
        current.map((cylinder) => (cylinder.id === updated.id ? updated : cylinder)),
      );
      setEditingBackflowCylinder(null);
      setToast("Backflow cylinder updated");
    } catch (err) {
      console.error(err);
      setToast(err.message || "Could not update test kit");
    }
  }

  async function deleteBackflowCylinder() {
    if (!confirmDelete(editingBackflowCylinder.tag || "this test kit")) return;

    try {
      await deleteBackflowCylinderApi(editingBackflowCylinder.id);
      setBackflowCylinders((current) =>
        current.filter((cylinder) => cylinder.id !== editingBackflowCylinder.id),
      );
      setEditingBackflowCylinder(null);
      setToast("Backflow cylinder deleted");
    } catch (err) {
      console.error(err);
      setToast(err.message || "Could not delete test kit");
    }
  }

  async function createBackflowEvent(form, pendingAttachments = []) {
    try {
      const created = await createBackflowEventApi(form);
      setBackflowEvents((current) => [created, ...current]);
      setRecordingBackflowEventDraft(null);

      if (pendingAttachments.length) {
        setToast(
          `Backflow event recorded. Uploading ${pendingAttachments.length} document${pendingAttachments.length === 1 ? "" : "s"}...`,
        );
        uploadPendingBackflowEventAttachments(created.id, pendingAttachments);
      } else {
        setToast("Backflow event recorded.");
      }
    } catch (err) {
      console.error(err);
      setToast(err.message || "Could not record backflow event");
    }
  }

  function openBackflowEventDraft(assetId, eventType) {
    setRecordingBackflowEventDraft({
      assetId: assetId || "__default__",
      eventType: eventType || blankBackflowEventForm.eventType,
    });
  }

  function mergeBackflowEventAttachments(eventId, attachments) {
    const applyAttachments = (eventRecord) =>
      eventRecord?.id === eventId ? { ...eventRecord, attachments } : eventRecord;

    setBackflowEvents((current) =>
      current.map((eventRecord) => applyAttachments(eventRecord)),
    );
    setViewingBackflowEvent((current) => applyAttachments(current));
    setEditingBackflowEvent((current) => applyAttachments(current));
  }

  async function refreshBackflowEventAttachments(eventId) {
    const data = await getBackflowEventAttachmentsApi(eventId);
    mergeBackflowEventAttachments(eventId, data.items || []);
    return data.items || [];
  }

  async function openBackflowEventDetails(eventRecord) {
    setViewingBackflowEvent(eventRecord);
    try {
      await refreshBackflowEventAttachments(eventRecord.id);
    } catch (err) {
      console.error(err);
      setToast(err.message || "Could not load backflow event documents");
    }
  }

  function editBackflowEventFromDetails(eventRecord) {
    setViewingBackflowEvent(null);
    setEditingBackflowEvent(eventRecord);
  }

  async function uploadPendingBackflowEventAttachments(eventId, pendingAttachments) {
    let failedAttachments = 0;

    for (const attachment of pendingAttachments) {
      try {
        await createBackflowEventAttachment(eventId, attachment, {
          refresh: false,
          showToast: false,
        });
      } catch (err) {
        failedAttachments += 1;
        console.error(err);
      }
    }

    try {
      await refreshBackflowEventAttachments(eventId);
    } catch (err) {
      failedAttachments = pendingAttachments.length;
      console.error(err);
    }

    setToast(
      failedAttachments
        ? `${failedAttachments} backflow document${failedAttachments === 1 ? "" : "s"} could not upload.`
        : `${pendingAttachments.length} backflow document${pendingAttachments.length === 1 ? "" : "s"} uploaded.`,
    );
  }

  async function createBackflowEventAttachment(eventId, attachment, options = {}) {
    const { refresh = true, showToast = true } = options;

    try {
      let metadata;

      if (attachment.file) {
        const created = await uploadBackflowEventAttachmentFileApi(eventId, attachment);
        if (refresh) {
          await refreshBackflowEventAttachments(eventId);
        }
        if (showToast) {
          setToast("Backflow document added");
        }
        return created;
      } else {
        metadata = {
          documentType: attachment.documentType,
          fileName: attachment.url,
          mimeType: null,
          fileSize: null,
          storageKey: null,
          url: attachment.url,
        };
      }

      const created = await createBackflowEventAttachmentApi(eventId, metadata);
      if (refresh) {
        await refreshBackflowEventAttachments(eventId);
      }
      if (showToast) {
        setToast("Backflow document added");
      }
      return created;
    } catch (err) {
      console.error(err);
      if (showToast) {
        setToast(err.message || "Could not add backflow document");
      }
      throw err;
    }
  }

  async function openBackflowEventAttachment(eventId, attachment) {
    try {
      const data = await getBackflowEventAttachmentDownloadUrlApi(eventId, attachment.id);
      if (!data.downloadUrl) {
        setToast("No document link is available");
        return;
      }
      window.open(data.downloadUrl, "_blank", "noopener,noreferrer");
    } catch (err) {
      console.error(err);
      setToast(err.message || "Could not open backflow document");
    }
  }

  async function downloadBackflowEventAuditPacket(eventRecord) {
    try {
      const { blob, fileName } = await downloadBackflowEventAuditPacketApi(eventRecord.id);
      downloadBlob(blob, fileName);
      setToast("Backflow audit packet downloaded");
    } catch (err) {
      console.error(err);
      setToast(err.message || "Could not download backflow audit packet");
    }
  }

  async function deleteBackflowEventAttachment(eventId, attachmentId) {
    if (!confirmDelete("this backflow document")) return;

    try {
      await deleteBackflowEventAttachmentApi(eventId, attachmentId);
      await refreshBackflowEventAttachments(eventId);
      setToast("Backflow document deleted");
    } catch (err) {
      console.error(err);
      setToast(err.message || "Could not delete backflow document");
    }
  }

  async function updateBackflowEvent(form) {
    try {
      const updated = await updateBackflowEventApi(editingBackflowEvent.id, form);
      setBackflowEvents((current) =>
        current.map((event) => (event.id === updated.id ? updated : event)),
      );
      setEditingBackflowEvent(null);
      setToast("Backflow event updated");
      setActive("Record Event");
    } catch (err) {
      console.error(err);
      setToast(err.message || "Could not update backflow event");
    }
  }

  async function deleteBackflowEvent(eventRecord = editingBackflowEvent) {
    if (!eventRecord) return;

    const label = refrigerantEventTypeLabels[eventRecord.eventType] || "this backflow event";
    if (!confirmDelete(label)) return;

    try {
      await deleteBackflowEventApi(eventRecord.id);
      setBackflowEvents((current) =>
        current.filter((event) => event.id !== eventRecord.id),
      );
      setEditingBackflowEvent((current) => (current?.id === eventRecord.id ? null : current));
      setViewingBackflowEvent((current) => (current?.id === eventRecord.id ? null : current));
      setToast("Backflow event deleted");
      setActive("Record Event");
    } catch (err) {
      console.error(err);
      setToast(err.message || "Could not delete backflow event");
    }
  }

  async function exportBackflowReportCsv(filters, leakRateMethod = "rolling_365") {
    try {
      const { blob, fileName } = await downloadBackflowReportCsvApi(filters, leakRateMethod);
      downloadBlob(blob, fileName);
      setToast("Backflow CSV exported");
    } catch (err) {
      console.error(err);
      setToast(err.message || "Could not export backflow CSV");
      throw err;
    }
  }

  async function exportBackflowReportPdf(filters, leakRateMethod = "rolling_365") {
    try {
      const { blob, fileName } = await downloadBackflowReportPdfApi(filters, {
        companyName: settings.companyName,
      }, leakRateMethod);
      downloadBlob(blob, fileName);
      setToast("Backflow PDF exported");
    } catch (err) {
      console.error(err);
      setToast(err.message || "Could not export backflow PDF");
      throw err;
    }
  }

  async function exportBackflowReportAuditPacket(filters, leakRateMethod = "rolling_365") {
    try {
      const { blob, fileName } = await downloadBackflowReportAuditPacketApi(filters, {
        companyName: settings.companyName,
      }, leakRateMethod);
      downloadBlob(blob, fileName);
      setToast("Backflow audit packet exported");
    } catch (err) {
      console.error(err);
      setToast(err.message || "Could not export backflow audit packet");
      throw err;
    }
  }

  async function sendBackflowReport(recipient, filters, leakRateMethod = "rolling_365") {
    try {
      await sendBackflowReportApi(recipient, filters, {
        companyName: settings.companyName,
      }, leakRateMethod);
      setToast("Backflow report sent");
    } catch (err) {
      console.error(err);
      setToast(err.message || "Could not send backflow report");
      throw err;
    }
  }

  async function sendBackflowReportAuditPacket(recipient, filters, leakRateMethod = "rolling_365") {
    try {
      await sendBackflowReportAuditPacketApi(recipient, filters, {
        companyName: settings.companyName,
      }, leakRateMethod);
      setToast("Backflow audit packet sent");
    } catch (err) {
      console.error(err);
      setToast(err.message || "Could not send backflow audit packet");
      throw err;
    }
  }

  async function loadBackflowMonthlyRecovery(month) {
    try {
      return await getBackflowMonthlyRecoveryApi(month);
    } catch (err) {
      console.error(err);
      setToast(err.message || "Could not load monthly compliance");
      throw err;
    }
  }

  async function exportBackflowMonthlyRecoveryCsv(month) {
    try {
      const { blob, fileName } = await downloadBackflowMonthlyRecoveryCsvApi(month);
      downloadBlob(blob, fileName);
      setToast("Monthly compliance CSV exported");
    } catch (err) {
      console.error(err);
      setToast(err.message || "Could not export monthly compliance CSV");
      throw err;
    }
  }

  async function exportBackflowMonthlyRecoveryPdf(month) {
    try {
      const { blob, fileName } = await downloadBackflowMonthlyRecoveryPdfApi(month, {
        companyName: settings.companyName,
      });
      downloadBlob(blob, fileName);
      setToast("Monthly compliance PDF exported");
    } catch (err) {
      console.error(err);
      setToast(err.message || "Could not export monthly compliance PDF");
      throw err;
    }
  }

  async function sendBackflowMonthlyRecovery(recipient, month) {
    try {
      await sendBackflowMonthlyRecoveryApi(recipient, month, {
        companyName: settings.companyName,
      });
      setToast("Monthly compliance report sent");
    } catch (err) {
      console.error(err);
      setToast(err.message || "Could not send monthly compliance report");
      throw err;
    }
  }

  async function createEstimate(form, options = {}) {
    try {
      const value = normalizeCurrencyValue(form.value) || "0.00";
      const created = await createEstimateApi({
        customerId: form.customerId || null,
        customerName: form.customerName,
        name: form.name,
        status: form.status,
        value,
        note: form.problemDescription,
        problemDescription: form.problemDescription,
        recommendedWork: form.recommendedWork,
        equipment: form.equipment,
        validUntil: form.validUntil,
        notes: form.notes,
      });

      const newEstimate = mapEstimate(created);

      setEstimates((current) => [newEstimate, ...current]);
      setShowEstimateModal(false);
      setToast(options.send ? "Estimate created and email opened" : "Estimate created");
      setActive("Estimates");

      if (options.send) {
        openDocumentEmail({
          type: "Estimate",
          recipient: form.customerEmail,
          publicId: created.publicId || created.id,
          customerName: created.customerName,
          value: formatCurrency(created.value),
          validUntil: created.validUntil,
          equipment: created.equipment,
          recommendedWork: created.recommendedWork,
          companyName: settings.companyName,
          emailSignature: settings.emailSignature,
        });
      }
    } catch (err) {
      console.error(err);
      setToast("Could not save estimate");
    }
  }

  async function updateEstimate(form) {
  try {
    const value = normalizeCurrencyValue(form.value) || "0.00";
    const updated = await updateEstimateApi(editingEstimate.dbId, {
      customerId: form.customerId || null,
      customerName: form.customerName,
      name: form.name,
      status: form.status,
      value,
      note: form.problemDescription,
      problemDescription: form.problemDescription,
      recommendedWork: form.recommendedWork,
      equipment: form.equipment,
      validUntil: form.validUntil,
      notes: form.notes,
    });

    const updatedEstimate = mapEstimate(updated);

    setEstimates((current) =>
      current.map((estimate) =>
        estimate.dbId === updatedEstimate.dbId ? updatedEstimate : estimate
      )
    );

    setEditingEstimate(null);
    setToast("Estimate updated");
  } catch (err) {
    console.error(err);
    setToast("Could not update estimate");
  }
}

async function deleteEstimate() {
  if (!confirmDelete(editingEstimate.id || "this estimate")) return;

  try {
    await deleteEstimateApi(editingEstimate.dbId);

    setEstimates((current) =>
      current.filter((estimate) => estimate.dbId !== editingEstimate.dbId)
    );

    setEditingEstimate(null);
    setToast("Estimate deleted");
  } catch (err) {
    console.error(err);
    setToast("Could not delete estimate");
  }
}

  async function createInvoice(form, options = {}) {
  try {
    const value = normalizeCurrencyValue(form.value) || "0.00";
    const note =
      form.workDone || form.problemDescription || form.notes || null;
    const created = await createInvoiceApi({
      sourceJobId: form.sourceJobId || null,
      customerId: form.customerId || null,
      customerName: form.name,
      status: form.status,
      value,
      terms: form.terms,
      note,
      problemDescription: form.problemDescription,
      workDone: form.workDone,
      notes: form.notes,
      lineItems: form.lineItems || [],
    });

    const newInvoice = mapInvoice(created);

    setInvoices((current) => [newInvoice, ...current]);
    await moveInvoicedJobOutOfPipeline(form.sourceJobId);
    setCreatingInvoice(false);
    setInvoiceDraft(null);
    setActive("Invoices");

    if (options.syncQuickBooks) {
      try {
        await handleSyncInvoiceToQuickBooks(newInvoice);
        setToast("Invoice created and sent to QuickBooks");
      } catch {
        setToast("Invoice created, but could not send to QuickBooks");
      }
      return;
    }

    setToast(options.send ? "Invoice created and email opened" : "Invoice created");

    if (options.send) {
      openDocumentEmail({
        type: "Invoice",
        recipient: form.customerEmail,
        publicId: created.publicId || created.id,
        customerName: created.customerName,
        value: formatCurrency(invoiceAmountValue(created)),
        terms: created.terms,
        note: created.workDone || created.notes || created.problemDescription || created.note,
        companyName: settings.companyName,
        emailSignature: settings.emailSignature,
      });
    }
  } catch (err) {
    console.error(err);
    setToast("Could not save invoice");
  }
}

async function updateInvoice(form) {
  try {
    const value = normalizeCurrencyValue(form.value) || "0.00";
    const note =
      form.workDone || form.problemDescription || form.notes || null;
    const updated = await updateInvoiceApi(editingInvoice.dbId, {
      sourceJobId: form.sourceJobId || null,
      customerId: form.customerId || null,
      customerName: form.name,
      status: form.status,
      value,
      terms: form.terms,
      note,
      problemDescription: form.problemDescription,
      workDone: form.workDone,
      notes: form.notes,
      lineItems: form.lineItems || [],
    });

    const updatedInvoice = mapInvoice(updated);

    setInvoices((current) =>
      current.map((invoice) =>
        invoice.dbId === updatedInvoice.dbId ? updatedInvoice : invoice
      )
    );

    setEditingInvoice(null);
    setToast("Invoice updated");
  } catch (err) {
    console.error(err);
    setToast("Could not update invoice");
  }
}

async function deleteInvoice() {
  if (!confirmDelete(editingInvoice.id || "this invoice")) return;

  try {
    await deleteInvoiceApi(editingInvoice.dbId);
    setInvoices((current) =>
      current.filter((invoice) => invoice.dbId !== editingInvoice.dbId)
    );

    setEditingInvoice(null);
    setToast("Invoice deleted");
  } catch (err) {
    console.error(err);
    setToast("Could not delete invoice");
  }
}

async function handleDownloadInvoicePdf(invoice) {
  try {
    const pdfRecord = await downloadInvoicePdf(invoice, settings);
    saveInvoicePdfRecord(invoice, pdfRecord);
    setToast("Invoice PDF generated");
  } catch (err) {
    console.error(err);
    setToast("Could not generate invoice PDF");
  }
}

async function previewInvoicePdf() {
  try {
    setIsPreviewingInvoicePdf(true);
    const { blob } = await previewInvoicePdfApi(invoicePdfSettings(settings));
    const url = URL.createObjectURL(blob);
    window.open(url, "_blank", "noopener,noreferrer");
    setTimeout(() => URL.revokeObjectURL(url), 60000);
    setToast("Invoice PDF preview opened");
  } catch (err) {
    console.error(err);
    setToast(err.message || "Could not preview invoice PDF");
  } finally {
    setIsPreviewingInvoicePdf(false);
  }
}

function updateEmailSettings(key, value) {
  setEmailSettings((current) => ({
    ...current,
    [key]: key === "smtpPort" ? Number(value) || "" : value,
  }));
}

function emailSettingsPayload() {
  const payload = {
    smtpHost: emailSettings.smtpHost.trim(),
    smtpPort: Number(emailSettings.smtpPort) || 587,
    smtpSecure: Boolean(emailSettings.smtpSecure),
    smtpUsername: emailSettings.smtpUsername.trim(),
    smtpFrom: emailSettings.smtpFrom.trim(),
  };

  if (emailSettings.smtpPassword) {
    payload.smtpPassword = emailSettings.smtpPassword;
  }

  return payload;
}

async function saveEmailSettings() {
  try {
    const saved = await saveEmailSettingsApi(emailSettingsPayload());
    setEmailSettings({
      ...defaultEmailSettings,
      ...saved,
      smtpPassword: "",
    });
    setToast("Email settings saved");
  } catch (err) {
    console.error(err);
    setToast(err.message || "Could not save email settings");
  }
}

async function testEmailSettings() {
  try {
    setIsTestingEmailSettings(true);
    setToast("Testing email settings...");
    await testEmailSettingsApi(emailSettingsPayload());
    setToast("Email settings connected");
  } catch (err) {
    console.error(err);
    setToast(err.message || "Could not test email settings");
  } finally {
    setIsTestingEmailSettings(false);
  }
}

async function changeUserRole(id, role) {
  try {
    const updated = await updateUserRoleApi(id, role);
    setUsers((current) =>
      current.map((item) => (item.id === updated.id ? updated : item)),
    );
    setUser((current) =>
      current?.id === updated.id ? { ...current, role: updated.role } : current,
    );
    setToast("User role updated");
  } catch (err) {
    console.error(err);
    setToast(err.message || "Could not update user role");
  }
}

async function changeUserStatus(id, status) {
  try {
    const updated = await updateUserApi(id, { status });
    setUsers((current) =>
      current.map((item) => (item.id === updated.id ? updated : item)),
    );
    setUser((current) =>
      current?.id === updated.id ? { ...current, status: updated.status } : current,
    );
    setToast(status === "ACTIVE" ? "User approved" : "User suspended");
  } catch (err) {
    console.error(err);
    setToast(err.message || "Could not update user status");
  }
}

async function createUserInvite(email, role) {
  const invite = await createUserInviteApi(email, role);
  setToast("Invite link created");
  return invite;
}

async function changeFeatureEntitlement(featureKey, entitlement) {
  try {
    const updated = await updateFeatureEntitlementApi(featureKey, entitlement);
    setFeatures((current) => {
      const items = (current.items || []).map((feature) =>
        feature.key === updated.key ? updated : feature,
      );

      return {
        items,
        enabled: Object.fromEntries(items.map((feature) => [feature.key, feature.enabled])),
      };
    });
    setToast(`${updated.name} entitlement updated`);
    if (industryConfig.showQuickBooksModule && featureKey === "quickbooks" && updated.enabled) {
      refreshQuickBooksStatus();
    }
    if (featureKey === "quickbooks" && !updated.enabled) {
      setQuickBooksStatus(defaultQuickBooksStatus);
    }
  } catch (err) {
    setToast(err.message || "Could not update feature entitlement");
  }
}

async function refreshBillingStatus() {
  if (userRole !== "ADMIN") return null;

  try {
    const status = await getBillingStatusApi();
    setBillingStatus(status || defaultBillingStatus);
    if (status?.features) {
      setFeatures(status.features);
    }
    return status;
  } catch (err) {
    setToast(err.message || "Could not load billing status");
    return null;
  }
}

async function startProCheckout() {
  if (userRole !== "ADMIN") return;

  try {
    setIsStartingCheckout(true);
    const result = await startProCheckoutApi();
    if (result?.url) {
      window.location.href = result.url;
      return;
    }
    setToast("Stripe checkout did not return a redirect URL");
  } catch (err) {
    setToast(err.message || "Could not start Pro checkout");
  } finally {
    setIsStartingCheckout(false);
  }
}

async function openBillingPortal() {
  if (userRole !== "ADMIN") return;

  try {
    setIsOpeningBillingPortal(true);
    const result = await openBillingPortalApi();
    if (result?.url) {
      window.location.href = result.url;
      return;
    }
    setToast("Stripe billing portal did not return a redirect URL");
  } catch (err) {
    setToast(err.message || "Could not open billing portal");
  } finally {
    setIsOpeningBillingPortal(false);
  }
}

async function refreshQuickBooksStatus() {
  if (!industryConfig.showQuickBooksModule) return defaultQuickBooksStatus;

  try {
    const status = await getQuickBooksStatusApi();
    setQuickBooksStatus(status);
    return status;
  } catch (err) {
    setToast(err.message || "Could not load QuickBooks status");
    return null;
  }
}

async function loadQuickBooksDiagnostics() {
  if (!industryConfig.showQuickBooksModule || userRole !== "ADMIN") return null;

  try {
    setIsLoadingQuickBooksDiagnostics(true);
    const diagnostics = await getQuickBooksDiagnosticsApi();
    setQuickBooksDiagnostics(diagnostics);
    return diagnostics;
  } catch (err) {
    setToast(err.message || "Could not load QuickBooks diagnostics");
    return null;
  } finally {
    setIsLoadingQuickBooksDiagnostics(false);
  }
}

async function replayQuickBooksWebhookEvent(eventId) {
  if (!industryConfig.showQuickBooksModule || userRole !== "ADMIN" || !eventId) return;

  try {
    setReplayingQuickBooksWebhookEventId(eventId);
    const result = await replayQuickBooksWebhookEventApi(eventId);
    setQuickBooksDiagnostics((current) => {
      if (!current?.webhooks?.recent || !result?.event) return current;
      return {
        ...current,
        webhooks: {
          ...current.webhooks,
          recent: current.webhooks.recent.map((event) =>
            event.id === result.event.id ? result.event : event,
          ),
        },
      };
    });
    await Promise.all([
      loadQuickBooksDiagnostics(),
      refreshInvoices({ quiet: true }),
    ]);
    setToast(
      result?.event?.status === "PROCESSED"
        ? "QuickBooks webhook replayed"
        : "QuickBooks webhook replay attempted",
    );
  } catch (err) {
    setToast(err.message || "Could not replay QuickBooks webhook event");
  } finally {
    setReplayingQuickBooksWebhookEventId("");
  }
}

async function connectQuickBooks() {
  if (!industryConfig.showQuickBooksModule) return;

  try {
    const result = await getQuickBooksConnectUrlApi();
    window.location.href = result.url;
  } catch (err) {
    setToast(err.message || "Could not start QuickBooks connection");
  }
}

async function disconnectQuickBooks() {
  if (!industryConfig.showQuickBooksModule) return;

  try {
    const status = await disconnectQuickBooksApi();
    setQuickBooksStatus(status);
    setToast("QuickBooks disconnected");
  } catch (err) {
    setToast(err.message || "Could not disconnect QuickBooks");
  }
}

function changeUserDraft(id, changes) {
  setUsers((current) =>
    current.map((item) =>
      item.id === id ? { ...item, ...changes } : item,
    ),
  );
}

async function updateUser(user) {
  try {
    const updated = await updateUserApi(user.id, {
      firstName: user.firstName || "",
      lastName: user.lastName || "",
      email: user.email || "",
      role: user.role || "TECHNICIAN",
      status: user.status || "ACTIVE",
    });

    setUsers((current) =>
      current.map((item) => (item.id === updated.id ? updated : item)),
    );
    setUser((current) =>
      current?.id === updated.id ? { ...current, ...updated } : current,
    );
    setToast("User updated");
  } catch (err) {
    console.error(err);
    setToast(err.message || "Could not update user");
  }
}

async function deleteUser(user) {
  const name = [user.firstName, user.lastName].filter(Boolean).join(" ") || user.email;
  if (!confirmDelete(name || "this user")) return;

  try {
    await deleteUserApi(user.id);
    setUsers((current) => current.filter((item) => item.id !== user.id));
    setToast("User deleted");
  } catch (err) {
    console.error(err);
    setToast(err.message || "Could not delete user");
  }
}

function saveInvoicePdfRecord(invoice, pdfRecord) {
  const invoiceKey = invoice.dbId || invoice.id;
  const updatedInvoice = { ...invoice, pdfRecord };

  setInvoices((current) =>
    current.map((item) =>
      (item.dbId || item.id) === invoiceKey ? { ...item, pdfRecord } : item,
    ),
  );
  setEditingInvoice((current) =>
    current && (current.dbId || current.id) === invoiceKey
      ? updatedInvoice
      : current,
  );
}

function saveEstimatePdfRecord(estimate, pdfRecord) {
  const estimateKey = estimate.dbId || estimate.id;
  const updatedEstimate = { ...estimate, pdfRecord };

  setEstimates((current) =>
    current.map((item) =>
      (item.dbId || item.id) === estimateKey ? { ...item, pdfRecord } : item,
    ),
  );
  setEditingEstimate((current) =>
    current && (current.dbId || current.id) === estimateKey
      ? updatedEstimate
      : current,
  );
}

async function handleDownloadEstimatePdf(estimate) {
  try {
    const pdfRecord = await downloadEstimatePdf(estimate, settings);
    saveEstimatePdfRecord(estimate, pdfRecord);
    setToast("Estimate PDF generated");
  } catch (err) {
    console.error(err);
    setToast("Could not generate estimate PDF");
  }
}

async function handleSendEstimatePdf(estimate, recipient) {
  try {
    const estimateId = estimate.dbId || estimate.id;
    const result = await sendEstimatePdfApi(
      estimateId,
      recipient,
      estimatePdfSettings(settings),
    );
    const updatedEstimate = result.estimate
      ? mapEstimate(result.estimate)
      : {
          ...estimate,
          pdfRecord: result.pdfRecord || {
            fileName: result.fileName || `${estimate.publicId || estimate.id}.pdf`,
            generatedAt: result.sentAt || new Date().toISOString(),
            estimateId,
            estimateNumber: estimate.publicId || estimate.id,
            sentTo: result.sentTo || recipient,
          },
        };
    setEstimates((current) =>
      current.map((item) =>
        (item.dbId || item.id) === estimateId ? updatedEstimate : item,
      ),
    );
    setEditingEstimate((current) =>
      current && (current.dbId || current.id) === estimateId
        ? updatedEstimate
        : current,
    );
    setToast("Estimate PDF sent");
  } catch (err) {
    console.error(err);
    setToast(err.message || "Could not send estimate PDF");
  }
}

async function handleSendInvoicePdf(invoice, recipient) {
  try {
    const invoiceId = invoice.dbId || invoice.id;
    const result = await sendInvoicePdfApi(
      invoiceId,
      recipient,
      invoicePdfSettings(settings),
    );
    const updatedInvoice = result.invoice
      ? mapInvoice(result.invoice)
      : {
          ...invoice,
          pdfRecord: result.pdfRecord || {
            fileName: result.fileName || `${invoice.publicId || invoice.id}.pdf`,
            generatedAt: result.sentAt || new Date().toISOString(),
            invoiceId,
            invoiceNumber: invoice.publicId || invoice.id,
            sentTo: result.sentTo || recipient,
          },
        };
    setInvoices((current) =>
      current.map((item) =>
        (item.dbId || item.id) === invoiceId ? updatedInvoice : item,
      ),
    );
    setEditingInvoice((current) =>
      current && (current.dbId || current.id) === invoiceId
        ? updatedInvoice
        : current,
    );
    setToast("Invoice PDF sent");
  } catch (err) {
    console.error(err);
    setToast(err.message || "Could not send invoice PDF");
  }
}

async function handleSyncInvoiceToQuickBooks(invoice) {
  if (!industryConfig.showQuickBooksModule) return;

  try {
    const invoiceId = invoice.dbId || invoice.id;
    const result = await syncInvoiceToQuickBooksApi(invoiceId);
    const syncedInvoice = mapInvoice(result.invoice);

    setInvoices((current) =>
      current.map((item) =>
        (item.dbId || item.id) === invoiceId ? syncedInvoice : item,
      ),
    );
    setEditingInvoice((current) =>
      current && (current.dbId || current.id) === invoiceId
        ? syncedInvoice
        : current,
    );
    setToast(
      result.alreadySynced
        ? "Invoice already synced to QuickBooks"
        : "Invoice sent to QuickBooks",
    );
  } catch (err) {
    console.error(err);
    setToast(err.message || "Could not send invoice to QuickBooks");
    throw err;
  }
}

async function handleRefreshInvoiceFromQuickBooks(invoice) {
  if (!industryConfig.showQuickBooksModule) return;

  try {
    const invoiceId = invoice.dbId || invoice.id;
    const result = await refreshInvoiceFromQuickBooksApi(invoiceId);
    const refreshedInvoice = mapInvoice(result.invoice);

    setInvoices((current) =>
      current.map((item) =>
        (item.dbId || item.id) === invoiceId ? refreshedInvoice : item,
      ),
    );
    setEditingInvoice((current) =>
      current && (current.dbId || current.id) === invoiceId
        ? refreshedInvoice
        : current,
    );
    setToast(
      result.deleted
        ? "QuickBooks invoice was deleted or unavailable"
        : "QuickBooks invoice refreshed",
    );
  } catch (err) {
    console.error(err);
    setToast(err.message || "Could not refresh QuickBooks invoice");
    throw err;
  }
}

  const userRole = user?.role || "TECHNICIAN";
  const allowedPages = pagesForRole(userRole);
  const canAccess = (page) => allowedPages.includes(page);
  const goToFirstAllowedPage = () => setActive(allowedPages[0] || "Dashboard");
  const canUseQuickBooks =
    industryConfig.showQuickBooksModule &&
    userRole === "ADMIN" &&
    Boolean(features.enabled.quickbooks);
  const canUseBackflow =
    industryConfig.showBackflowModule && Boolean(features.enabled.refrigerant_tracking);
  const openLockedBackflowPrompt = () => {
    setLockedFeaturePrompt("refrigerant_tracking");
  };
  const openBillingSettings = () => {
    setLockedFeaturePrompt(null);
    setSettingsInitialTab("integrations");
    setSettingsTabRequestId((current) => current + 1);
    setActive("Settings");
  };
  const toggleSidebarStyle = () => {
    setSettings((current) => ({
      ...current,
      sidebarStyle: current.sidebarStyle === "Compact" ? "Expanded" : "Compact",
    }));
  };
  const visibleTechnicians = mergeTechniciansWithUsers(technicians, users, user);
  const currentTechnician =
    userRole === "TECHNICIAN" ? technicianForUser(user, visibleTechnicians) : null;
  const visibleJobs =
    userRole === "TECHNICIAN"
      ? jobsForTechnician(jobs, currentTechnician, user)
      : jobs;
  const canManageCustomers = userRole !== "TECHNICIAN";
  const canPullQuickBooksCustomers = canUseQuickBooks;
  const hiddenFeatureKeys = new Set([
    ...(!industryConfig.showQuickBooksModule ? ["quickbooks"] : []),
    ...(!industryConfig.showBackflowModule ? ["refrigerant_tracking"] : []),
  ]);
  const visibleFeatures = hiddenFeatureKeys.size
    ? {
        ...features,
        items: (features.items || []).filter((feature) => !hiddenFeatureKeys.has(feature.key)),
        enabled: Object.fromEntries(
          Object.entries(features.enabled || {}).filter(([featureKey]) => !hiddenFeatureKeys.has(featureKey)),
        ),
      }
    : features;
  const openDashboardJobList = (key) => {
    setFocusedJobListKey(key);
    setActive("Dashboard Jobs");
  };
  const todayValue = localDateValue();
  const todaysVisibleJobs = visibleJobs.filter(
    (job) => job.status !== "Paid" && jobOverlapsDate(job, todayValue),
  );
  const readyToInvoiceJobs = jobs.filter(
    (job) => job.status === "Ready to Invoice",
  );
  const urgentCallbackJobs = jobs.filter(
    (job) =>
      urgentCallbackStatuses.includes(job.status) &&
      normalizeText(job.priority) === "urgent",
  );
  const focusedJobLists = {
    today: {
      title: `Today's Scheduled ${industryConfig.jobLabelPlural}`,
      description: `${industryConfig.jobLabelPlural} with schedule dates that include today's date.`,
      jobs: jobs.filter(
        (job) => job.status !== "Paid" && jobOverlapsDate(job, todayValue),
      ),
    },
    needsReview: {
      title: `Needs Review ${industryConfig.jobLabelPlural}`,
      description: `${industryConfig.jobLabelPlural} currently sitting in the Needs Review pipeline column.`,
      jobs: jobs.filter((job) => job.status === "Needs Review"),
    },
    urgentCallbacks: {
      title: `Urgent Callback ${industryConfig.jobLabelPlural}`,
      description:
        `Urgent-priority ${industryConfig.jobLabelPlural.toLowerCase()} currently in New Request, Scheduled, Dispatched, or In Progress.`,
      jobs: urgentCallbackJobs,
    },
    readyToBill: {
      title: `Ready to Invoice ${industryConfig.jobLabelPlural}`,
      description: `${industryConfig.jobLabelPlural} currently sitting in the Ready to Invoice pipeline column.`,
      jobs: readyToInvoiceJobs,
    },
    closeoutHealth: {
      title: "Missing Closeout Items",
      description:
        `Pipeline ${industryConfig.jobLabelPlural.toLowerCase()} with unchecked closeout items: Dispatched, In Progress, Needs Review, and Ready to Invoice.`,
      jobs: jobs.filter(
        (job) =>
          pipelineCloseoutStatuses.includes(job.status) &&
          (job.missing?.length || 0) > 0,
      ),
    },
  };
  const focusedJobList =
    focusedJobLists[focusedJobListKey] || focusedJobLists.today;

  const normalizedSearch = searchQuery.trim().toLowerCase();
  const matchesSearch = (...values) =>
    normalizedSearch &&
    values
      .filter(Boolean)
      .join(" ")
      .toLowerCase()
      .includes(normalizedSearch);
  const searchResults = normalizedSearch
    ? [
        ...customers.map((customer, index) => ({
          id: `customer-${customer.id || index}`,
          type: industryConfig.customerLabel,
          title: customer.name,
          meta: [customer.contactName, customer.email, customer.phone]
            .filter(Boolean)
            .join(" • "),
          icon: "users",
          tone: "blue",
          show: matchesSearch(
            customer.name,
            customer.contactName,
            customer.email,
            customer.phone,
            customer.address,
            customer.city,
            customer.plan,
          ),
          action: () => {
            setActive("Customers");
            if (canManageCustomers) {
              openEditCustomer(customer, index);
            }
          },
        })),
        ...visibleJobs.map((job) => ({
          id: `job-${job.id}`,
          type: job.status === "Paid" ? `${industryConfig.jobLabel} History` : industryConfig.jobLabel,
          title: `${job.id} • ${job.customer}`,
          meta: [job.type, job.status, job.tech, job.address].filter(Boolean).join(" • "),
          icon: "clipboard",
          tone: job.status === "Paid" ? "green" : "slate",
          show: matchesSearch(
            job.id,
            job.customer,
            job.customerName,
            job.type,
            job.status,
            job.tech,
            job.address,
            job.revenue,
          ),
          action: () => {
            if (canAccess("Jobs") || canAccess("Job History")) {
              setActive(job.status === "Paid" ? "Job History" : "Jobs");
            }
            openJobCard(job);
          },
        })),
        ...visibleTechnicians.map((technician) => ({
          id: `technician-${technician.id}`,
          type: industryConfig.technicianLabel,
          title: technician.name,
          meta: [technician.role, technician.availability, technician.serviceArea]
            .filter(Boolean)
            .join(" • "),
          icon: "user",
          tone: "purple",
          show: canAccess("Technicians") && matchesSearch(
            technician.name,
            technician.email,
            technician.phone,
            technician.role,
            technician.availability,
            technician.serviceArea,
          ),
          action: () => {
            setActive("Technicians");
            setEditingTechnician(technician);
          },
        })),
        ...estimates.map((estimate) => ({
          id: `estimate-${estimate.dbId || estimate.id}`,
          type: "Estimate",
          title: `${estimate.id} • ${estimate.customerName}`,
          meta: [estimate.name, estimate.status, estimate.value].filter(Boolean).join(" • "),
          icon: "file",
          tone: "blue",
          show: matchesSearch(
            estimate.id,
            estimate.publicId,
            estimate.customerName,
            estimate.name,
            estimate.status,
            estimate.value,
            estimate.problemDescription,
          ),
          action: () => {
            setActive("Estimates");
            setEditingEstimate(estimate);
          },
        })),
        ...invoices.map((invoice) => ({
          id: `invoice-${invoice.dbId || invoice.id}`,
          type: "Invoice",
          title: `${invoice.id} • ${invoice.name || invoice.customerName}`,
          meta: [invoice.status, formatCurrency(invoiceAmountValue(invoice)), invoice.terms].filter(Boolean).join(" • "),
          icon: "dollar",
          tone: invoice.status === "Paid" ? "green" : "blue",
          show: matchesSearch(
            invoice.id,
            invoice.publicId,
            invoice.name,
            invoice.customerName,
            invoice.status,
            formatCurrency(invoiceAmountValue(invoice)),
            invoice.terms,
            invoice.note,
          ),
          action: () => {
            setActive("Invoices");
            setEditingInvoice(invoice);
          },
        })),
      ]
        .filter((result) => result.show)
        .slice(0, 10)
    : [];

  function selectSearchResult(result) {
    result.action();
    setSearchQuery("");
  }

  const content = {
    Platform: canAccess("Platform") && (
        <SuperAdminView
          stats={superAdminStats}
          loading={isLoadingSuperAdminStats}
          onRefresh={refreshSuperAdminStats}
          notificationConfig={superAdminNotificationConfig}
          onSendNotificationTest={sendSuperAdminNotificationTest}
          twoFactorStatus={twoFactorStatus}
          twoFactorSetup={twoFactorSetup}
          onStartTwoFactorSetup={startTwoFactorSetup}
          onEnableTwoFactor={enableTwoFactor}
          onDisableTwoFactor={disableTwoFactor}
          onApproveCompany={approveCompany}
          onDenyCompany={denyCompany}
          onDenyCompanyUser={denyCompanyUser}
          onDeleteCompany={deleteCompany}
        />
    ),
    Dashboard: canAccess("Dashboard") && (
      userRole === "TECHNICIAN" ? (
        <TechnicianDashboard
          jobs={todaysVisibleJobs}
          technician={currentTechnician}
          companyAddress={settings.companyAddress}
          onOpen={openJobCard}
          onGoCustomers={() => setActive("Customers")}
          onRouteOrderChange={updateRouteOrder}
        />
      ) : (
        <Dashboard
          jobs={jobs}
          technicians={visibleTechnicians}
          onOpen={openJobCard}
          onOpenInvoiceDraft={openInvoiceFromJob}
          onNewJob={() => setCreating(true)}
          onGoJobs={() => setActive("Jobs")}
          onOpenJobList={openDashboardJobList}
        />
      )
    ),
    "Dashboard Jobs": canAccess("Dashboard") && (
      <FocusedJobsView
        title={focusedJobList.title}
        description={focusedJobList.description}
        jobs={focusedJobList.jobs}
        onOpen={openJobCard}
        onOpenInvoiceDraft={openInvoiceFromJob}
        onBack={() => setActive("Dashboard")}
      />
    ),
    Jobs: canAccess("Jobs") && (
      <JobsView
        jobs={jobs}
        onOpen={openJobCard}
        onNewJob={() => setCreating(true)}
        onMoveJob={moveJob}
      />
    ),
    "Jobs Calendar": canAccess("Jobs Calendar") && (
      <JobsCalendarView
        jobs={jobs}
        technicians={visibleTechnicians}
        onOpen={openJobCard}
        onNewJob={() => setCreating(true)}
        onScheduleJob={scheduleJob}
      />
    ),
    "Job History": canAccess("Job History") && (
      <JobHistoryView
        jobs={jobs}
        invoices={invoices}
        onOpen={setSelectedJob}
        onOpenInvoice={setEditingInvoice}
      />
    ),
    Dispatch: canAccess("Dispatch") && (
      <DispatchView
        jobs={todaysVisibleJobs}
        onOpen={openJobCard}
        onRouteOrderChange={updateRouteOrder}
        routeStartAddress={settings.routeStartAddress || settings.companyAddress}
        technicians={visibleTechnicians}
        routeOriginMode="company"
      />
    ),
    Technicians: canAccess("Technicians") && (
      <TechniciansView
        technicians={visibleTechnicians}
        jobs={jobs}
        onNewTechnician={() => setCreatingTechnician(true)}
        onEditTechnician={setEditingTechnician}
      />
    ),
    Customers: canAccess("Customers") && (
      <CustomersView
        customers={customers}
        onNewCustomer={() => openCreateCustomer()}
        onImportCustomers={importCustomersFromCsv}
        onPreviewQuickBooksCustomers={previewQuickBooksCustomerImport}
        onEditCustomer={openEditCustomer}
        canManageCustomers={canManageCustomers}
        canPullQuickBooksCustomers={canPullQuickBooksCustomers}
        quickBooksConnected={Boolean(quickBooksStatus.connected)}
        isPreviewingQuickBooksCustomers={isPreviewingQuickBooksCustomers}
      />
    ),
    "Backflow Assemblies": canAccess("Backflow Assemblies") && canUseBackflow && (
      <BackflowUsageView
        assemblies={refrigerantAssemblies}
        customers={customers}
        technicians={visibleTechnicians}
        loading={isLoadingBackflows}
        onRefresh={() => refreshBackflowAssemblies()}
        onCreateAsset={() => setCreatingBackflowAsset(true)}
        onEditAsset={setEditingBackflowAsset}
        onRecordEvent={openBackflowEventDraft}
        onEditTechnician={openTechnicianProfile}
        canCreateAsset={["ADMIN", "SERVICE_MANAGER"].includes(userRole)}
        canManageEvents={["ADMIN", "SERVICE_MANAGER"].includes(userRole)}
        events={refrigerantEvents}
        onEditEvent={setEditingBackflowEvent}
        onViewEvent={openBackflowEventDetails}
      />
    ),
    "Backflow Calendar": canAccess("Backflow Calendar") && canUseBackflow && (
      <BackflowCalendarView
        assemblies={refrigerantAssemblies}
        cylinders={refrigerantCylinders}
        customers={customers}
        technicians={visibleTechnicians}
        events={refrigerantEvents}
        loading={isLoadingBackflows}
        onRefresh={() => refreshBackflowAssemblies()}
        onEditAsset={setEditingBackflowAsset}
        onEditEvent={setEditingBackflowEvent}
        onViewEvent={openBackflowEventDetails}
        onRecordEvent={openBackflowEventDraft}
        onDownloadAuditPacket={downloadBackflowEventAuditPacket}
        onEditTechnician={openTechnicianProfile}
        onCreateCylinder={() => setCreatingBackflowCylinder(true)}
        onEditCylinder={setEditingBackflowCylinder}
      />
    ),
    "Record Event": canAccess("Record Event") && canUseBackflow && (
      <BackflowEventsView
        events={refrigerantEvents}
        assemblies={refrigerantAssemblies}
        onRecordEvent={() => openBackflowEventDraft("__default__")}
        onEditEvent={setEditingBackflowEvent}
        onViewEvent={openBackflowEventDetails}
        canManageEvents={["ADMIN", "SERVICE_MANAGER"].includes(userRole)}
      />
    ),
    "Compliance Reports": canAccess("Compliance Reports") && canUseBackflow && (
      <BackflowReportsView
        assemblies={refrigerantAssemblies}
        cylinders={refrigerantCylinders}
        customers={customers}
        technicians={visibleTechnicians}
        events={refrigerantEvents}
        loading={isLoadingBackflows}
        onRefresh={() => refreshBackflowAssemblies()}
        onEditAsset={setEditingBackflowAsset}
        onRecordEvent={openBackflowEventDraft}
        onEditEvent={setEditingBackflowEvent}
        onViewEvent={openBackflowEventDetails}
        onDownloadAuditPacket={downloadBackflowEventAuditPacket}
        onEditTechnician={openTechnicianProfile}
        onCreateCylinder={() => setCreatingBackflowCylinder(true)}
        onEditCylinder={setEditingBackflowCylinder}
        onExportCsv={exportBackflowReportCsv}
        onExportPdf={exportBackflowReportPdf}
        onExportAuditPacket={exportBackflowReportAuditPacket}
        onSendReport={sendBackflowReport}
        onSendAuditPacket={sendBackflowReportAuditPacket}
        onLoadMonthlyRecovery={loadBackflowMonthlyRecovery}
        onExportMonthlyRecoveryCsv={exportBackflowMonthlyRecoveryCsv}
        onExportMonthlyRecoveryPdf={exportBackflowMonthlyRecoveryPdf}
        onSendMonthlyRecovery={sendBackflowMonthlyRecovery}
        auditLog={refrigerantAuditLog}
        auditLogLoading={isLoadingBackflows}
      />
    ),
    Estimates: canAccess("Estimates") && (
      <EstimatesView
        estimates={estimates}
        onNewEstimate={() => setShowEstimateModal(true)}
        onEditEstimate={setEditingEstimate}
      />
    ),
    Invoices: canAccess("Invoices") && (
      <InvoicePipeline
        invoices={invoices}
        onNewInvoice={openBlankInvoice}
        onEditInvoice={setEditingInvoice}
        onPreviewQuickBooksInvoices={previewQuickBooksInvoiceImport}
        canPullQuickBooksInvoices={canPullQuickBooksCustomers}
        quickBooksConnected={Boolean(quickBooksStatus.connected)}
        isPreviewingQuickBooksInvoices={isPreviewingQuickBooksInvoices}
      />
    ),
    Reports: canAccess("Reports") && (
      <ReportsView jobs={jobs} estimates={estimates} invoices={invoices} />
    ),
    Settings: canAccess("Settings") && (
      <SettingsView
        key={settingsTabRequestId}
        settings={settings}
        onSettingsChange={setSettings}
        emailSettings={emailSettings}
        onEmailSettingsChange={updateEmailSettings}
        onSaveEmailSettings={saveEmailSettings}
        onTestEmailSettings={testEmailSettings}
        isTestingEmailSettings={isTestingEmailSettings}
        onPreviewInvoicePdf={previewInvoicePdf}
        isPreviewingInvoicePdf={isPreviewingInvoicePdf}
        userRole={userRole}
        users={users}
        technicians={visibleTechnicians}
        currentUserId={user?.id}
        onChangeUserRole={changeUserRole}
        onChangeUserStatus={changeUserStatus}
        onChangeUserDraft={changeUserDraft}
        onCreateUserInvite={createUserInvite}
        onUpdateUser={updateUser}
        onDeleteUser={deleteUser}
        features={visibleFeatures}
        onChangeFeatureEntitlement={changeFeatureEntitlement}
        billingStatus={billingStatus}
        isStartingCheckout={isStartingCheckout}
        isOpeningBillingPortal={isOpeningBillingPortal}
        onStartProCheckout={startProCheckout}
        onOpenBillingPortal={openBillingPortal}
        onRefreshBillingStatus={refreshBillingStatus}
        initialTab={settingsInitialTab}
        quickBooksStatus={quickBooksStatus}
        quickBooksDiagnostics={quickBooksDiagnostics}
        isLoadingQuickBooksDiagnostics={isLoadingQuickBooksDiagnostics}
        replayingQuickBooksWebhookEventId={replayingQuickBooksWebhookEventId}
        onRefreshQuickBooksStatus={refreshQuickBooksStatus}
        onLoadQuickBooksDiagnostics={loadQuickBooksDiagnostics}
        onReplayQuickBooksWebhookEvent={replayQuickBooksWebhookEvent}
        onConnectQuickBooks={connectQuickBooks}
        onDisconnectQuickBooks={disconnectQuickBooks}
      />
    ),
  }[active] || (
    <ShellCard className="p-8">
      <Badge tone="amber">Restricted</Badge>
      <h2 className="mt-4 text-2xl font-bold text-slate-950">
        You do not have access to {active}.
      </h2>
      <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-500">
        Your account role is {roleLabels[userRole] || industryConfig.technicianLabel}. Choose an
        available section from the sidebar.
      </p>
      <div className="mt-5">
        <Button variant="blue" onClick={goToFirstAllowedPage}>
          Go to {allowedPages[0] || "Dashboard"}
        </Button>
      </div>
    </ShellCard>
  );
  const sidebarCloseoutHealth = getCloseoutHealth(jobs);
  const accentClass = `app-accent-${normalizeText(settings.accentColor || "Blue")}`;

  return (
    <Suspense fallback={<LazyFallback label="Loading section..." isDark={settings.theme === "dark"} />}>
      <div
        className={classNames(
          "min-h-screen bg-slate-50 text-slate-900",
          settings.theme === "dark" && "app-dark",
          accentClass,
        )}
      >
        <div className="flex min-h-screen">
          <Sidebar
            active={active}
            setActive={setActive}
            open={sidebarOpen}
            setOpen={setSidebarOpen}
            userRole={userRole}
            closeoutHealth={sidebarCloseoutHealth}
            user={user}
            refrigerantEnabled={canUseBackflow}
            onLockedBackflow={openLockedBackflowPrompt}
            sidebarStyle={settings.sidebarStyle}
            onSidebarStyleToggle={toggleSidebarStyle}
          />

          <main className="min-w-0 flex-1">
            <Header
              active={active}
              setOpen={setSidebarOpen}
              onNewJob={() => setCreating(true)}
              onLogout={handleLogout}
              user={user}
              searchQuery={searchQuery}
              onSearchChange={setSearchQuery}
              searchResults={searchResults}
              onSearchSelect={selectSearchResult}
            />

            <div className="px-4 pb-4 pt-6 lg:p-8">{content}</div>
          </main>
        </div>

        {sidebarOpen && (
          <div
            className="fixed inset-0 z-30 bg-slate-950/40 lg:hidden"
            onClick={() => setSidebarOpen(false)}
          />
        )}

      {industryConfig.showBackflowModule && lockedFeaturePrompt === "refrigerant_tracking" && (
        <LockedFeatureModal
          userRole={userRole}
          onClose={() => setLockedFeaturePrompt(null)}
          onOpenBilling={openBillingSettings}
        />
      )}

      {creating && (
        <CreateJobModal
          onClose={() => setCreating(false)}
          onCreate={createJob}
          customers={customers}
          technicians={visibleTechnicians}
          defaultTech={settings.defaultTechnician}
          defaultWindow={settings.defaultWindow}
        />
      )}

      {creatingTechnician && (
        <TechnicianFormModal
          onClose={() => setCreatingTechnician(false)}
          onSave={createTechnician}
        />
      )}

      {editingTechnician && (
        <TechnicianFormModal
          technician={editingTechnician}
          onClose={() => setEditingTechnician(null)}
          onSave={updateTechnician}
          onDelete={deleteTechnician}
          onUploadCertification={uploadTechnicianCertificationDocument}
          onOpenCertification={openTechnicianCertificationDocument}
        />
      )}

      {creatingCustomer && (
        <CustomerFormModal
          mode="create"
          customer={customerDraft}
          onClose={closeCreateCustomer}
          onSave={createCustomer}
        />
      )}

      {editingCustomer && (
        <CustomerFormModal
          mode="edit"
          customer={editingCustomer}
          onClose={() => setEditingCustomer(null)}
          onSave={updateCustomer}
          onDelete={deleteCustomer}
        />
      )}

      {industryConfig.showBackflowModule && creatingBackflowAsset && (
        <BackflowAssetModal
          customers={customers}
          onClose={() => setCreatingBackflowAsset(false)}
          onSave={createBackflowAsset}
        />
      )}

      {industryConfig.showBackflowModule && editingBackflowAsset && (
        <BackflowAssetModal
          asset={editingBackflowAsset}
          customers={customers}
          onClose={() => setEditingBackflowAsset(null)}
          onSave={updateBackflowAsset}
          onDelete={deleteBackflowAsset}
        />
      )}

      {industryConfig.showBackflowModule && creatingBackflowCylinder && (
        <BackflowCylinderModal
          technicians={visibleTechnicians}
          onClose={() => setCreatingBackflowCylinder(false)}
          onSave={createBackflowCylinder}
        />
      )}

      {industryConfig.showBackflowModule && editingBackflowCylinder && (
        <BackflowCylinderModal
          cylinder={editingBackflowCylinder}
          technicians={visibleTechnicians}
          onClose={() => setEditingBackflowCylinder(null)}
          onSave={updateBackflowCylinder}
          onDelete={deleteBackflowCylinder}
        />
      )}

      {industryConfig.showBackflowModule && recordingBackflowEventDraft && (
        <BackflowEventModal
          assemblies={refrigerantAssemblies}
          jobs={jobs}
          defaultAssetId={recordingBackflowEventDraft.assetId === "__default__" ? null : recordingBackflowEventDraft.assetId}
          defaultEventType={recordingBackflowEventDraft.eventType}
          onClose={() => setRecordingBackflowEventDraft(null)}
          onSave={createBackflowEvent}
        />
      )}

      {industryConfig.showBackflowModule && viewingBackflowEvent && (
        <BackflowEventDetailModal
          eventRecord={viewingBackflowEvent}
          assemblies={refrigerantAssemblies}
          jobs={jobs}
          canEdit={["ADMIN", "SERVICE_MANAGER"].includes(userRole)}
          onClose={() => setViewingBackflowEvent(null)}
          onEdit={editBackflowEventFromDetails}
          onDelete={deleteBackflowEvent}
          onDownloadAuditPacket={downloadBackflowEventAuditPacket}
          onCreateAttachment={(attachment) =>
            createBackflowEventAttachment(viewingBackflowEvent.id, attachment)
          }
          onDeleteAttachment={(attachmentId) =>
            deleteBackflowEventAttachment(viewingBackflowEvent.id, attachmentId)
          }
          onOpenAttachment={(attachment) =>
            openBackflowEventAttachment(viewingBackflowEvent.id, attachment)
          }
        />
      )}

      {industryConfig.showBackflowModule && editingBackflowEvent && (
        <BackflowEventModal
          eventRecord={editingBackflowEvent}
          assemblies={refrigerantAssemblies}
          jobs={jobs}
          onClose={() => setEditingBackflowEvent(null)}
          onSave={updateBackflowEvent}
          onDelete={deleteBackflowEvent}
          onCreateAttachment={(attachment) =>
            createBackflowEventAttachment(editingBackflowEvent.id, attachment)
          }
          onDeleteAttachment={(attachmentId) =>
            deleteBackflowEventAttachment(editingBackflowEvent.id, attachmentId)
          }
          onOpenAttachment={(attachment) =>
            openBackflowEventAttachment(editingBackflowEvent.id, attachment)
          }
        />
      )}

      {industryConfig.showQuickBooksModule && quickBooksCustomerImportPreview && (
        <QuickBooksCustomerImportModal
          preview={quickBooksCustomerImportPreview}
          onClose={() => setQuickBooksCustomerImportPreview(null)}
          onCommit={commitQuickBooksCustomerImport}
          isImporting={isImportingQuickBooksCustomers}
        />
      )}

      {industryConfig.showQuickBooksModule && quickBooksInvoiceImportPreview && (
        <QuickBooksInvoiceImportModal
          preview={quickBooksInvoiceImportPreview}
          onClose={() => setQuickBooksInvoiceImportPreview(null)}
          onCommit={commitQuickBooksInvoiceImport}
          isImporting={isImportingQuickBooksInvoices}
        />
      )}

      {creatingInvoice && (
        <InvoiceModal
          draft={invoiceDraft}
          customers={customers}
          jobs={jobs}
          onClose={closeCreateInvoice}
          onCreate={createInvoice}
          quickBooksEntitled={canUseQuickBooks}
          quickBooksConnected={canUseQuickBooks && Boolean(quickBooksStatus.connected)}
        />
      )}

      {editingInvoice && (
        <InvoiceModal
          invoice={editingInvoice}
          customers={customers}
          jobs={jobs}
          onClose={() => setEditingInvoice(null)}
          onCreate={updateInvoice}
          onDelete={deleteInvoice}
          onDownloadPdf={handleDownloadInvoicePdf}
          onSendPdf={handleSendInvoicePdf}
          onSyncQuickBooks={handleSyncInvoiceToQuickBooks}
          onRefreshQuickBooks={handleRefreshInvoiceFromQuickBooks}
          quickBooksEntitled={canUseQuickBooks}
          quickBooksConnected={canUseQuickBooks && Boolean(quickBooksStatus.connected)}
        />
      )}

      {selectedJob && (
        <JobDetailModal
          job={selectedJob}
          customers={customers}
          technicians={visibleTechnicians}
          onClose={() => setSelectedJob(null)}
          onSave={updateJob}
          onDelete={deleteJob}
          onCreateInvoice={openInvoiceFromJob}
          onLoadAttachments={refreshJobAttachments}
          onCreateAttachment={createJobAttachment}
          onDeleteAttachment={deleteJobAttachment}
          onOpenAttachment={openJobAttachment}
          canManageJob={userRole !== "TECHNICIAN"}
        />
      )}

      {showEstimateModal && (
        <CreateEstimateModal
          customers={customers}
          onClose={() => setShowEstimateModal(false)}
          onCreate={createEstimate}
        />
      )}

      {editingEstimate && (
        <CreateEstimateModal
          estimate={editingEstimate}
          customers={customers}
          onClose={() => setEditingEstimate(null)}
          onCreate={updateEstimate}
          onDelete={deleteEstimate}
          onDownloadPdf={handleDownloadEstimatePdf}
          onSendPdf={handleSendEstimatePdf}
        />
      )}

        {toast && <Toast message={toast} onClose={() => setToast(null)} />}
      </div>
    </Suspense>
  );
}
