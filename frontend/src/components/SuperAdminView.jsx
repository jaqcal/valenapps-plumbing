import { useState } from "react";
import Button from "./ui/Button";
import Icon from "./ui/Icon";
import Badge from "./ui/Badge";
import { classNames } from "./ui/classNames";
import ShellCard from "./ui/ShellCard";
import { SettingsInput } from "./ui/SettingsFields";
import { industryConfig } from "../config/industry";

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

function billingBadge(company) {
  const billing = company.billing || {};
  if (billing.status === "comped") {
    return {
      tone: "green",
      label: "Comped",
    };
  }

  if (billing.approvalReady) {
    return {
      tone: billing.plan === "pro" ? "green" : "blue",
      label: `${String(billing.plan || "basic").toUpperCase()} paid`,
    };
  }

  if (billing.status) {
    return {
      tone: "amber",
      label: `${billing.plan || "plan"} ${billing.status}`,
    };
  }

  if (billing.plan) {
    return {
      tone: "amber",
      label: `${billing.plan} payment needed`,
    };
  }

  return {
    tone: "amber",
    label: "Payment needed",
  };
}

function SuperAdminView({
  stats,
  loading,
  onRefresh,
  notificationConfig,
  onSendNotificationTest,
  twoFactorStatus,
  twoFactorSetup,
  onStartTwoFactorSetup,
  onEnableTwoFactor,
  onDisableTwoFactor,
  onApproveCompany,
  onDenyCompany,
  onDenyCompanyUser,
  onDeleteCompany,
}) {
  const [twoFactorCode, setTwoFactorCode] = useState("");
  const [disablePassword, setDisablePassword] = useState("");
  const [disableCode, setDisableCode] = useState("");
  const totals = stats?.totals || {};
  const companies = stats?.companies || [];
  const pendingCompanyCount = companies.filter((company) => company.pendingAdmins?.length).length;
  const number = (value) => Number(value || 0).toLocaleString();

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-slate-950">Platform</h2>
          <p className="text-sm text-slate-500">
            Company adoption, data volume, feature usage, and API activity.
          </p>
        </div>
        <Button variant="secondary" onClick={onRefresh} disabled={loading}>
          <Icon name="gauge" size={16} className="mr-2" />
          {loading ? "Refreshing" : "Refresh"}
        </Button>
      </div>

      <ShellCard>
        <div className="flex flex-wrap items-center justify-between gap-3 p-5">
          <div>
            <h3 className="text-base font-bold text-slate-950">
              Approval Notifications
            </h3>
            <div className="mt-2 flex flex-wrap gap-2">
              <Badge tone={notificationConfig?.emailProvider === "none" ? "red" : "green"}>
                Email {notificationConfig?.emailProvider || "unknown"}
              </Badge>
              <Badge tone={notificationConfig?.emailRecipientCount ? "green" : "red"}>
                {number(notificationConfig?.emailRecipientCount)} email recipients
              </Badge>
              <Badge tone={notificationConfig?.textRecipientCount ? "green" : "amber"}>
                {number(notificationConfig?.textRecipientCount)} text recipients
              </Badge>
              <Badge tone={notificationConfig?.twilioConfigured ? "green" : "amber"}>
                SMS {notificationConfig?.twilioConfigured ? "configured" : "not configured"}
              </Badge>
            </div>
          </div>
          <Button variant="secondary" onClick={onSendNotificationTest} disabled={loading}>
            Send Test
          </Button>
        </div>
      </ShellCard>

      <ShellCard>
        <div className="grid gap-4 p-5 lg:grid-cols-[minmax(0,1fr)_minmax(280px,380px)] lg:items-start">
          <div>
            <h3 className="text-base font-bold text-slate-950">
              Super Admin 2FA
            </h3>
            <div className="mt-2 flex flex-wrap gap-2">
              <Badge tone={twoFactorStatus?.enabled ? "green" : "amber"}>
                {twoFactorStatus?.enabled ? "Enabled" : "Not enabled"}
              </Badge>
              {twoFactorStatus?.pendingSetup ? (
                <Badge tone="amber">Setup pending</Badge>
              ) : null}
            </div>
            {twoFactorSetup ? (
              <div className="mt-4 space-y-3">
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                  <div className="text-xs font-bold uppercase tracking-wide text-slate-500">
                    Manual setup key
                  </div>
                  <div className="mt-2 break-all font-mono text-sm font-bold text-slate-950">
                    {twoFactorSetup.secret}
                  </div>
                </div>
                <div className="rounded-xl border border-slate-200 bg-white p-3">
                  <div className="text-xs font-bold uppercase tracking-wide text-slate-500">
                    Authenticator URI
                  </div>
                  <div className="mt-2 break-all font-mono text-xs text-slate-600">
                    {twoFactorSetup.otpauthUrl}
                  </div>
                </div>
              </div>
            ) : null}
          </div>

          <div className="space-y-3">
            {!twoFactorStatus?.enabled ? (
              <>
                <Button
                  type="button"
                  variant="secondary"
                  className="w-full"
                  onClick={onStartTwoFactorSetup}
                  disabled={loading}
                >
                  Start Setup
                </Button>
                {twoFactorSetup ? (
                  <>
                    <SettingsInput
                      value={twoFactorCode}
                      onChange={(value) => setTwoFactorCode(value.replace(/\D/g, "").slice(0, 6))}
                      placeholder="6-digit code"
                    />
                    <Button
                      type="button"
                      className="w-full"
                      onClick={() => onEnableTwoFactor?.(twoFactorCode)}
                      disabled={loading || twoFactorCode.length !== 6}
                    >
                      Enable 2FA
                    </Button>
                  </>
                ) : null}
              </>
            ) : (
              <>
                <SettingsInput
                  type="password"
                  value={disablePassword}
                  onChange={setDisablePassword}
                  placeholder="Password"
                />
                <SettingsInput
                  value={disableCode}
                  onChange={(value) => setDisableCode(value.replace(/\D/g, "").slice(0, 6))}
                  placeholder="6-digit code"
                />
                <Button
                  type="button"
                  variant="secondary"
                  className="w-full text-red-700 ring-red-200 hover:bg-red-50"
                  onClick={() => onDisableTwoFactor?.(disablePassword, disableCode)}
                  disabled={loading || !disablePassword || disableCode.length !== 6}
                >
                  Disable 2FA
                </Button>
              </>
            )}
          </div>
        </div>
      </ShellCard>

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        <StatCard
          iconName="users"
          label="Companies"
          value={number(totals.companies)}
          helper={`${number(totals.signedInCompanies)} signed in`}
          tone="slate"
        />
        <StatCard
          iconName="clock"
          label="Pending Review"
          value={number(pendingCompanyCount)}
          helper={`${number(totals.activeSessions)} active sessions`}
          tone="amber"
        />
        <StatCard
          iconName="clipboard"
          label={`${industryConfig.jobLabelPlural} Entered`}
          value={number(totals.jobs)}
          helper={`${number(totals.customers)} ${industryConfig.customerLabelPlural.toLowerCase()} tracked`}
          tone="amber"
        />
        <StatCard
          iconName="bars"
          label="API Calls"
          value={number(totals.apiCalls30d)}
          helper={`Last ${stats?.windowDays || 30} days`}
          tone="slate"
        />
      </div>

      <ShellCard className="overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 p-5">
          <div>
            <h3 className="text-base font-bold text-slate-950">
              Company Usage
            </h3>
            <p className="text-sm text-slate-500">
              Last updated {compactDateTime(stats?.generatedAt)}.
            </p>
          </div>
          <Badge tone="slate">{number(companies.length)} accounts</Badge>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[980px] text-left text-sm">
            <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
              <tr>
                <th className="px-4 py-3 font-bold">Company</th>
                <th className="px-4 py-3 font-bold">Billing</th>
                <th className="px-4 py-3 font-bold">Sign-ins</th>
                <th className="px-4 py-3 font-bold">Records</th>
                <th className="px-4 py-3 font-bold">Features</th>
                <th className="px-4 py-3 font-bold">API Calls</th>
                <th className="px-4 py-3 font-bold">Top Routes</th>
              </tr>
            </thead>
            <tbody>
              {companies.map((company) => (
                <tr key={company.id} className="border-t border-slate-100 align-top">
                  <td className="px-4 py-3">
                    <div className="font-bold text-slate-950">{company.name}</div>
                    <div className="mt-1 text-xs text-slate-400">
                      Signed up {compactDateTime(company.createdAt)}
                    </div>
                    {company.pendingAdmins?.length ? (
                      <div className="mt-3 space-y-2">
                        {company.pendingAdmins.map((admin) => (
                          <div key={admin.id} className="rounded-md border border-amber-200 bg-amber-50 p-2">
                            <div className="text-xs font-bold text-amber-900">
                              Pending admin
                            </div>
                            <div className="mt-0.5 text-xs text-amber-800">
                              {[admin.firstName, admin.lastName].filter(Boolean).join(" ") || admin.email}
                            </div>
                            <div className="text-xs text-amber-700">{admin.email}</div>
                            <Button
                              variant="secondary"
                              className="mt-2 px-3 py-1.5 text-xs text-red-700 ring-red-200 hover:bg-red-50"
                              onClick={() => onDenyCompanyUser?.(company, admin)}
                              disabled={loading}
                            >
                              Deny User
                            </Button>
                          </div>
                        ))}
                        <div className="flex flex-wrap gap-2">
                          <Button
                            variant="secondary"
                            onClick={() => onApproveCompany?.(company.id)}
                            disabled={loading || !company.billing?.approvalReady}
                          >
                            Approve Company
                          </Button>
                          {!company.billing?.approvalReady ? (
                            <Button
                              variant="secondary"
                              className="text-blue-700 ring-blue-200 hover:bg-blue-50"
                              onClick={() => onApproveCompany?.(company.id, { billingOverride: true })}
                              disabled={loading}
                            >
                              Approve Without Payment
                            </Button>
                          ) : null}
                          <Button
                            variant="secondary"
                            className="text-red-700 ring-red-200 hover:bg-red-50"
                            onClick={() => onDenyCompany?.(company)}
                            disabled={loading}
                          >
                            Deny Company
                          </Button>
                        </div>
                      </div>
                    ) : null}
                    <Button
                      variant="secondary"
                      className="mt-3 px-3 py-1.5 text-xs text-red-700 ring-red-200 hover:bg-red-50"
                      onClick={() => onDeleteCompany?.(company)}
                      disabled={loading}
                    >
                      Delete Company
                    </Button>
                  </td>
                  <td className="px-4 py-3">
                    {(() => {
                      const badge = billingBadge(company);
                      return <Badge tone={badge.tone}>{badge.label}</Badge>;
                    })()}
                    <div className="mt-2 space-y-1 text-xs font-semibold text-slate-500">
                      <div>Status: {company.billing?.status || "none"}</div>
                      <div>Renews: {compactDateTime(company.billing?.currentPeriodEnd)}</div>
                    </div>
                    {company.pendingAdmins?.length && !company.billing?.approvalReady && (
                      <div className="mt-2 max-w-[12rem] text-xs font-semibold text-amber-700">
                        Plan payment is required before approval.
                      </div>
                    )}
                  </td>
                  <td className="px-4 py-3">
                    <div className="font-semibold text-slate-700">
                      {company.activeSessionCount} active sessions
                    </div>
                    <div className="mt-1 text-xs text-slate-400">
                      Last sign-in {compactDateTime(company.lastSignedInAt)}
                    </div>
                  </td>
                  <td className="px-4 py-3 text-xs font-semibold text-slate-600">
                    <div>{number(company.counts.customers)} {industryConfig.customerLabelPlural.toLowerCase()}</div>
                    <div>{number(company.counts.technicians)} {industryConfig.technicianLabelPlural.toLowerCase()}</div>
                    <div>{number(company.counts.jobs)} {industryConfig.jobLabelPlural.toLowerCase()}</div>
                    <div>{number(company.counts.estimates)} estimates</div>
                    <div>{number(company.counts.invoices)} invoices</div>
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex max-w-xs flex-wrap gap-2">
                      {industryConfig.showQuickBooksModule && (
                        company.integrations?.quickbooks ? (
                          <Badge tone="green">QuickBooks {company.integrations.quickbooks.status}</Badge>
                        ) : (
                          <Badge tone="amber">No QuickBooks</Badge>
                        )
                      )}
                      {company.features.length ? (
                        company.features.map((feature) => (
                          <Badge
                            key={feature.key}
                            tone={feature.status === "ACTIVE" ? "green" : "amber"}
                          >
                            {feature.key}: {feature.status}
                          </Badge>
                        ))
                      ) : (
                        <Badge tone="amber">No entitlements</Badge>
                      )}
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    <div className="text-lg font-bold text-slate-950">
                      {number(company.usage.apiCalls30d)}
                    </div>
                    <div className="mt-1 text-xs text-slate-400">last 30 days</div>
                    <div className="mt-2 flex max-w-xs flex-wrap gap-1.5">
                      {Object.entries(company.usage.byFeature30d || {}).map(([key, count]) => (
                        <span
                          key={key}
                          className="rounded-full bg-slate-100 px-2 py-1 text-[0.7rem] font-bold text-slate-600"
                        >
                          {key} {number(count)}
                        </span>
                      ))}
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    <div className="space-y-1.5">
                      {(company.usage.topRoutes30d || []).map((route) => (
                        <div
                          key={route.route}
                          className="flex items-center justify-between gap-3 rounded-xl bg-slate-50 px-3 py-2 text-xs"
                        >
                          <span className="truncate font-semibold text-slate-600">
                            {route.route}
                          </span>
                          <span className="font-bold text-slate-950">
                            {number(route.count)}
                          </span>
                        </div>
                      ))}
                      {!company.usage.topRoutes30d?.length && (
                        <span className="text-xs font-semibold text-slate-400">
                          No API usage
                        </span>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
              {!companies.length && (
                <tr>
                  <td colSpan="7" className="px-4 py-8 text-center text-sm text-slate-500">
                    {loading ? "Loading platform stats..." : "No companies yet."}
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


export default SuperAdminView;
