import { useState } from "react";
import Button from "./ui/Button";
import Icon from "./ui/Icon";
import Badge from "./ui/Badge";
import { classNames } from "./ui/classNames";
import ShellCard from "./ui/ShellCard";
import { SettingsField, SettingsInput, SettingsSelect } from "./ui/SettingsFields";
import { industryConfig } from "../config/industry";

const nav = [
  ["Dashboard", "home", "Work"],
  ["Jobs", "clipboard", "Work"],
  ["Schedule", "calendar", "Work"],
  ["Dispatch", "map", "Work"],
  ["History", "clock", "Work"],
  ["Customers", "users", "People"],
  ["Technicians", "user", "People"],
  ["Estimates", "file", "Billing"],
  ["Invoices", "dollar", "Billing"],
  ["Reports", "bars", "Billing"],
  ["Backflow", "gauge", "Admin"],
  ["Settings", "settings", "Admin"],
];

const navDisplayLabels = {
  Jobs: industryConfig.jobLabelPlural,
  Schedule: `${industryConfig.jobLabel} Schedule`,
  History: `${industryConfig.jobLabel} History`,
  Customers: industryConfig.customerLabelPlural,
  Technicians: industryConfig.technicianLabelPlural,
};

const navDisplayLabel = (label) => navDisplayLabels[label] || label;

const roleLabels = {
  ADMIN: "Admin",
  SERVICE_MANAGER: "Service Manager",
  BOOKKEEPER: "Bookkeeper",
  TECHNICIAN: industryConfig.technicianLabel,
};

const assignableRoleOptions = ["ADMIN", "SERVICE_MANAGER", "BOOKKEEPER", "TECHNICIAN"].map(
  (value) => ({ value, label: roleLabels[value] }),
);

const userStatusLabels = {
  ACTIVE: "Active",
  PENDING: "Pending",
  SUSPENDED: "Suspended",
};

const userStatusTones = {
  ACTIVE: "green",
  PENDING: "amber",
  SUSPENDED: "red",
};

function SettingsCheckbox({ checked, onChange }) {
  return (
    <label className="flex h-12 items-center gap-3 rounded-2xl border border-slate-200 bg-slate-50 px-4 text-sm font-semibold text-slate-700">
      <input
        type="checkbox"
        checked={checked}
        onChange={(event) => onChange(event.target.checked)}
        className="h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
      />
      Use SSL/TLS
    </label>
  );
}

function SettingsSection({ title, description, children }) {
  return (
    <ShellCard className="p-5">
      <div className="mb-5">
        <h3 className="text-base font-bold text-slate-950">{title}</h3>
        <p className="mt-1 text-sm text-slate-500">{description}</p>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">{children}</div>
    </ShellCard>
  );
}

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

function compactDate(value) {
  if (!value) return "Not scheduled";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Not scheduled";
  return date.toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

function maskRealmId(value) {
  const text = String(value || "");
  if (text.length <= 8) return text || "Not connected";
  return `${text.slice(0, 4)}...${text.slice(-4)}`;
}

function DiagnosticStat({ label, value }) {
  return (
    <div className="min-w-0 rounded-xl border border-slate-200 bg-white px-3 py-2">
      <div className="text-[0.68rem] font-bold uppercase text-slate-400">
        {label}
      </div>
      <div className="mt-1 truncate text-sm font-semibold text-slate-700">
        {value || "Not recorded"}
      </div>
    </div>
  );
}

function quickBooksWebhookStatusTone(status) {
  return {
    PROCESSED: "green",
    PROCESSING: "blue",
    PENDING: "amber",
    FAILED: "red",
  }[status] || "slate";
}

function formatWebhookEntities(event) {
  const resultEvents = event?.result?.events || [];
  if (resultEvents.length) {
    return resultEvents
      .map((item) => {
        const parts = [
          item.operation || "Updated",
          item.name || "Entity",
          item.handled ? "handled" : item.reason || "skipped",
        ];
        return parts.filter(Boolean).join(" ");
      })
      .join(", ");
  }

  const summaryEntities = event?.summary?.entities || [];
  if (summaryEntities.length) {
    return summaryEntities
      .map((item) => `${item.operation || "Updated"} ${item.name || "Entity"}`)
      .join(", ");
  }

  return "No entity details";
}

function shortId(value) {
  const text = String(value || "");
  if (!text) return "No transaction id";
  return text.length > 16 ? `${text.slice(0, 8)}...${text.slice(-6)}` : text;
}

function QuickBooksWebhookEventRow({ event, isReplaying, onReplay }) {
  const handled = event?.result?.handled ?? 0;
  const skipped = event?.result?.skipped ?? 0;
  const canReplay = event?.status === "FAILED";

  return (
    <div className="grid gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm xl:grid-cols-[150px_minmax(0,1fr)_130px_82px] xl:items-center">
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-2">
          <Badge tone={quickBooksWebhookStatusTone(event.status)}>
            {event.status || "Unknown"}
          </Badge>
          <span className="text-xs font-semibold text-slate-400">
            {event.attempts || 0} tries
          </span>
        </div>
        <div className="mt-1 truncate text-xs text-slate-400">
          {shortId(event.transactionId)}
        </div>
      </div>

      <div className="min-w-0">
        <div className="truncate font-semibold text-slate-700">
          {formatWebhookEntities(event)}
        </div>
        {event.lastError ? (
          <div className="mt-1 truncate text-xs font-semibold text-red-600">
            {event.lastError}
          </div>
        ) : (
          <div className="mt-1 text-xs text-slate-400">
            {handled} handled • {skipped} skipped
          </div>
        )}
      </div>

      <div className="text-xs font-semibold text-slate-500 xl:text-right">
        <div>{compactDateTime(event.receivedAt)}</div>
        {event.processedAt && (
          <div className="text-slate-400">
            Processed {compactDateTime(event.processedAt)}
          </div>
        )}
      </div>

      <div className="xl:text-right">
        {canReplay ? (
          <Button
            type="button"
            variant="secondary"
            className="rounded-xl px-3 py-2 text-xs"
            onClick={() => onReplay?.(event.id)}
            disabled={isReplaying}
          >
            {isReplaying ? "Retrying" : "Replay"}
          </Button>
        ) : (
          <span className="text-xs font-semibold text-slate-400">No action</span>
        )}
      </div>
    </div>
  );
}


function SettingsView({
  settings,
  onSettingsChange,
  emailSettings,
  onEmailSettingsChange,
  onSaveEmailSettings,
  onTestEmailSettings,
  isTestingEmailSettings,
  onPreviewInvoicePdf,
  isPreviewingInvoicePdf,
  userRole,
  users,
  technicians,
  currentUserId,
  onChangeUserRole,
  onChangeUserStatus,
  onChangeUserDraft,
  onCreateUserInvite,
  onUpdateUser,
  onDeleteUser,
  features,
  onChangeFeatureEntitlement,
  billingStatus,
  isStartingCheckout,
  isOpeningBillingPortal,
  onStartProCheckout,
  onOpenBillingPortal,
  onRefreshBillingStatus,
  initialTab,
  quickBooksStatus,
  quickBooksDiagnostics,
  isLoadingQuickBooksDiagnostics,
  replayingQuickBooksWebhookEventId,
  onRefreshQuickBooksStatus,
  onLoadQuickBooksDiagnostics,
  onReplayQuickBooksWebhookEvent,
  onConnectQuickBooks,
  onDisconnectQuickBooks,
}) {
  const [inviteEmail, setInviteEmail] = useState("");
  const [inviteRole, setInviteRole] = useState("TECHNICIAN");
  const [inviteLink, setInviteLink] = useState("");
  const [inviteBusy, setInviteBusy] = useState(false);
  const [inviteError, setInviteError] = useState("");
  const [quickBooksDiagnosticsOpen, setQuickBooksDiagnosticsOpen] = useState(false);
  const [activeSettingsTab, setActiveSettingsTab] = useState(initialTab || "company");
  const accentOptions = [
    { label: "Blue", color: "#2563eb" },
    { label: "Emerald", color: "#059669" },
    { label: "Amber", color: "#f59e0b" },
    { label: "Violet", color: "#7c3aed" },
  ];
  const update = (key, value) =>
    onSettingsChange((current) => ({ ...current, [key]: value }));
  const selectDefaultTechnician = (technicianName) => {
    const technician = technicians.find((item) => item.name === technicianName);

    onSettingsChange((current) => ({
      ...current,
      defaultTechnician: technician?.name || technicianName,
      defaultWindow: technician?.defaultWindow || current.defaultWindow,
      routeStartAddress: technician?.routeStartAddress || current.routeStartAddress,
    }));
  };
  const handleInvoiceLogoUpload = (event) => {
    const file = event.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = () => {
      onSettingsChange((current) => ({
        ...current,
        invoiceLogoDataUrl: reader.result || "",
        invoiceLogoName: file.name,
      }));
    };
    reader.readAsDataURL(file);
  };
  const createInvite = async () => {
    setInviteError("");
    setInviteLink("");

    if (!inviteEmail.trim()) {
      setInviteError("Email is required.");
      return;
    }

    setInviteBusy(true);
    try {
      const invite = await onCreateUserInvite(inviteEmail.trim(), inviteRole);
      setInviteLink(`${window.location.origin}${invite.invitePath}`);
      setInviteEmail("");
    } catch (err) {
      setInviteError(err.message || "Could not create invite.");
    } finally {
      setInviteBusy(false);
    }
  };
  const settingsTabs = [
    { id: "company", label: "Company", description: "Profile, dispatch defaults, and workspace details." },
    userRole === "ADMIN" && { id: "team", label: "Team", description: "Invites, users, roles, and approvals." },
    { id: "documents", label: "Documents", description: "Estimate and invoice defaults." },
    { id: "email", label: "Email", description: "SMTP delivery settings." },
    userRole === "ADMIN" && { id: "integrations", label: "Integrations", description: "Premium modules and connected services." },
    { id: "appearance", label: "Appearance", description: "Theme, accent, and sidebar preferences." },
  ].filter(Boolean);
  const activeTab = settingsTabs.some((tab) => tab.id === activeSettingsTab)
    ? activeSettingsTab
    : settingsTabs[0].id;
  const activeTabDetails = settingsTabs.find((tab) => tab.id === activeTab);
  const billingConfigured = Boolean(billingStatus?.configured);
  const proActive = Boolean(billingStatus?.pro?.active);
  const billingStatusLabel = proActive
    ? "Pro active"
    : billingConfigured
      ? "Not subscribed"
      : "Billing setup needed";
  const billingStatusTone = proActive ? "green" : billingConfigured ? "amber" : "slate";
  const shouldHighlightUpgrade = billingConfigured && !proActive;
  const showUpgradeShortcut = userRole === "ADMIN" && shouldHighlightUpgrade;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-slate-950">Settings</h2>
          <p className="text-sm text-slate-500">
            Local workspace preferences for appearance, company details, and defaults.
          </p>
        </div>
        <Badge tone="slate">
          {settings.theme === "dark" ? "Dark mode" : "Light mode"}
        </Badge>
      </div>

      <ShellCard className="overflow-hidden">
        <div className="flex gap-2 overflow-x-auto border-b border-slate-100 p-2">
          {settingsTabs.map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveSettingsTab(tab.id)}
              className={classNames(
                "shrink-0 rounded-xl px-4 py-2 text-sm font-semibold transition",
                activeTab === tab.id
                  ? "bg-blue-600 text-white"
                  : "text-slate-600 hover:bg-slate-100 hover:text-slate-950",
              )}
            >
              {tab.label}
            </button>
          ))}
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3 p-5">
          <div>
            <h3 className="text-base font-bold text-slate-950">{activeTabDetails?.label}</h3>
            <p className="mt-1 text-sm text-slate-500">{activeTabDetails?.description}</p>
          </div>
          {showUpgradeShortcut && (
            <button
              type="button"
              onClick={() => setActiveSettingsTab("integrations")}
              className="rounded-xl border border-blue-200 bg-blue-50/70 px-4 py-2 text-sm font-bold text-blue-700 shadow-sm shadow-blue-200/40 ring-1 ring-blue-100 transition hover:bg-blue-100"
            >
              Upgrade to Pro
            </button>
          )}
        </div>
      </ShellCard>

      {activeTab === "appearance" && (
      <SettingsSection
        title="Appearance"
        description="Control how the workspace opens and feels while you work."
      >
        <SettingsField label="Theme">
          <div className="theme-toggle-track grid grid-cols-2 gap-2 rounded-2xl border border-slate-200 bg-slate-100 p-1">
            {["light", "dark"].map((theme) => (
              <button
                key={theme}
                onClick={() => update("theme", theme)}
                className={classNames(
                  "rounded-xl px-3 py-2 text-sm font-semibold capitalize transition",
                  settings.theme === theme
                    ? "theme-toggle-active bg-white text-slate-950 ring-1 ring-slate-200"
                    : "text-slate-500 hover:text-slate-800",
                )}
              >
                {theme}
              </button>
            ))}
          </div>
        </SettingsField>
        <SettingsField label="Sidebar Style">
          <SettingsSelect
            value={settings.sidebarStyle}
            onChange={(value) => update("sidebarStyle", value)}
            options={["Expanded", "Compact"]}
          />
        </SettingsField>
        <SettingsField label="Accent Color">
          <div className="grid grid-cols-4 gap-2">
            {accentOptions.map((accent) => (
              <button
                key={accent.label}
                type="button"
                onClick={() => update("accentColor", accent.label)}
                className={classNames(
                  "grid h-11 place-items-center rounded-2xl border transition focus:outline-none focus:ring-4 focus:ring-blue-50",
                  settings.accentColor === accent.label
                    ? "border-slate-950 bg-white"
                    : "border-slate-200 bg-slate-50 hover:bg-white",
                )}
                aria-label={accent.label}
                title={accent.label}
              >
                <span
                  className="h-5 w-5 rounded-full"
                  style={{ backgroundColor: accent.color }}
                />
              </button>
            ))}
          </div>
        </SettingsField>
        <SettingsField label="Default Landing Page">
          <SettingsSelect
            value={settings.defaultLandingPage}
            onChange={(value) => update("defaultLandingPage", value)}
            options={nav.map(([label]) => ({
              value: label,
              label: navDisplayLabel(label),
            }))}
          />
        </SettingsField>
      </SettingsSection>
      )}

      {activeTab === "company" && (
      <SettingsSection
        title="Company Profile"
        description="Reusable business details for emails and customer-facing documents."
      >
        <SettingsField label="Company Name">
          <SettingsInput
            value={settings.companyName}
            onChange={(value) => update("companyName", value)}
          />
        </SettingsField>
        <SettingsField label="Company Address" span="sm:col-span-2">
          <SettingsInput
            value={settings.companyAddress || ""}
            onChange={(value) => update("companyAddress", value)}
            multiline
          />
        </SettingsField>
        <SettingsField label="Reply-To Email">
          <SettingsInput
            value={settings.replyToEmail}
            onChange={(value) => update("replyToEmail", value)}
          />
        </SettingsField>
        <SettingsField label="Phone">
          <SettingsInput
            value={settings.phone}
            onChange={(value) => update("phone", value)}
          />
        </SettingsField>
        <SettingsField label="Service Territory">
          <SettingsInput
            value={settings.serviceArea}
            onChange={(value) => update("serviceArea", value)}
          />
        </SettingsField>
        <SettingsField label="Default Email Signature" span="sm:col-span-2">
          <SettingsInput
            value={settings.emailSignature}
            onChange={(value) => update("emailSignature", value)}
            multiline
          />
        </SettingsField>
      </SettingsSection>
      )}

      {activeTab === "documents" && (
      <SettingsSection
        title="Document Defaults"
        description="Set the text used when estimates and invoices are prepared."
      >
        <SettingsField label="Estimate Expiration">
          <SettingsSelect
            value={settings.estimateExpiration}
            onChange={(value) => update("estimateExpiration", value)}
            options={["15 days", "30 days", "60 days"]}
          />
        </SettingsField>
        <SettingsField label="Invoice Terms">
          <SettingsSelect
            value={settings.invoiceTerms}
            onChange={(value) => update("invoiceTerms", value)}
            options={["Due on receipt", "Net 15", "Net 30"]}
          />
        </SettingsField>
        <SettingsField label="Estimate Terms" span="sm:col-span-2">
          <SettingsInput
            value={settings.estimateTerms}
            onChange={(value) => update("estimateTerms", value)}
            multiline
          />
        </SettingsField>
        <SettingsField label="Invoice Note" span="sm:col-span-2">
          <SettingsInput
            value={settings.invoiceNote}
            onChange={(value) => update("invoiceNote", value)}
            multiline
          />
        </SettingsField>
      </SettingsSection>
      )}

      {activeTab === "team" && userRole === "ADMIN" && (
        <SettingsSection
          title="User Access"
          description="Admin-only controls for assigning workspace roles."
        >
          <SettingsField label="Invite User" span="sm:col-span-2">
            <div className="grid gap-3 rounded-2xl border border-slate-200 bg-slate-50 p-4 lg:grid-cols-[1fr_220px_auto]">
              <SettingsInput
                value={inviteEmail}
                onChange={setInviteEmail}
                placeholder="name@example.com"
              />
              <SettingsSelect
                value={inviteRole}
                onChange={setInviteRole}
                options={assignableRoleOptions}
              />
              <Button
                type="button"
                variant="blue"
                onClick={createInvite}
                disabled={inviteBusy}
              >
                Invite
              </Button>
              {inviteError && (
                <div className="text-sm font-semibold text-red-600 lg:col-span-3">
                  {inviteError}
                </div>
              )}
              {inviteLink && (
                <div className="space-y-2 lg:col-span-3">
                  <div className="text-xs font-bold uppercase text-slate-500">
                    Invite Link
                  </div>
                  <div className="break-all rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700">
                    {inviteLink}
                  </div>
                </div>
              )}
            </div>
          </SettingsField>

          <SettingsField label="Team Members" span="sm:col-span-2">
            <div className="space-y-3">
              {users.map((item) => {
                const fullName =
                  [item.firstName, item.lastName].filter(Boolean).join(" ").trim() ||
                  item.email;
                const status = item.status || "ACTIVE";

                return (
                  <div
                    key={item.id}
                    className="grid gap-3 rounded-2xl border border-slate-200 bg-slate-50 p-4 lg:grid-cols-[1fr_1fr_1fr_260px_auto]"
                  >
                    <div className="min-w-0 lg:col-span-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <div className="truncate text-sm font-bold text-slate-950">
                          {fullName}
                          {item.id === currentUserId ? " (You)" : ""}
                        </div>
                        <Badge tone={userStatusTones[status] || "slate"}>
                          {userStatusLabels[status] || status}
                        </Badge>
                      </div>
                      <div className="truncate text-xs text-slate-500">
                        {item.email}
                      </div>
                    </div>
                    <div>
                      <div className="mb-1 text-xs font-bold uppercase text-slate-500">
                        First Name
                      </div>
                      <SettingsInput
                        value={item.firstName || ""}
                        onChange={(value) =>
                          onChangeUserDraft(item.id, { firstName: value })
                        }
                        onBlur={() => onUpdateUser(item)}
                      />
                    </div>
                    <div>
                      <div className="mb-1 text-xs font-bold uppercase text-slate-500">
                        Last Name
                      </div>
                      <SettingsInput
                        value={item.lastName || ""}
                        onChange={(value) =>
                          onChangeUserDraft(item.id, { lastName: value })
                        }
                        onBlur={() => onUpdateUser(item)}
                      />
                    </div>
                    <div>
                      <div className="mb-1 text-xs font-bold uppercase text-slate-500">
                        Email
                      </div>
                      <SettingsInput
                        value={item.email || ""}
                        onChange={(value) =>
                          onChangeUserDraft(item.id, { email: value })
                        }
                        onBlur={() => onUpdateUser(item)}
                      />
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <div className="min-w-52 flex-1">
                        <div className="mb-1 text-xs font-bold uppercase text-slate-500">
                          Role
                        </div>
                        <SettingsSelect
                          value={item.role || "TECHNICIAN"}
                          onChange={(value) => onChangeUserRole(item.id, value)}
                          options={assignableRoleOptions}
                        />
                      </div>
                      <Button
                        type="button"
                        variant={status === "PENDING" ? "blue" : "secondary"}
                        className="self-end"
                        onClick={() => onChangeUserStatus(item.id, "ACTIVE")}
                        disabled={status === "ACTIVE"}
                      >
                        Approve
                      </Button>
                      <Button
                        type="button"
                        variant="secondary"
                        className="self-end"
                        onClick={() => onChangeUserStatus(item.id, "SUSPENDED")}
                        disabled={item.id === currentUserId || status === "SUSPENDED"}
                      >
                        Suspend
                      </Button>
                      <Button
                        type="button"
                        variant="secondary"
                        className="self-end"
                        onClick={() => onDeleteUser(item)}
                        disabled={item.id === currentUserId}
                      >
                        Delete
                      </Button>
                    </div>
                  </div>
                );
              })}
              {!users.length && (
                <div className="rounded-xl border border-slate-100 bg-slate-50/60 px-4 py-5 text-sm text-slate-500">
                  No users yet.
                </div>
              )}
            </div>
          </SettingsField>
        </SettingsSection>
      )}

      {activeTab === "integrations" && userRole === "ADMIN" && (
        <SettingsSection
          title="Premium Add-ons"
          description="Company-level feature access for paid modules."
        >
          <SettingsField label="Billing" span="sm:col-span-2">
            <div
              className={classNames(
                "grid gap-4 rounded-2xl border p-4 transition lg:grid-cols-[minmax(0,1fr)_auto] lg:items-center",
                shouldHighlightUpgrade
                  ? "border-blue-200 bg-blue-50/60 shadow-lg shadow-blue-200/40 ring-1 ring-blue-100"
                  : "border-slate-200 bg-slate-50",
              )}
            >
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <div className="text-sm font-bold text-slate-950">Pro Plan</div>
                  <Badge tone={billingStatusTone}>{billingStatusLabel}</Badge>
                  {shouldHighlightUpgrade && <Badge tone="blue">Recommended</Badge>}
                </div>
                <p className="mt-2 text-sm text-slate-500">
                  Pro unlocks every premium module for this company once Stripe confirms an active subscription.
                </p>
                <div className="mt-3 grid gap-2 text-xs font-semibold uppercase text-slate-400 sm:grid-cols-3">
                  <div>Status: {billingStatus?.stripeSubscriptionStatus || "none"}</div>
                  <div>Renews: {compactDate(billingStatus?.stripeCurrentPeriodEnd)}</div>
                  <div>Features: {(billingStatus?.pro?.featureKeys || []).length}</div>
                </div>
                {!billingConfigured && (
                  <div className="mt-3 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-sm font-semibold text-amber-700">
                    Stripe billing is not fully configured on the backend.
                  </div>
                )}
              </div>

              <div className="flex flex-wrap gap-2 lg:justify-end">
                <Button
                  type="button"
                  variant={proActive ? "secondary" : "blue"}
                  onClick={onStartProCheckout}
                  disabled={!billingConfigured || proActive || isStartingCheckout}
                >
                  {isStartingCheckout ? "Opening" : proActive ? "Subscribed" : "Upgrade to Pro"}
                </Button>
                <Button
                  type="button"
                  variant="secondary"
                  onClick={onOpenBillingPortal}
                  disabled={!billingStatus?.stripeCustomerId || isOpeningBillingPortal}
                >
                  {isOpeningBillingPortal ? "Opening" : "Manage Billing"}
                </Button>
                <Button
                  type="button"
                  variant="secondary"
                  onClick={onRefreshBillingStatus}
                >
                  Refresh
                </Button>
              </div>
            </div>
          </SettingsField>

          <SettingsField label="Feature Entitlements" span="sm:col-span-2">
            <div className="overflow-hidden rounded-2xl border border-slate-200 bg-slate-50">
              {(features?.items || []).map((feature) => {
                const entitlement = feature.entitlement || {};
                const status = entitlement.status || "PAUSED";
                const enabled = Boolean(feature.enabled);
                const managedByBilling = Boolean(feature.premium);
                const isQuickBooks = feature.key === "quickbooks";
                const quickBooksConnectionText = quickBooksStatus.connected
                  ? `Connected${quickBooksStatus.realmId ? ` to ${quickBooksStatus.realmId}` : ""}`
                  : quickBooksStatus.configured
                    ? "Ready to connect"
                    : "Credentials needed";
                const latestWebhook = quickBooksDiagnostics?.webhooks?.recent?.[0];
                const webhookCounts = quickBooksDiagnostics?.webhooks?.counts || {};
                const failedWebhookCount = webhookCounts.FAILED || 0;

                return (
                  <div
                    key={feature.key}
                    className="grid min-w-0 gap-4 border-b border-slate-200 p-4 last:border-b-0 xl:grid-cols-[minmax(0,480px)_minmax(0,auto)_minmax(0,360px)] xl:items-center"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <div className="text-sm font-bold text-slate-950">
                          {feature.name}
                        </div>
                        <Badge tone={enabled ? "green" : "slate"}>
                          {enabled ? "Enabled" : "Disabled"}
                        </Badge>
                        {feature.premium && <Badge tone="purple">Premium</Badge>}
                        {managedByBilling && <Badge tone="blue">Billing managed</Badge>}
                      </div>
                      <p className="mt-2 text-sm text-slate-500">
                        {feature.description}
                      </p>
                      <div className="mt-2 text-xs font-semibold uppercase text-slate-400">
                        {feature.category} • Source: {entitlement.source || "none"}
                      </div>
                    </div>

                    <div className="grid min-w-0 grid-cols-1 gap-2 sm:flex sm:flex-wrap sm:items-center xl:justify-end">
                      {!managedByBilling && (
                        <div className="min-w-0 sm:w-[150px]">
                          <SettingsSelect
                            value={status}
                            onChange={(value) =>
                              onChangeFeatureEntitlement(feature.key, {
                                status: value,
                                source: "manual",
                              })
                            }
                            className="h-11 rounded-xl px-3 py-2 pr-9 text-sm"
                            options={[
                              { value: "ACTIVE", label: "Active" },
                              { value: "PAUSED", label: "Paused" },
                              { value: "CANCELED", label: "Canceled" },
                            ]}
                          />
                        </div>
                      )}
                      {isQuickBooks && enabled && (
                        <Button
                          type="button"
                          variant="secondary"
                          onClick={onRefreshQuickBooksStatus}
                        >
                          Refresh
                        </Button>
                      )}
                      {isQuickBooks && enabled && userRole === "ADMIN" && (
                        <Button
                          type="button"
                          variant="secondary"
                          onClick={() => {
                            const nextOpen = !quickBooksDiagnosticsOpen;
                            setQuickBooksDiagnosticsOpen(nextOpen);
                            if (nextOpen) onLoadQuickBooksDiagnostics?.();
                          }}
                        >
                          Diagnostics
                        </Button>
                      )}
                      {!managedByBilling && (
                        <Button
                          type="button"
                          variant={enabled ? "secondary" : "blue"}
                          onClick={() =>
                            onChangeFeatureEntitlement(feature.key, {
                              status: enabled ? "PAUSED" : "ACTIVE",
                              source: "manual",
                            })
                          }
                        >
                          {enabled ? "Disable" : "Enable"}
                        </Button>
                      )}
                      {isQuickBooks && enabled && quickBooksStatus.connected && (
                        <Button
                          type="button"
                          variant="secondary"
                          onClick={onDisconnectQuickBooks}
                        >
                        Disconnect
                      </Button>
                    )}
                    </div>

                    {isQuickBooks && enabled ? (
                      <div className="grid min-w-0 gap-3 rounded-xl border border-slate-200 bg-white px-3 py-2 sm:flex sm:items-center sm:justify-between">
                        <div className="min-w-0">
                          <div className="text-xs font-bold uppercase text-slate-500">
                            Connection
                          </div>
                          <div className="truncate text-sm font-semibold text-slate-700">
                            {quickBooksConnectionText}
                          </div>
                          <div className="text-xs font-semibold uppercase text-slate-400">
                            {quickBooksStatus.environment || "sandbox"}
                          </div>
                        </div>
                        <Button
                          type="button"
                          variant="blue"
                          onClick={onConnectQuickBooks}
                          disabled={!quickBooksStatus.configured}
                          className="w-full sm:w-auto"
                        >
                          {quickBooksStatus.connected ? "Reconnect" : "Connect"}
                        </Button>
                      </div>
                    ) : (
                      <div className="hidden xl:block" />
                    )}
                    {quickBooksStatus.lastError && isQuickBooks && enabled && (
                      <div className="text-sm font-semibold text-red-600 xl:col-span-4">
                        {quickBooksStatus.lastError}
                      </div>
                    )}
                    {isQuickBooks && enabled && userRole === "ADMIN" && quickBooksDiagnosticsOpen && (
                      <div className="rounded-xl border border-slate-200 bg-white/80 p-3 xl:col-span-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div>
                            <div className="text-xs font-bold uppercase text-slate-500">
                              QuickBooks diagnostics
                            </div>
                            <div className="text-xs text-slate-400">
                              Admin-only status details. No credentials are shown.
                            </div>
                          </div>
                          <Button
                            type="button"
                            variant="secondary"
                            onClick={onLoadQuickBooksDiagnostics}
                            disabled={isLoadingQuickBooksDiagnostics}
                          >
                            {isLoadingQuickBooksDiagnostics ? "Loading" : "Reload"}
                          </Button>
                        </div>

                        <div className="mt-3 grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
                          <DiagnosticStat
                            label="Connection"
                            value={quickBooksStatus.connected ? "Connected" : "Not connected"}
                          />
                          <DiagnosticStat
                            label="Realm"
                            value={maskRealmId(quickBooksStatus.realmId)}
                          />
                          <DiagnosticStat
                            label="Token refresh"
                            value={compactDateTime(quickBooksStatus.lastRefreshedAt)}
                          />
                          <DiagnosticStat
                            label="Token expires"
                            value={compactDateTime(quickBooksStatus.accessTokenExpiresAt)}
                          />
                          <DiagnosticStat
                            label="Synced invoices"
                            value={String(quickBooksDiagnostics?.invoices?.syncedCount ?? 0)}
                          />
                          <DiagnosticStat
                            label="Invoice errors"
                            value={String(quickBooksDiagnostics?.invoices?.errorCount ?? 0)}
                          />
                          <DiagnosticStat
                            label="Webhook latest"
                            value={latestWebhook?.status || "None received"}
                          />
                          <DiagnosticStat
                            label="Webhook failures"
                            value={String(failedWebhookCount)}
                          />
                          <DiagnosticStat
                            label="Last sync"
                            value={compactDateTime(
                              quickBooksDiagnostics?.invoices?.latestSynced?.quickBooksLastSyncedAt,
                            )}
                          />
                          <DiagnosticStat
                            label="Payment links"
                            value={`${quickBooksDiagnostics?.paymentLinks?.activeCount ?? 0} active`}
                          />
                          <DiagnosticStat
                            label="Last webhook"
                            value={compactDateTime(latestWebhook?.receivedAt)}
                          />
                          <DiagnosticStat
                            label="Last payment link"
                            value={compactDateTime(quickBooksDiagnostics?.paymentLinks?.latest?.updatedAt)}
                          />
                        </div>

                        <div className="mt-3 rounded-xl border border-slate-200 bg-slate-50 p-3">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div>
                              <div className="text-xs font-bold uppercase text-slate-500">
                                Webhook events
                              </div>
                              <div className="text-xs text-slate-400">
                                Recent QuickBooks notifications for this connected realm.
                              </div>
                            </div>
                            <div className="flex flex-wrap gap-2 text-xs font-semibold text-slate-500">
                              <span>{webhookCounts.PROCESSED || 0} processed</span>
                              <span>{webhookCounts.PENDING || 0} pending</span>
                              <span>{webhookCounts.FAILED || 0} failed</span>
                            </div>
                          </div>

                          <div className="mt-3 space-y-2">
                            {(quickBooksDiagnostics?.webhooks?.recent || []).map((event) => (
                              <QuickBooksWebhookEventRow
                                key={event.id}
                                event={event}
                                isReplaying={replayingQuickBooksWebhookEventId === event.id}
                                onReplay={onReplayQuickBooksWebhookEvent}
                              />
                            ))}
                            {!quickBooksDiagnostics?.webhooks?.recent?.length && (
                              <div className="rounded-xl border border-slate-100 bg-white/70 p-3 text-sm text-slate-500">
                                No webhook events yet.
                              </div>
                            )}
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
              {!features?.items?.length && (
                <div className="px-4 py-5 text-sm text-slate-500">
                  No premium features yet.
                </div>
              )}
            </div>
          </SettingsField>
        </SettingsSection>
      )}

      {activeTab === "documents" && (
      <SettingsSection
        title="Invoice Customization"
        description="Branding and default language for generated invoice documents."
      >
        <SettingsField label="Template" span="sm:col-span-2">
          <div className="flex flex-wrap items-center gap-3">
            <SettingsSelect
              value={settings.invoiceTemplate || "classic"}
              onChange={(value) => update("invoiceTemplate", value)}
              options={[
                { value: "classic", label: "Classic" },
                { value: "modern", label: "Modern" },
                { value: "service", label: "Service" },
              ]}
            />
            <Button
              type="button"
              variant="secondary"
              onClick={onPreviewInvoicePdf}
              disabled={isPreviewingInvoicePdf}
            >
              <Icon name="file" size={16} className="mr-2" />
              {isPreviewingInvoicePdf ? "Opening Preview..." : "Preview PDF"}
            </Button>
          </div>
        </SettingsField>
        <SettingsField label="Invoice Logo" span="sm:col-span-2">
          <div className="flex flex-wrap items-center gap-4 rounded-2xl border border-slate-200 bg-slate-50 p-4">
            <div className="grid h-16 w-24 place-items-center overflow-hidden rounded-xl border border-slate-200 bg-white">
              {settings.invoiceLogoDataUrl ? (
                <img
                  src={settings.invoiceLogoDataUrl}
                  alt="Invoice logo preview"
                  className="max-h-full max-w-full object-contain"
                />
              ) : (
                <Icon name="file" size={22} className="text-slate-400" />
              )}
            </div>
            <div className="min-w-0 flex-1">
              <input
                type="file"
                accept="image/png,image/jpeg"
                onChange={handleInvoiceLogoUpload}
                className="w-full text-sm text-slate-600 file:mr-4 file:rounded-xl file:border-0 file:bg-blue-600 file:px-4 file:py-2 file:text-sm file:font-semibold file:text-white hover:file:bg-blue-500"
              />
              <div className="mt-2 truncate text-xs text-slate-500">
                {settings.invoiceLogoName || "No logo uploaded"}
              </div>
            </div>
            {settings.invoiceLogoDataUrl && (
              <Button
                type="button"
                variant="secondary"
                onClick={() =>
                  onSettingsChange((current) => ({
                    ...current,
                    invoiceLogoDataUrl: "",
                    invoiceLogoName: "",
                  }))
                }
              >
                Remove
              </Button>
            )}
          </div>
        </SettingsField>
        <SettingsField label="Invoice Heading">
          <SettingsInput
            value={settings.invoiceHeading}
            onChange={(value) => update("invoiceHeading", value)}
          />
        </SettingsField>
        <SettingsField label="Invoice Number Prefix">
          <SettingsInput
            value={settings.invoiceNumberPrefix}
            onChange={(value) => update("invoiceNumberPrefix", value)}
          />
        </SettingsField>
        <SettingsField label="Accent Color">
          <input
            type="color"
            value={settings.invoiceAccentColor}
            onChange={(event) => update("invoiceAccentColor", event.target.value)}
            className="h-12 w-full rounded-2xl border border-slate-200 bg-slate-50 p-2 outline-none focus:border-blue-400 focus:ring-4 focus:ring-blue-50"
          />
        </SettingsField>
        <SettingsField label="Payment Instructions" span="sm:col-span-2">
          <SettingsInput
            value={settings.invoicePaymentInstructions}
            onChange={(value) => update("invoicePaymentInstructions", value)}
            multiline
          />
        </SettingsField>
        <SettingsField label="Invoice Footer" span="sm:col-span-2">
          <SettingsInput
            value={settings.invoiceFooterText}
            onChange={(value) => update("invoiceFooterText", value)}
            multiline
          />
        </SettingsField>
      </SettingsSection>
      )}

      {activeTab === "email" && (
      <SettingsSection
        title="Email Delivery"
        description="SMTP settings are stored encrypted on the server and used to send invoice PDFs."
      >
        <SettingsField label="SMTP Server">
          <SettingsInput
            value={emailSettings.smtpHost}
            onChange={(value) => onEmailSettingsChange("smtpHost", value)}
          />
        </SettingsField>
        <SettingsField label="SMTP Port">
          <SettingsInput
            value={String(emailSettings.smtpPort)}
            onChange={(value) => onEmailSettingsChange("smtpPort", value)}
          />
        </SettingsField>
        <SettingsField label="Security">
          <SettingsCheckbox
            checked={emailSettings.smtpSecure}
            onChange={(value) => onEmailSettingsChange("smtpSecure", value)}
          />
        </SettingsField>
        <SettingsField label="Username">
          <SettingsInput
            value={emailSettings.smtpUsername}
            onChange={(value) => onEmailSettingsChange("smtpUsername", value)}
          />
        </SettingsField>
        <SettingsField label="Password">
          <SettingsInput
            type="password"
            value={emailSettings.smtpPassword}
            onChange={(value) => onEmailSettingsChange("smtpPassword", value)}
          />
          {emailSettings.hasPassword && !emailSettings.smtpPassword && (
            <div className="mt-2 text-xs text-slate-500">
              Password saved. Leave blank to keep the current password.
            </div>
          )}
        </SettingsField>
        <SettingsField label="From Email">
          <SettingsInput
            value={emailSettings.smtpFrom}
            onChange={(value) => onEmailSettingsChange("smtpFrom", value)}
          />
        </SettingsField>
        <SettingsField label="Actions" span="sm:col-span-2">
          <div className="flex flex-wrap gap-3">
            <Button type="button" variant="blue" onClick={onSaveEmailSettings}>
              <Icon name="check" size={16} className="mr-2" />
              Save Email Settings
            </Button>
            <Button
              type="button"
              variant="secondary"
              onClick={onTestEmailSettings}
              disabled={isTestingEmailSettings}
            >
              <Icon name="send" size={16} className="mr-2" />
              {isTestingEmailSettings ? "Testing..." : "Test Email Settings"}
            </Button>
          </div>
        </SettingsField>
      </SettingsSection>
      )}

      {activeTab === "company" && (
      <SettingsSection
        title="Dispatch Defaults"
        description={`Defaults for quick ${industryConfig.jobLabel.toLowerCase()} creation and route planning.`}
      >
        <SettingsField label={`Default ${industryConfig.technicianLabel}`}>
          <SettingsSelect
            value={settings.defaultTechnician}
            onChange={selectDefaultTechnician}
            options={[
              settings.defaultTechnician &&
              !technicians.some((technician) => technician.name === settings.defaultTechnician)
                ? settings.defaultTechnician
                : null,
              ...technicians.map((technician) => technician.name),
            ].filter(Boolean)}
          />
        </SettingsField>
        <SettingsField label="Default Window">
          <SettingsInput
            value={settings.defaultWindow}
            onChange={(value) => update("defaultWindow", value)}
          />
        </SettingsField>
        <SettingsField label="Company Route Start Address" span="sm:col-span-2">
          <SettingsInput
            value={settings.routeStartAddress}
            onChange={(value) => update("routeStartAddress", value)}
            placeholder={settings.companyAddress ? `Uses company address: ${settings.companyAddress}` : ""}
          />
        </SettingsField>
      </SettingsSection>
      )}
    </div>
  );
}


export default SettingsView;
