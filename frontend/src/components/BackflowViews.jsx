import { useCallback, useEffect, useState } from "react";
import Button from "./ui/Button";
import Icon from "./ui/Icon";
import Badge from "./ui/Badge";
import { classNames } from "./ui/classNames";
import ShellCard from "./ui/ShellCard";
import { SettingsField, SettingsInput, SettingsSelect } from "./ui/SettingsFields";
import ResizableSplit from "./ui/ResizableSplit";
import {
  calendarDateFromValue,
  calendarDateValue,
  calendarTimeValue,
  localDateValue,
  scheduledDateValue,
} from "../utils/dates";
import {
  refrigerantComplianceEventTypes,
  refrigerantCylinderStatusLabels,
  refrigerantEventTypeLabels,
  refrigerantLeakRateMethodLabels,
} from "../utils/refrigerant";

const addMonthsToDateValue = (value, months) => {
  const date = calendarDateFromValue(value) || new Date();
  if (Number.isNaN(date.getTime())) return localDateValue();
  date.setMonth(date.getMonth() + months);
  return localDateValue(date);
};
const daysUntilDateValue = (value) => {
  const today = calendarDateFromValue(localDateValue());
  const date = calendarDateFromValue(value);
  if (!today || !date) return 0;
  return Math.ceil((date - today) / 86400000);
};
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
function refrigerantTriggerRate(category) {
  if (category === "industrial_process") return 30;
  if (category === "commercial_refrigeration") return 20;
  return 10;
}
function refrigerantComplianceRule(asset) {
  const fullChargeLbs = Number(asset?.fullChargeLbs) || 0;
  const containsOds = Boolean(asset?.containsOds);
  const federalLeakRepairApplies = containsOds && fullChargeLbs >= 50;

  return {
    containsOds,
    fullChargeLbs,
    triggerRate: refrigerantTriggerRate(asset?.category),
    triggerRateApplies: federalLeakRepairApplies,
    federalLeakRepairApplies,
    ruleBasis: federalLeakRepairApplies
      ? "Backflow assembly annual test rule"
      : containsOds
        ? "Backflow assembly outside annual test threshold"
        : "Backflow assembly maintenance record",
  };
}
function calculateBackflowLeakRate(asset, events, method = "rolling_365") {
  const fullCharge = Number(asset?.fullChargeLbs) || 0;
  if (!fullCharge) return 0;

  const additions = events
    .filter((event) => Number(event.poundsAdded) > 0)
    .sort((a, b) => calendarTimeValue(a.eventDate) - calendarTimeValue(b.eventDate));

  if (!additions.length) return 0;

  if (method === "annualizing") {
    const current = additions[additions.length - 1];
    const previous = additions[additions.length - 2];
    const currentDate = calendarDateFromValue(current.eventDate);
    const previousDate = previous ? calendarDateFromValue(previous.eventDate) : null;
    const daysSincePrevious = previousDate
      ? Math.max(1, Math.min(365, Math.ceil((currentDate - previousDate) / 86400000)))
      : 365;

    return (Number(current.poundsAdded) / fullCharge) * (365 / daysSincePrevious) * 100;
  }

  const latestDate = calendarDateFromValue(additions[additions.length - 1].eventDate);
  const windowStart = new Date(latestDate);
  windowStart.setDate(windowStart.getDate() - 365);
  const rollingAdded = additions
    .filter((event) => {
      const eventDate = calendarDateFromValue(event.eventDate);
      return eventDate && eventDate >= windowStart && eventDate <= latestDate;
    })
    .reduce((sum, event) => sum + (Number(event.poundsAdded) || 0), 0);

  return (rollingAdded / fullCharge) * 100;
}

function refrigerantComplianceSnapshot(asset, events, method = "rolling_365") {
  const assetEvents = events
    .filter((event) => event.assetId === asset.id)
    .sort((a, b) => calendarTimeValue(b.eventDate) - calendarTimeValue(a.eventDate));
  const lastComplianceEvent = assetEvents.find((event) =>
    refrigerantComplianceEventTypes.has(event.eventType),
  );
  const dueDate = addMonthsToDateValue(lastComplianceEvent?.eventDate || asset.createdAt || asset.updatedAt, 12);
  const daysUntil = daysUntilDateValue(dueDate);
  const leakRate = calculateBackflowLeakRate(asset, assetEvents, method);
  const rule = refrigerantComplianceRule(asset);

  return {
    asset,
    assetEvents,
    lastComplianceEvent,
    dueDate,
    daysUntil,
    leakRate,
    triggerRate: rule.triggerRate,
    triggerRateApplies: rule.triggerRateApplies,
    exceedsTriggerRate: rule.triggerRateApplies && leakRate >= rule.triggerRate,
    federalLeakRepairApplies: rule.federalLeakRepairApplies,
    ruleBasis: rule.ruleBasis,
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

function refrigerantAuditActorName(user) {
  return (
    [user?.firstName, user?.lastName].filter(Boolean).join(" ") ||
    user?.email ||
    "System"
  );
}

function refrigerantAuditActionLabel(action) {
  return {
    create: "Created",
    update: "Updated",
    delete: "Deleted",
    export: "Exported",
    send: "Sent",
  }[action] || action || "Changed";
}

function refrigerantAuditResourceLabel(resourceType) {
  return {
    asset: "Asset",
    cylinder: "Cylinder",
    event: "Event",
    attachment: "Document",
    report: "Report",
  }[resourceType] || resourceType || "Record";
}

function refrigerantAuditChangedFields(item) {
  const fields = Array.isArray(item?.metadata?.changedFields) ? item.metadata.changedFields : [];
  return fields.length ? fields.join(", ") : "";
}

function refrigerantAuditMetadataSummary(item) {
  const metadata = item?.metadata || {};
  if (item?.action === "send" && metadata.recipient) {
    return `Sent to ${metadata.recipient}${metadata.fileName ? ` • ${metadata.fileName}` : ""}`;
  }
  if (item?.action === "export" && metadata.fileName) {
    return `Exported ${metadata.fileName}`;
  }
  if (metadata.eventCount !== undefined || metadata.documentCount !== undefined) {
    return [
      metadata.eventCount !== undefined ? `${metadata.eventCount} events` : "",
      metadata.documentCount !== undefined ? `${metadata.documentCount} documents` : "",
    ].filter(Boolean).join(" • ");
  }
  return "";
}

function refrigerantCylinderTechnicianName(cylinder) {
  if (cylinder?.assignedTechnicianUser) {
    return refrigerantTechnicianName(cylinder.assignedTechnicianUser);
  }
  return "Unassigned";
}

function buildBackflowAlerts({ assemblies, events, customers, leakRateMethod = "rolling_365", assetId = "", limit = 8 }) {
  const alerts = [];
  const activeAssemblies = assemblies.filter((asset) => asset.active !== false && (!assetId || asset.id === assetId));
  const activeAssetIds = new Set(activeAssemblies.map((asset) => asset.id));

  activeAssemblies.forEach((asset) => {
    const snapshot = refrigerantComplianceSnapshot(asset, events, leakRateMethod);
    const location = [refrigerantCustomerName(asset, customers), refrigerantSiteName(asset)]
      .filter(Boolean)
      .join(" • ");

    if (snapshot.exceedsTriggerRate) {
      alerts.push({
        id: `leak-${asset.id}`,
        title: `${asset.name} is above compliance threshold`,
        detail: `${snapshot.leakRate.toFixed(2)}% variance rate against ${snapshot.triggerRate}% trigger`,
        meta: location,
        ruleBasis: snapshot.ruleBasis,
        tone: "amber",
        status: "Open",
        resolutionStatus: "Resolved by Data",
        howToClear: "Record a annual test, repair, or verification event after the issue is reviewed.",
        priority: 1,
        asset,
        actionType: "record_event",
        eventType: "LEAK_INSPECTION",
        actionLabel: "Record Annual Test",
      });
    }

    if (snapshot.daysUntil < 0) {
      alerts.push({
        id: `overdue-${asset.id}`,
        title: `${asset.name} review is overdue`,
        detail: `${Math.abs(snapshot.daysUntil)} days overdue`,
        meta: location,
        tone: "amber",
        status: "Open",
        resolutionStatus: "Resolved by Data",
        howToClear: "Record a annual test or verification test to reset the next review date.",
        priority: 2,
        asset,
        actionType: "record_event",
        eventType: "LEAK_INSPECTION",
        actionLabel: "Record Review",
      });
    } else if (snapshot.daysUntil <= 30) {
      alerts.push({
        id: `due-${asset.id}`,
        title: `${asset.name} review is due soon`,
        detail: `Due ${displayDateValue(snapshot.dueDate)}`,
        meta: location,
        tone: "blue",
        status: "Open",
        resolutionStatus: "Resolved by Data",
        howToClear: "Record the scheduled review when it is completed.",
        priority: 4,
        asset,
        actionType: "record_event",
        eventType: "LEAK_INSPECTION",
        actionLabel: "Record Review",
      });
    }
  });

  const certificationAlerts = new Set();
  events
    .filter((event) => activeAssetIds.has(event.assetId) && (!assetId || event.assetId === assetId))
    .forEach((event) => {
      const eventRequiresCertification = Number(event.poundsAdded) > 0 ||
        Number(event.poundsRecovered) > 0 ||
        Number(event.poundsTransferred) > 0 ||
        ["ADDED", "RECOVERED", "TRANSFERRED", "DISPOSAL"].includes(event.eventType);
      const profile = event.technicianUser?.technicianProfile;
      const technicianKey = event.technicianUserId || event.technicianUser?.id;

      if (eventRequiresCertification && technicianKey && !certificationAlerts.has(technicianKey)) {
        certificationAlerts.add(technicianKey);
        const expiresAt = profile?.certificationExpiresAt ? scheduledDateValue(profile.certificationExpiresAt) : "";
        if (!profile?.certificationType || !profile?.certificationNumber) {
          alerts.push({
            id: `cert-missing-${technicianKey}`,
            title: `${refrigerantTechnicianName(event.technicianUser)} is missing certification details`,
            detail: "Add Section 608 type and certification number before compliance review",
            meta: event.asset?.name || "Backflow event",
            tone: "amber",
            status: "Open",
            resolutionStatus: "Resolved by Data",
            howToClear: "Complete the technician Section 608 certification type and number.",
            priority: 3,
            technicianUserId: technicianKey,
            actionType: "edit_technician",
            actionLabel: "Open Technician Profile",
          });
        } else if (expiresAt && daysUntilDateValue(expiresAt) < 0) {
          alerts.push({
            id: `cert-expired-${technicianKey}`,
            title: `${refrigerantTechnicianName(event.technicianUser)} certification is expired`,
            detail: `Expired ${displayDateValue(expiresAt)}`,
            meta: event.asset?.name || "Backflow event",
            tone: "amber",
            status: "Open",
            resolutionStatus: "Resolved by Data",
            howToClear: "Update the technician profile with a current Section 608 certification expiration date.",
            priority: 3,
            technicianUserId: technicianKey,
            actionType: "edit_technician",
            actionLabel: "Open Technician Profile",
          });
        }
      }

      if (Number(event.poundsRecovered) > 0 && !event.cylinderTag && !event.disposalLocation) {
        alerts.push({
          id: `recovery-${event.id}`,
          title: "Repair record is missing handling details",
          detail: `${Number(event.poundsRecovered).toFixed(3)} lb recovered on ${displayDateValue(event.eventDate)}`,
          meta: event.asset?.name || "Unknown asset",
          tone: "blue",
          status: "Open",
          resolutionStatus: "Resolved by Data",
          howToClear: "Add a test kit record or repair disposition to the event.",
          priority: 5,
          event,
          actionType: "edit_event",
          actionLabel: "View Event",
        });
      }

      if (event.eventType === "DISPOSAL" && !event.disposalLocation) {
        alerts.push({
          id: `disposal-${event.id}`,
          title: "Disposal event is missing disposal location",
          detail: displayDateValue(event.eventDate),
          meta: event.asset?.name || "Unknown asset",
          tone: "blue",
          status: "Open",
          resolutionStatus: "Resolved by Data",
          howToClear: "Add the disposal location to the event.",
          priority: 5,
          event,
          actionType: "edit_event",
          actionLabel: "View Event",
        });
      }
    });

  return alerts
    .sort((a, b) => a.priority - b.priority || a.title.localeCompare(b.title))
    .slice(0, limit);
}

function refrigerantCustomerName(asset, customers) {
  return (
    asset.customer?.name ||
    customers.find((customer) => customer.id === asset.customerId)?.name ||
    "Unassigned"
  );
}

function refrigerantSiteName(asset) {
  return asset.siteName || asset.location || "Unassigned Site";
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


function BackflowAlertsPanel({
  title = "Compliance Alerts",
  alerts,
  emptyText,
  compact = false,
  initialVisibleCount = 5,
  technicians = [],
  onEditAsset,
  onRecordEvent,
  onEditEvent,
  onViewEvent,
  onDownloadAuditPacket,
  onEditTechnician,
}) {
  const [showAll, setShowAll] = useState(false);
  const visibleAlerts = showAll || !compact ? alerts : alerts.slice(0, initialVisibleCount);
  const hiddenCount = Math.max(0, alerts.length - visibleAlerts.length);
  const runAlertAction = (alert) => {
    if (alert.actionType === "record_event" && alert.asset?.id) {
      onRecordEvent?.(alert.asset.id, alert.eventType);
      return;
    }

    if (alert.actionType === "edit_event" && alert.event) {
      if (onViewEvent) {
        onViewEvent(alert.event);
      } else {
        onEditEvent?.(alert.event);
      }
      return;
    }

    if (alert.actionType === "edit_technician" && alert.technicianUserId) {
      const technician = technicians.find((item) => item.userId === alert.technicianUserId);
      if (technician) {
        onEditTechnician?.(technician);
      }
    }
  };

  return (
    <ShellCard className="overflow-hidden">
      <div className={classNames(
        "flex items-center justify-between gap-3 border-b border-slate-100",
        compact ? "p-4" : "p-5",
      )}>
        <div>
          <h3 className="text-sm font-bold text-slate-950">{title}</h3>
          <p className={classNames("text-slate-500", compact ? "text-xs" : "text-sm")}>
            Issues that need attention before reporting. Alerts close automatically when the source data is corrected.
          </p>
        </div>
        <Badge tone={alerts.length ? "amber" : "green"}>
          {alerts.length ? `${alerts.length} open` : "Clear"}
        </Badge>
      </div>
      {alerts.length ? (
        <div className="divide-y divide-slate-100">
          {visibleAlerts.map((alert) => {
            const hasAction = Boolean(
              (alert.actionType === "record_event" && alert.asset?.id && onRecordEvent) ||
                (alert.actionType === "edit_event" && alert.event && (onViewEvent || onEditEvent)) ||
                (alert.actionType === "edit_technician" &&
                  alert.technicianUserId &&
                  onEditTechnician &&
                  technicians.some((item) => item.userId === alert.technicianUserId)),
            );
            const canDownloadPacket = Boolean(alert.event?.id && onDownloadAuditPacket);
            const content = (
              <>
                <div className={classNames(
                  "flex gap-4",
                  compact ? "flex-col items-stretch" : "items-start justify-between",
                )}>
                  <div>
                    <div className="font-semibold text-slate-950">{alert.title}</div>
                    <div className="mt-1 text-sm text-slate-500">{alert.detail}</div>
                    {alert.meta && (
                      <div className="mt-1 text-xs font-semibold text-slate-400">{alert.meta}</div>
                    )}
                    {alert.ruleBasis && (
                      <div className="mt-2 text-xs font-semibold text-slate-500">
                        Rule basis: {alert.ruleBasis}
                      </div>
                    )}
                    {alert.howToClear && !compact && (
                      <div className="mt-2 text-xs font-semibold text-slate-500">
                        How to clear: {alert.howToClear}
                      </div>
                    )}
                  </div>
                  <div className={classNames(
                    "flex shrink-0 gap-2",
                    compact ? "flex-wrap items-center justify-between" : "flex-col items-end",
                  )}>
                    <div className="flex flex-wrap justify-end gap-2">
                      <Badge tone={alert.tone}>{alert.status || "Open"}</Badge>
                      {!compact && <Badge tone="green">{alert.resolutionStatus || "Resolved by Data"}</Badge>}
                    </div>
                    {hasAction && (
                      <Button
                        variant={alert.tone === "amber" ? "blue" : "secondary"}
                        onClick={(event) => {
                          event.stopPropagation();
                          runAlertAction(alert);
                        }}
                      >
                        {alert.actionLabel || "Open"}
                      </Button>
                    )}
                    {canDownloadPacket && (
                      <Button
                        variant="secondary"
                        onClick={(event) => {
                          event.stopPropagation();
                          onDownloadAuditPacket(alert.event);
                        }}
                      >
                        <Icon name="file" size={16} />
                        Download Packet
                      </Button>
                    )}
                  </div>
                </div>
              </>
            );

            if (alert.asset && onEditAsset) {
              return (
                <div
                  key={alert.id}
                  onClick={() => onEditAsset(alert.asset)}
                  className={classNames(
                    "cursor-pointer text-left transition hover:bg-slate-50",
                    compact ? "px-4 py-3" : "px-5 py-4",
                  )}
                >
                  {content}
                </div>
              );
            }

            return (
              <div key={alert.id} className={compact ? "px-4 py-3" : "px-5 py-4"}>
                {content}
              </div>
            );
          })}
          {compact && alerts.length > initialVisibleCount && (
            <div className="p-4">
              <Button variant="secondary" onClick={() => setShowAll((current) => !current)}>
                {showAll ? "Show Less" : `Show All ${alerts.length}`}
              </Button>
              {!showAll && hiddenCount > 0 && (
                <span className="ml-3 text-xs font-semibold text-slate-500">
                  {hiddenCount} more hidden
                </span>
              )}
            </div>
          )}
        </div>
      ) : (
        <div className="px-5 py-6 text-sm text-slate-500">{emptyText || "No compliance alerts."}</div>
      )}
    </ShellCard>
  );
}

function BackflowUsageGraph({ asset, events }) {
  const today = new Date();
  const months = Array.from({ length: 12 }, (_, index) => {
    const date = new Date(today.getFullYear(), today.getMonth() - 11 + index, 1);
    return {
      label: date.toLocaleDateString(undefined, { month: "short" }),
      key: `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`,
    };
  });
  const fullCharge = Number(asset?.fullChargeLbs || 0);
  const targetLeakRate = asset?.containsOds ? 10 : 30;
  const additions = months.map((month) =>
    events
      .filter((event) => {
        const date = calendarDateFromValue(event.eventDate);
        if (!date) return false;
        const key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
        return key === month.key;
      })
      .reduce((sum, event) => sum + (Number(event.poundsAdded) || 0), 0),
  );
  const cumulativeAdded = additions.map((_, index) =>
    additions.slice(0, index + 1).reduce((sum, value) => sum + value, 0),
  );
  const leakRates = cumulativeAdded.map((value) =>
    fullCharge ? Math.min(200, (value / fullCharge) * 100) : 0,
  );
  const leakRate = leakRates[leakRates.length - 1] || 0;
  const previousSixAdded = additions.slice(0, 6).reduce((sum, value) => sum + value, 0);
  const recentSixAdded = additions.slice(6).reduce((sum, value) => sum + value, 0);
  const trendDelta = fullCharge ? ((recentSixAdded - previousSixAdded) / fullCharge) * 100 : 0;
  const trendDirection = trendDelta >= 0 ? "up" : "down";
  const trendTone = trendDirection === "up" ? "text-amber-700 bg-amber-50" : "text-emerald-700 bg-emerald-50";
  const maxMonthlyAdded = Math.max(...additions);
  const maxAdded = maxMonthlyAdded > 0 ? maxMonthlyAdded * 1.25 : 1;
  const leakRateAxisMax = Math.max(5, targetLeakRate, leakRate, ...leakRates) * 1.15;
  const chartLeft = 34;
  const chartRight = 1334;
  const chartTop = 16;
  const chartBottom = 210;
  const chartHeight = chartBottom - chartTop;
  const monthStep = (chartRight - chartLeft) / (months.length - 1);
  const barWidth = 28;
  const barInset = 4;
  const barXForIndex = (index) => {
    const centeredX = chartLeft + index * monthStep - barWidth / 2;
    return Math.min(chartRight - barWidth - barInset, Math.max(chartLeft + barInset, centeredX));
  };
  const points = months.map((_, index) => {
    const x = chartLeft + index * monthStep;
    const y = chartBottom - (leakRates[index] / leakRateAxisMax) * chartHeight;
    return `${x},${y}`;
  });
  const trendPoints = months.map((_, index) => {
    const x = chartLeft + index * monthStep;
    const y = chartBottom - (targetLeakRate / leakRateAxisMax) * chartHeight;
    return `${x},${y}`;
  });
  const areaPoints = `${chartLeft},${chartBottom} ${points.join(" ")} ${chartRight},${chartBottom}`;

  return (
    <div className="min-w-0">
      <div className="min-w-[780px]">
        <div className="mb-1 flex flex-wrap items-center gap-4">
          <div className="flex flex-wrap gap-4 text-xs font-semibold text-slate-500">
            <span className="inline-flex items-center gap-2">
              <span className="h-2.5 w-2.5 rounded-full bg-sky-500" />
              Backflow added
            </span>
            <span className="inline-flex items-center gap-2">
              <span className="h-2.5 w-2.5 rounded-full bg-amber-500" />
              Variance rate
            </span>
            <span className="inline-flex items-center gap-2">
              <span className="h-2.5 w-2.5 rounded-full bg-slate-300" />
              Target
            </span>
          </div>
        </div>
        <svg viewBox="0 0 1400 250" preserveAspectRatio="none" className="h-[270px] w-full overflow-visible">
          <line x1={chartLeft} y1={chartBottom} x2={chartRight} y2={chartBottom} stroke="#cbd5e1" />
          <line x1={chartLeft} y1={chartTop} x2={chartLeft} y2={chartBottom} stroke="#cbd5e1" />
          <line x1={chartRight} y1={chartTop} x2={chartRight} y2={chartBottom} stroke="#e2e8f0" />
          <text x={chartLeft} y="8" className="fill-slate-400 text-[10px] font-semibold">
            lb added
          </text>
          <text x={chartRight - 48} y="8" className="fill-slate-400 text-[10px] font-semibold">
            leak %
          </text>
          {[0, 0.25, 0.5, 0.75, 1].map((tick) => (
            <g key={tick}>
              <line
                x1={chartLeft}
                y1={chartBottom - tick * chartHeight}
                x2={chartRight}
                y2={chartBottom - tick * chartHeight}
                stroke="#e2e8f0"
                strokeDasharray="4 6"
              />
              <text x="2" y={chartBottom + 4 - tick * chartHeight} className="fill-slate-400 text-[10px]">
                {(maxAdded * tick).toFixed(maxAdded < 10 ? 1 : 0)}
              </text>
              <text x={chartRight + 8} y={chartBottom + 4 - tick * chartHeight} className="fill-slate-400 text-[10px]">
                {Math.round(leakRateAxisMax * tick)}%
              </text>
            </g>
          ))}
          <polygon points={areaPoints} className="refrigerant-leak-area" />
          {additions.map((value, index) => {
            const height = (value / maxAdded) * (chartHeight - 12);
            return (
              <rect
                key={months[index].key}
                x={barXForIndex(index)}
                y={chartBottom - height}
                width={barWidth}
                height={height}
                rx="7"
                className="fill-sky-500/90"
              />
            );
          })}
          <polyline
            points={points.join(" ")}
            fill="none"
            stroke="#f59e0b"
            strokeWidth="3"
            strokeLinecap="round"
          />
          <polyline
            points={trendPoints.join(" ")}
            fill="none"
            stroke="#64748b"
            strokeWidth="2"
            strokeDasharray="6 7"
            strokeLinecap="round"
          />
          {months.map((month, index) => (
            <text
              key={month.key}
              x={chartLeft - 12 + index * monthStep}
              y="238"
              className="fill-slate-400 text-[10px]"
            >
              {month.label}
            </text>
          ))}
        </svg>
      </div>
      <div className="mt-3 grid min-w-0 gap-3 text-sm text-slate-500 sm:grid-cols-2 xl:grid-cols-4">
        <div className="min-w-0 rounded-xl border border-slate-200 bg-white p-4">
          <div className="text-xs font-bold uppercase tracking-wide text-slate-400">Leak Rate</div>
          <div className="mt-2 text-3xl font-black text-slate-950">{leakRate.toFixed(2)}%</div>
        </div>
        <div className="min-w-0 rounded-xl border border-slate-200 bg-white p-4">
          <div className="text-xs font-bold uppercase tracking-wide text-slate-400">Trend over 12 mo</div>
          <div className="mt-2 flex items-center gap-2">
            <span className={`grid h-9 w-9 place-items-center rounded-full ${trendTone}`}>
              <Icon name={trendDirection === "up" ? "arrow-up" : "arrow-down"} size={18} />
            </span>
            <span className="text-2xl font-black text-slate-950">{Math.abs(trendDelta).toFixed(2)}%</span>
          </div>
        </div>
        <div className="min-w-0 rounded-xl border border-slate-200 bg-white p-4">
          <div className="text-xs font-bold uppercase tracking-wide text-slate-400">Added in Range</div>
          <div className="mt-2 text-2xl font-black text-slate-950">
            {additions.reduce((sum, value) => sum + value, 0).toFixed(3)} lb
          </div>
        </div>
        <div className="min-w-0 rounded-xl border border-slate-200 bg-white p-4">
          <div className="text-xs font-bold uppercase tracking-wide text-slate-400">Target Line</div>
          <div className="mt-2 text-2xl font-black text-slate-950">{targetLeakRate}%</div>
        </div>
      </div>
    </div>
  );
}

function BackflowUsageView({
  assemblies,
  customers,
  technicians,
  loading,
  onRefresh,
  onCreateAsset,
  onEditAsset,
  onRecordEvent,
  onEditTechnician,
  canCreateAsset,
  canManageEvents,
  events,
  onEditEvent,
  onViewEvent,
}) {
  const [customerId, setCustomerId] = useState("");
  const [siteName, setSiteName] = useState("");
  const [assetId, setAssetId] = useState("");
  const customerOptions = [
    ...new Map(
      assemblies.map((asset) => [
        asset.customerId || "unassigned",
        {
          value: asset.customerId || "unassigned",
          label: refrigerantCustomerName(asset, customers),
        },
      ]),
    ).values(),
  ].sort((a, b) => a.label.localeCompare(b.label));
  const selectedCustomerId = customerId || customerOptions[0]?.value || "";
  const customerAssemblies = selectedCustomerId
    ? assemblies.filter((asset) => (asset.customerId || "unassigned") === selectedCustomerId)
    : assemblies;
  const siteOptions = [...new Set(customerAssemblies.map(refrigerantSiteName))]
    .sort((a, b) => a.localeCompare(b));
  const selectedSiteName = siteName && siteOptions.includes(siteName)
    ? siteName
    : siteOptions[0] || "";
  const siteAssemblies = selectedSiteName
    ? customerAssemblies.filter((asset) => refrigerantSiteName(asset) === selectedSiteName)
    : customerAssemblies;
  const selectedAssetId = assetId && siteAssemblies.some((asset) => asset.id === assetId)
    ? assetId
    : siteAssemblies[0]?.id || "";
  const selectedAsset = siteAssemblies.find((asset) => asset.id === selectedAssetId) || null;
  const selectedAssetEvents = selectedAsset
    ? events.filter((event) => event.assetId === selectedAsset.id)
    : [];
  const addedInRange = selectedAssetEvents.reduce(
    (sum, event) => sum + (Number(event.poundsAdded) || 0),
    0,
  );
  const leakRate = selectedAsset?.fullChargeLbs
    ? (addedInRange / Number(selectedAsset.fullChargeLbs)) * 100
    : 0;
  const activeAssemblies = assemblies.filter((asset) => asset.active !== false);
  const odsAssemblies = assemblies.filter((asset) => asset.containsOds).length;
  const totalCharge = assemblies.reduce(
    (sum, asset) => sum + (Number(asset.fullChargeLbs) || 0),
    0,
  );
  const selectedAlerts = selectedAsset
    ? buildBackflowAlerts({
        assemblies,
        events,
        customers,
        assetId: selectedAsset.id,
        limit: 5,
      })
    : [];
  const selectedSnapshot = selectedAsset
    ? refrigerantComplianceSnapshot(selectedAsset, events)
    : null;
  const complianceScore = selectedSnapshot
    ? Math.max(0, 100 - selectedAlerts.filter((alert) => alert.tone === "amber").length * 25)
    : null;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-slate-950">
            Backflow Assemblies
          </h2>
          <p className="text-sm text-slate-500">
            Select a customer, site, and plumbing system asset to review usage trends.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" onClick={onRefresh} disabled={loading}>
            <Icon name="clock" size={16} />
            {loading ? "Refreshing" : "Refresh"}
          </Button>
          <Button variant="secondary" onClick={() => onRecordEvent?.(selectedAsset?.id || null)}>
            <Icon name="plus" size={16} />
            New Event
          </Button>
          {canCreateAsset && (
            <Button variant="blue" onClick={onCreateAsset}>
              <Icon name="plus" size={16} />
              New Asset
            </Button>
          )}
        </div>
      </div>

      <ShellCard className="min-w-0 overflow-hidden">
        <div className="grid min-w-0 gap-0 xl:grid-cols-[360px_minmax(0,1fr)]">
          <div className="refrigerant-usage-filters min-w-0 border-b border-slate-100 bg-slate-50/80 p-5 xl:border-b-0 xl:border-r">
            <div className="grid gap-4">
              <SettingsField label="Customer">
                <SettingsSelect
                  value={selectedCustomerId}
                  onChange={(value) => {
                    setCustomerId(value);
                    setSiteName("");
                    setAssetId("");
                  }}
                  options={customerOptions.length ? customerOptions : [{ value: "", label: "No customers" }]}
                />
              </SettingsField>
              <SettingsField label="Site">
                <SettingsSelect
                  value={selectedSiteName}
                  onChange={(value) => {
                    setSiteName(value);
                    setAssetId("");
                  }}
                  options={siteOptions.length
                    ? siteOptions.map((value) => ({ value, label: value }))
                    : [{ value: "", label: "No sites" }]}
                />
              </SettingsField>
              <SettingsField label="Plumbing System">
                <SettingsSelect
                  value={selectedAssetId}
                  onChange={setAssetId}
                  options={siteAssemblies.length
                    ? siteAssemblies.map((asset) => ({
                        value: asset.id,
                        label: asset.name,
                      }))
                    : [{ value: "", label: "No plumbing system" }]}
                />
              </SettingsField>
            </div>

            <div className="mt-5 min-w-0 rounded-2xl border border-slate-200 bg-white p-4">
              <div className="text-xs font-bold uppercase tracking-wide text-slate-500">
                Compliance Score
              </div>
              <div className="mt-3 flex items-center gap-4">
                <div className="compliance-score-badge grid h-14 w-14 place-items-center rounded-full bg-emerald-100 text-lg font-black text-emerald-700 ring-8 ring-emerald-50">
                  {selectedAsset ? complianceScore : "-"}
                </div>
                <div>
                  <div className="text-sm font-bold text-slate-950">
                    {selectedAssetEvents.length
                      ? `${selectedAssetEvents.length} recorded event${selectedAssetEvents.length === 1 ? "" : "s"}`
                      : selectedAsset
                        ? "No recorded leak events"
                        : "No asset selected"}
                  </div>
                  <div className="text-xs text-slate-500">
                    Current variance rate: {leakRate.toFixed(2)}%
                  </div>
                </div>
              </div>
            </div>
          </div>

          <div className="min-w-0 p-5">
            {selectedAsset ? (
              <>
                <div className="mb-5 flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h3 className="text-base font-bold text-slate-950">
                      {selectedAsset.name}
                    </h3>
                    <p className="text-sm text-slate-500">
                      {[selectedAsset.refrigerantType, `${Number(selectedAsset.fullChargeLbs || 0).toFixed(3)} lb full charge`]
                        .filter(Boolean)
                        .join(" • ")}
                    </p>
                  </div>
                  <div className="flex flex-wrap justify-end gap-2">
                    <Badge tone={selectedAsset.containsOds ? "amber" : "slate"}>
                      {selectedAsset.category.replace(/_/g, " ")}
                    </Badge>
                    <Badge tone={selectedAsset.containsOds ? "amber" : "green"}>
                      {selectedAsset.containsOds ? "ODS Review" : "Asset Baseline"}
                    </Badge>
                  </div>
                </div>
                <div className="min-w-0 overflow-x-auto">
                  <BackflowUsageGraph
                    asset={selectedAsset}
                    events={selectedAssetEvents}
                  />
                </div>
                <div className="mt-5">
                  <BackflowAlertsPanel
                    title="Selected Asset Alerts"
                    alerts={selectedAlerts}
                    emptyText="No open alerts for this plumbing system."
                    technicians={technicians}
                    onEditAsset={onEditAsset}
                    onRecordEvent={onRecordEvent}
                    onEditEvent={onEditEvent}
                    onViewEvent={onViewEvent}
                    onEditTechnician={onEditTechnician}
                  />
                </div>
              </>
            ) : (
              <div className="grid min-h-80 place-items-center text-center text-sm text-slate-500">
                {loading ? "Loading refrigerant assemblies..." : "Add a backflow assembly to begin usage tracking."}
              </div>
            )}
          </div>
        </div>
      </ShellCard>
      <ShellCard className="overflow-hidden">
        <div className="border-b border-slate-100 p-5">
          <h3 className="text-sm font-bold text-slate-950">Recent Events</h3>
        </div>
        <div className="overflow-x-auto">
          <table className="min-w-full text-left text-sm">
            <thead className="bg-slate-50 text-xs uppercase text-slate-500">
              <tr>
                <th className="p-4 font-bold">Date</th>
                <th className="p-4 font-bold">Event</th>
                <th className="p-4 font-bold">Added</th>
                <th className="p-4 font-bold">Recovered</th>
                <th className="p-4 font-bold">Notes</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {selectedAssetEvents.slice(0, 8).map((event) => (
                <tr
                  key={event.id}
                  className={classNames(
                    canManageEvents && "cursor-pointer transition hover:bg-slate-50",
                  )}
                  onClick={() => canManageEvents && (onViewEvent ? onViewEvent(event) : onEditEvent?.(event))}
                >
                  <td className="p-4 text-slate-600">
                    {calendarDateValue(event.eventDate)}
                  </td>
                  <td className="p-4 font-semibold text-slate-950">
                    {refrigerantEventTypeLabels[event.eventType] || event.eventType}
                  </td>
                  <td className="p-4 text-slate-600">
                    {Number(event.poundsAdded || 0).toFixed(3)} lb
                  </td>
                  <td className="p-4 text-slate-600">
                    {Number(event.poundsRecovered || 0).toFixed(3)} lb
                  </td>
                  <td className="p-4 text-slate-500">{event.notes || "-"}</td>
                </tr>
              ))}
              {!selectedAssetEvents.length && (
                <tr>
                  <td colSpan={5} className="p-6 text-center text-sm text-slate-500">
                    No events recorded for this plumbing system yet.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </ShellCard>

      <div className="grid gap-4 md:grid-cols-3">
        <StatCard
          iconName="gauge"
          label="Active Assemblies"
          value={activeAssemblies.length}
          helper={`${assemblies.length} total tracked`}
          tone="slate"
        />
        <StatCard
          iconName="alert"
          label="ODS Assemblies"
          value={odsAssemblies}
          helper="Flagged for tighter review"
          tone="amber"
        />
        <StatCard
          iconName="bars"
          label="Total Charge"
          value={`${totalCharge.toFixed(1)} lb`}
          helper="Across visible asset records"
          tone="green"
        />
      </div>

      <ShellCard className="overflow-hidden">
        <div className="border-b border-slate-100 p-5">
          <h3 className="text-sm font-bold text-slate-950">
            Details
          </h3>
        </div>
        <div className="overflow-x-auto">
          <table className="min-w-full text-left text-sm">
            <thead className="bg-slate-50 text-xs uppercase text-slate-500">
              <tr>
                <th className="p-4 font-bold">Asset</th>
                <th className="p-4 font-bold">Customer</th>
                <th className="p-4 font-bold">Plumbing System</th>
                <th className="p-4 font-bold">Backflow</th>
                <th className="p-4 font-bold">Charge</th>
                <th className="p-4 font-bold">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {assemblies.map((asset) => (
                <tr
                  key={asset.id}
                  className="cursor-pointer align-top transition hover:bg-slate-50"
                  onClick={() => onEditAsset?.(asset)}
                >
                  <td className="p-4">
                    <div className="font-semibold text-slate-950">{asset.name}</div>
                    <div className="text-xs text-slate-500">
                      {[asset.siteName, asset.location].filter(Boolean).join(" • ") || "No site detail"}
                    </div>
                  </td>
                  <td className="p-4 text-slate-600">
                    {asset.customer?.name ||
                      customers.find((customer) => customer.id === asset.customerId)?.name ||
                      "Unassigned"}
                  </td>
                  <td className="p-4 text-slate-600">
                    <div>{asset.equipmentType}</div>
                    <div className="text-xs text-slate-400">
                      {[asset.manufacturer, asset.modelNumber].filter(Boolean).join(" • ")}
                    </div>
                  </td>
                  <td className="p-4">
                    <div className="font-semibold text-slate-700">
                      {asset.refrigerantType}
                    </div>
                    {asset.containsOds && <Badge tone="amber">ODS</Badge>}
                  </td>
                  <td className="p-4 text-slate-600">
                    {Number(asset.fullChargeLbs || 0).toFixed(3)} lb
                  </td>
                  <td className="p-4">
                    <Badge tone={asset.active === false ? "slate" : "green"}>
                      {asset.active === false ? "Inactive" : "Active"}
                    </Badge>
                  </td>
                </tr>
              ))}
              {!assemblies.length && (
                <tr>
                  <td colSpan={6} className="p-8 text-center text-sm text-slate-500">
                    {loading ? "Loading refrigerant assemblies..." : "No refrigerant assemblies yet."}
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

function BackflowCalendarView({
  assemblies,
  cylinders = [],
  customers,
  technicians,
  events,
  loading,
  onRefresh,
  onEditAsset,
  onEditEvent,
  onViewEvent,
  onDownloadAuditPacket,
  onRecordEvent,
  onEditTechnician,
  onCreateCylinder,
  onEditCylinder,
}) {
  const activeAssemblies = assemblies.filter((asset) => asset.active !== false);
  const complianceItems = activeAssemblies
    .map((asset) => refrigerantComplianceSnapshot(asset, events))
    .sort((a, b) => a.dueDate.localeCompare(b.dueDate));
  const overdueItems = complianceItems.filter((item) => item.daysUntil < 0);
  const nextThirtyItems = complianceItems.filter(
    (item) => item.daysUntil >= 0 && item.daysUntil <= 30,
  );
  const upcomingItems = complianceItems.filter((item) => item.daysUntil > 30).slice(0, 8);
  const recentEvents = [...events]
    .sort((a, b) => calendarTimeValue(b.eventDate) - calendarTimeValue(a.eventDate))
    .slice(0, 10);
  const alerts = buildBackflowAlerts({
    assemblies,
    events,
    customers,
    limit: 6,
  });
  const [monthDate, setMonthDate] = useState(() => {
    const today = new Date();
    return new Date(today.getFullYear(), today.getMonth(), 1);
  });
  const monthStart = new Date(monthDate.getFullYear(), monthDate.getMonth(), 1);
  const gridStart = new Date(monthStart);
  gridStart.setDate(monthStart.getDate() - monthStart.getDay());
  const days = Array.from({ length: 42 }, (_, index) => {
    const date = new Date(gridStart);
    date.setDate(gridStart.getDate() + index);
    return date;
  });
  const selectedMonthLabel = monthDate.toLocaleDateString(undefined, {
    month: "long",
    year: "numeric",
  });
  const moveMonth = (amount) => {
    setMonthDate((current) => {
      const next = new Date(current);
      next.setMonth(current.getMonth() + amount);
      return next;
    });
  };

  const renderComplianceItem = (item) => (
    <button
      key={item.asset.id}
      type="button"
      onClick={() => onEditAsset?.(item.asset)}
      className="flex w-full items-start justify-between gap-4 border-b border-slate-100 px-4 py-3 text-left transition last:border-b-0 hover:bg-slate-50"
    >
      <div>
        <div className="font-semibold text-slate-950">{item.asset.name}</div>
        <div className="mt-1 text-xs text-slate-500">
          {[refrigerantCustomerName(item.asset, customers), refrigerantSiteName(item.asset)]
            .filter(Boolean)
            .join(" • ")}
        </div>
        <div className="mt-1.5 text-xs text-slate-500">
          Last review: {item.lastComplianceEvent
            ? displayDateValue(item.lastComplianceEvent.eventDate)
            : "No inspection recorded"}
        </div>
      </div>
      <div className="text-right">
        <Badge tone={item.daysUntil < 0 ? "amber" : item.daysUntil <= 30 ? "amber" : "green"}>
          {displayDateValue(item.dueDate)}
        </Badge>
        <div className="mt-1.5 text-xs font-semibold text-slate-500">
          {item.daysUntil < 0
            ? `${Math.abs(item.daysUntil)} days overdue`
            : `${item.daysUntil} days`}
        </div>
      </div>
    </button>
  );
  const renderRecentEventItem = (event) => {
    const asset = event.asset || assemblies.find((item) => item.id === event.assetId);
    return (
      <div
        key={event.id}
        role="button"
        tabIndex={0}
        onClick={() => (onViewEvent ? onViewEvent(event) : onEditEvent?.(event))}
        onKeyDown={(keyboardEvent) => {
          if (keyboardEvent.key === "Enter" || keyboardEvent.key === " ") {
            keyboardEvent.preventDefault();
            onViewEvent ? onViewEvent(event) : onEditEvent?.(event);
          }
        }}
        className="flex w-full cursor-pointer items-start justify-between gap-4 border-b border-slate-100 px-4 py-3 text-left transition last:border-b-0 hover:bg-slate-50"
      >
        <div>
          <div className="font-semibold text-slate-950">{asset?.name || "Unknown asset"}</div>
          <div className="mt-1 text-xs text-slate-500">
            {refrigerantEventTypeLabels[event.eventType] || event.eventType}
          </div>
          <div className="mt-1.5 text-xs text-slate-500">{event.notes || "No notes"}</div>
        </div>
        <div className="flex shrink-0 flex-col items-end gap-2 text-right">
          <Badge tone="slate">{calendarDateValue(event.eventDate)}</Badge>
          <div className="mt-1.5 text-xs font-semibold text-slate-500">
            {event.refrigerantType || asset?.refrigerantType || "-"}
          </div>
          {onDownloadAuditPacket && (
            <Button
              variant="secondary"
              onClick={(clickEvent) => {
                clickEvent.stopPropagation();
                onDownloadAuditPacket(event);
              }}
            >
              <Icon name="file" size={16} />
              Packet
            </Button>
          )}
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-slate-950">Compliance Calendar</h2>
          <p className="text-sm text-slate-500">
            Review refrigerant inspection timing and recent compliance activity.
          </p>
        </div>
        <Button variant="secondary" onClick={onRefresh} disabled={loading}>
          <Icon name="clock" size={16} />
          {loading ? "Refreshing" : "Refresh"}
        </Button>
      </div>

      <div className="grid gap-4 md:grid-cols-3">
        <StatCard
          iconName="alert"
          label="Overdue"
          value={overdueItems.length}
          helper="Assemblies needing review"
          tone="amber"
        />
        <StatCard
          iconName="calendar"
          label="Next 30 Days"
          value={nextThirtyItems.length}
          helper="Upcoming compliance checks"
          tone="amber"
        />
        <StatCard
          iconName="gauge"
          label="Tracked Assemblies"
          value={activeAssemblies.length}
          helper={`${assemblies.length} total records`}
          tone="slate"
        />
      </div>

      <ResizableSplit
        storageKey="refrigerant-calendar-panel-width"
        defaultLeft={63}
        minLeft={45}
        maxLeft={78}
        left={(
          <ShellCard className="flex h-full min-h-[720px] flex-col overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-5 py-4">
            <div>
              <h3 className="text-base font-bold text-slate-950">{selectedMonthLabel}</h3>
              <p className="text-sm text-slate-500">
                {complianceItems.length} scheduled reviews • {recentEvents.length} recent events
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => moveMonth(-1)}
                className="grid h-10 w-10 place-items-center rounded-2xl border border-slate-200 bg-white text-slate-600"
                title="Previous month"
              >
                <Icon name="chevron" size={16} className="rotate-180" />
              </button>
              <button
                type="button"
                onClick={() => moveMonth(1)}
                className="grid h-10 w-10 place-items-center rounded-2xl border border-slate-200 bg-white text-slate-600"
                title="Next month"
              >
                <Icon name="chevron" size={16} />
              </button>
            </div>
          </div>

          <div className="grid grid-cols-7 border-b border-slate-100 bg-slate-50 text-center text-xs font-bold uppercase tracking-wide text-slate-500">
            {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((day) => (
              <div key={day} className="px-3 py-2.5">{day}</div>
            ))}
          </div>

          <div className="grid flex-1 grid-cols-7 auto-rows-fr">
            {days.map((day) => {
              const dateValue = localDateValue(day);
              const isCurrentMonth = day.getMonth() === monthDate.getMonth();
              const isToday = dateValue === localDateValue();
              const dayReviews = complianceItems.filter((item) => item.dueDate === dateValue);
              const dayEvents = events.filter((event) => calendarDateValue(event.eventDate) === dateValue);

              return (
                <div
                  key={dateValue}
                  className={classNames(
                    "min-h-24 border-b border-r border-slate-100 p-2",
                    isCurrentMonth ? "bg-white" : "bg-slate-50 text-slate-400",
                    isToday && "bg-blue-50",
                  )}
                >
                  <div className="mb-2 flex items-center justify-between gap-2">
                    <span
                      className={classNames(
                        "grid h-7 w-7 place-items-center rounded-full text-xs font-bold",
                        isToday ? "bg-blue-600 text-white" : "text-slate-700",
                        !isCurrentMonth && "text-slate-400",
                      )}
                    >
                      {day.getDate()}
                    </span>
                    {dayEvents.length > 0 && (
                      <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[0.65rem] font-bold text-slate-500">
                        {dayEvents.length} event{dayEvents.length === 1 ? "" : "s"}
                      </span>
                    )}
                  </div>

                  <div className="space-y-1">
                    {dayReviews.slice(0, 3).map((item) => (
                      <button
                        key={item.asset.id}
                        type="button"
                        onClick={() => onEditAsset?.(item.asset)}
                        className={classNames(
                          "block w-full truncate rounded-lg px-2 py-1 text-left text-xs font-semibold transition hover:brightness-95",
                          item.daysUntil < 0
                            ? "calendar-event calendar-event-bronze"
                            : item.daysUntil <= 30
                              ? "calendar-event calendar-event-violet"
                              : "calendar-event calendar-event-sage",
                        )}
                      >
                        {item.asset.name}
                      </button>
                    ))}
                    {dayReviews.length > 3 && (
                      <div className="px-2 text-xs font-semibold text-slate-400">
                        +{dayReviews.length - 3} more
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
          </ShellCard>
        )}

        right={(
        <div className="space-y-5">
          <BackflowAlertsPanel
            alerts={alerts}
            emptyText="No calendar alerts."
            compact
            technicians={technicians}
            onEditAsset={onEditAsset}
            onRecordEvent={onRecordEvent}
            onEditEvent={onEditEvent}
            onViewEvent={onViewEvent}
            onDownloadAuditPacket={onDownloadAuditPacket}
            onEditTechnician={onEditTechnician}
          />

          <ShellCard className="overflow-hidden">
            <div className="border-b border-slate-100 p-5">
              <h3 className="text-sm font-bold text-slate-950">Overdue</h3>
            </div>
            {overdueItems.length ? (
              overdueItems.map(renderComplianceItem)
            ) : (
              <div className="px-5 py-6 text-sm text-slate-500">No overdue reviews.</div>
            )}
          </ShellCard>

          <ShellCard className="overflow-hidden">
            <div className="border-b border-slate-100 p-5">
              <h3 className="text-sm font-bold text-slate-950">Next 30 Days</h3>
            </div>
            {nextThirtyItems.length ? (
              nextThirtyItems.map(renderComplianceItem)
            ) : (
              <div className="px-5 py-6 text-sm text-slate-500">Nothing due soon.</div>
            )}
          </ShellCard>

          <ShellCard className="overflow-hidden">
            <div className="border-b border-slate-100 p-5">
              <h3 className="text-sm font-bold text-slate-950">Upcoming</h3>
            </div>
            {upcomingItems.length ? (
              upcomingItems.map(renderComplianceItem)
            ) : (
              <div className="p-6 text-sm text-slate-500">
                {loading ? "Loading refrigerant calendar..." : "No upcoming reviews."}
              </div>
            )}
          </ShellCard>
        </div>
        )}
      />

      <ShellCard className="overflow-hidden">
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 p-5">
          <div>
            <h3 className="text-sm font-bold text-slate-950">Cylinder Inventory</h3>
            <p className="text-sm text-slate-500">
              Track test kits, bank quantities, and technician assignments.
            </p>
          </div>
          <Button variant="blue" onClick={onCreateCylinder}>
            <Icon name="plus" size={16} />
            New Cylinder
          </Button>
        </div>
        <div className="overflow-x-auto">
          <table className="min-w-full text-left text-sm">
            <thead className="bg-slate-50 text-xs uppercase text-slate-500">
              <tr>
                <th className="p-4 font-bold">Tag</th>
                <th className="p-4 font-bold">Backflow</th>
                <th className="p-4 font-bold">Capacity</th>
                <th className="p-4 font-bold">Current</th>
                <th className="p-4 font-bold">Status</th>
                <th className="p-4 font-bold">Location</th>
                <th className="p-4 font-bold">Assigned Tech</th>
                <th className="p-4 font-bold">Last Service</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {cylinders.map((cylinder) => (
                <tr
                  key={cylinder.id}
                  className="cursor-pointer align-top transition hover:bg-slate-50"
                  onClick={() => onEditCylinder?.(cylinder)}
                >
                  <td className="p-4 font-semibold text-slate-950">{cylinder.tag}</td>
                  <td className="p-4 text-slate-600">{cylinder.refrigerantType}</td>
                  <td className="p-4 text-slate-600">
                    {cylinder.capacityLbs ? `${Number(cylinder.capacityLbs).toFixed(3)} lb` : "-"}
                  </td>
                  <td className="p-4 font-semibold text-slate-700">
                    {Number(cylinder.currentLbs || 0).toFixed(3)} lb
                  </td>
                  <td className="p-4">
                    <Badge tone={cylinder.status === "available" ? "green" : cylinder.status === "empty" ? "amber" : "slate"}>
                      {refrigerantCylinderStatusLabels[cylinder.status] || cylinder.status}
                    </Badge>
                  </td>
                  <td className="p-4 text-slate-600">{cylinder.location || "-"}</td>
                  <td className="p-4 text-slate-600">{refrigerantCylinderTechnicianName(cylinder)}</td>
                  <td className="p-4 text-slate-600">
                    {cylinder.lastServiceDate ? scheduledDateValue(cylinder.lastServiceDate) : "-"}
                  </td>
                </tr>
              ))}
              {!cylinders.length && (
                <tr>
                  <td colSpan={8} className="px-4 py-8 text-center text-sm text-slate-500">
                    No cylinders yet.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </ShellCard>

      <ShellCard className="overflow-hidden">
        <div className="border-b border-slate-100 p-5">
          <h3 className="text-sm font-bold text-slate-950">Recent Compliance Events</h3>
        </div>
        {recentEvents.length ? (
          <div className="grid divide-y divide-slate-100 lg:grid-cols-2 lg:divide-x lg:divide-y-0">
            {recentEvents.map(renderRecentEventItem)}
          </div>
        ) : (
          <div className="px-5 py-6 text-sm text-slate-500">No recent events.</div>
        )}
      </ShellCard>
    </div>
  );
}

function BackflowReportsView({
  assemblies,
  customers,
  technicians,
  events,
  loading,
  onRefresh,
  onEditAsset,
  onRecordEvent,
  onEditEvent,
  onViewEvent,
  onDownloadAuditPacket,
  onEditTechnician,
  onExportCsv,
  onExportPdf,
  onExportAuditPacket,
  onSendReport,
  onSendAuditPacket,
  onLoadMonthlyRecovery,
  onExportMonthlyRecoveryCsv,
  onExportMonthlyRecoveryPdf,
  onSendMonthlyRecovery,
  auditLog = [],
  auditLogLoading = false,
}) {
  const currentMonth = new Date().toISOString().slice(0, 7);
  const [filters, setFilters] = useState({
    customerId: "",
    siteName: "",
    assetId: "",
    startDate: "",
    endDate: "",
  });
  const [leakRateMethod, setLeakRateMethod] = useState("rolling_365");
  const [reportEmail, setReportEmail] = useState("");
  const [reportAction, setReportAction] = useState("");
  const [monthlyRecoveryMonth, setMonthlyRecoveryMonth] = useState(currentMonth);
  const [monthlyRecovery, setMonthlyRecovery] = useState(null);
  const [monthlyRecoveryLoading, setMonthlyRecoveryLoading] = useState(false);
  const [monthlyRecoveryError, setMonthlyRecoveryError] = useState("");
  const [monthlyRecoveryEmail, setMonthlyRecoveryEmail] = useState("");
  const [monthlyRecoveryAction, setMonthlyRecoveryAction] = useState("");
  const [reportStatusFilter, setReportStatusFilter] = useState("");
  const updateFilter = (key, value) =>
    setFilters((current) => ({ ...current, [key]: value }));
  const clearReportFilters = () => {
    setFilters({
      customerId: "",
      siteName: "",
      assetId: "",
      startDate: "",
      endDate: "",
    });
    setLeakRateMethod("rolling_365");
    setReportStatusFilter("");
  };
  const activeFilters = Object.fromEntries(
    Object.entries(filters).filter(([, value]) => String(value || "").trim()),
  );
  const filteredByCustomer = filters.customerId
    ? assemblies.filter((asset) => (asset.customerId || "unassigned") === filters.customerId)
    : assemblies;
  const siteOptions = [...new Set(filteredByCustomer.map(refrigerantSiteName))]
    .sort((a, b) => a.localeCompare(b));
  const filteredBySite = filters.siteName
    ? filteredByCustomer.filter((asset) => refrigerantSiteName(asset) === filters.siteName)
    : filteredByCustomer;
  const visibleAssemblies = filters.assetId
    ? filteredBySite.filter((asset) => asset.id === filters.assetId)
    : filteredBySite;
  const customerOptions = [
    ...new Map(
      assemblies.map((asset) => [
        asset.customerId || "unassigned",
        {
          value: asset.customerId || "unassigned",
          label: refrigerantCustomerName(asset, customers),
        },
      ]),
    ).values(),
  ].sort((a, b) => a.label.localeCompare(b.label));
  const eventInRange = (event) => {
    const dateValue = calendarDateValue(event.eventDate);
    if (filters.startDate && dateValue < filters.startDate) return false;
    if (filters.endDate && dateValue > filters.endDate) return false;
    return true;
  };
  const reportRows = visibleAssemblies.map((asset) => {
    const assetEvents = events.filter((event) => event.assetId === asset.id && eventInRange(event));
    const snapshot = refrigerantComplianceSnapshot(asset, events, leakRateMethod);
    const added = assetEvents.reduce((sum, event) => sum + (Number(event.poundsAdded) || 0), 0);
    const recovered = assetEvents.reduce((sum, event) => sum + (Number(event.poundsRecovered) || 0), 0);

    return {
      asset,
      added,
      recovered,
      leakRate: snapshot.leakRate,
      triggerRate: snapshot.triggerRate,
      triggerRateApplies: snapshot.triggerRateApplies,
      exceedsTriggerRate: snapshot.exceedsTriggerRate,
      federalLeakRepairApplies: snapshot.federalLeakRepairApplies,
      ruleBasis: snapshot.ruleBasis,
      lastInspection: snapshot.lastComplianceEvent,
      dueDate: snapshot.dueDate,
      daysUntil: snapshot.daysUntil,
      status: snapshot.exceedsTriggerRate
        ? "Trigger Rate Exceeded"
        : snapshot.daysUntil < 0
          ? "Overdue"
          : snapshot.daysUntil <= 30
            ? "Due Soon"
            : "Current",
    };
  });
  const totalAdded = reportRows.reduce((sum, row) => sum + row.added, 0);
  const odsAssemblies = reportRows.filter((row) => row.asset.containsOds).length;
  const riskCount = reportRows.filter((row) => row.daysUntil < 0 || row.exceedsTriggerRate).length;
  const statusCounts = reportRows.reduce(
    (counts, row) => ({
      ...counts,
      [row.status]: (counts[row.status] || 0) + 1,
    }),
    {},
  );
  const statusFilterOptions = [
    { value: "", label: "All", tone: "slate", count: reportRows.length },
    { value: "Trigger Rate Exceeded", label: "Trigger Exceeded", tone: "amber", count: statusCounts["Trigger Rate Exceeded"] || 0 },
    { value: "Overdue", label: "Overdue", tone: "amber", count: statusCounts.Overdue || 0 },
    { value: "Due Soon", label: "Due Soon", tone: "amber", count: statusCounts["Due Soon"] || 0 },
    { value: "Current", label: "Current", tone: "green", count: statusCounts.Current || 0 },
  ];
  const effectiveReportStatusFilter =
    reportStatusFilter && reportRows.some((row) => row.status === reportStatusFilter)
      ? reportStatusFilter
      : "";
  const exportFilters = {
    ...activeFilters,
    ...(effectiveReportStatusFilter ? { status: effectiveReportStatusFilter } : {}),
  };
  const filteredReportRows = effectiveReportStatusFilter
    ? reportRows.filter((row) => row.status === effectiveReportStatusFilter)
    : reportRows;
  const selectedCustomerLabel = customerOptions.find((option) => option.value === filters.customerId)?.label;
  const selectedAssetLabel = filteredBySite.find((asset) => asset.id === filters.assetId)?.name;
  const activeReportFilterChips = [
    filters.customerId && { key: "customer", label: `Customer: ${selectedCustomerLabel || "Selected"}`, onClear: () => updateFilter("customerId", "") },
    filters.siteName && { key: "site", label: `Site: ${filters.siteName}`, onClear: () => updateFilter("siteName", "") },
    filters.assetId && { key: "asset", label: `Plumbing System: ${selectedAssetLabel || "Selected"}`, onClear: () => updateFilter("assetId", "") },
    filters.startDate && { key: "start", label: `From: ${filters.startDate}`, onClear: () => updateFilter("startDate", "") },
    filters.endDate && { key: "end", label: `To: ${filters.endDate}`, onClear: () => updateFilter("endDate", "") },
    leakRateMethod !== "rolling_365" && {
      key: "method",
      label: `Method: ${refrigerantLeakRateMethodLabels[leakRateMethod] || leakRateMethod}`,
      onClear: () => setLeakRateMethod("rolling_365"),
    },
    effectiveReportStatusFilter && { key: "status", label: `Status: ${effectiveReportStatusFilter}`, onClear: () => setReportStatusFilter("") },
  ].filter(Boolean);
  const alerts = buildBackflowAlerts({
    assemblies: visibleAssemblies,
    events,
    customers,
    leakRateMethod,
    limit: 8,
  });
  const runReportAction = async (action, handler) => {
    setReportAction(action);
    try {
      await handler();
    } finally {
      setReportAction("");
    }
  };
  const loadMonthlyRecovery = useCallback(async () => {
    if (!onLoadMonthlyRecovery) return;
    setMonthlyRecoveryLoading(true);
    setMonthlyRecoveryError("");
    try {
      setMonthlyRecovery(await onLoadMonthlyRecovery(monthlyRecoveryMonth));
    } catch (err) {
      setMonthlyRecovery(null);
      setMonthlyRecoveryError(err.message || "Could not load monthly compliance");
    } finally {
      setMonthlyRecoveryLoading(false);
    }
  }, [monthlyRecoveryMonth, onLoadMonthlyRecovery]);
  const runMonthlyRecoveryAction = async (action, handler) => {
    setMonthlyRecoveryAction(action);
    try {
      await handler();
    } finally {
      setMonthlyRecoveryAction("");
    }
  };

  useEffect(() => {
    if (!onLoadMonthlyRecovery) return;
    const frameId = window.requestAnimationFrame(() => {
      loadMonthlyRecovery();
    });

    return () => window.cancelAnimationFrame(frameId);
  }, [loadMonthlyRecovery, onLoadMonthlyRecovery]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-slate-950">Compliance Reports</h2>
          <p className="text-sm text-slate-500">
            Review refrigerant inventory, usage, variance rate, and compliance status.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button
            variant="secondary"
            onClick={() => runReportAction("csv", () => onExportCsv(exportFilters, leakRateMethod))}
            disabled={Boolean(reportAction)}
          >
            <Icon name="bars" size={16} />
            {reportAction === "csv" ? "Exporting" : "CSV"}
          </Button>
          <Button
            variant="secondary"
            onClick={() => runReportAction("pdf", () => onExportPdf(exportFilters, leakRateMethod))}
            disabled={Boolean(reportAction)}
          >
            <Icon name="file" size={16} />
            {reportAction === "pdf" ? "Exporting" : "PDF"}
          </Button>
          <Button
            variant="secondary"
            onClick={() => runReportAction("audit", () => onExportAuditPacket(exportFilters, leakRateMethod))}
            disabled={Boolean(reportAction)}
          >
            <Icon name="file" size={16} />
            {reportAction === "audit" ? "Exporting" : "Audit Packet"}
          </Button>
          <Button variant="secondary" onClick={onRefresh} disabled={loading}>
            <Icon name="clock" size={16} />
            {loading ? "Refreshing" : "Refresh"}
          </Button>
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-4">
        <StatCard
          iconName="gauge"
          label="Assemblies"
          value={reportRows.length}
          helper={`${assemblies.length} total records`}
          tone="slate"
        />
        <StatCard
          iconName="alert"
          label="ODS Assemblies"
          value={odsAssemblies}
          helper="Filtered asset set"
          tone="amber"
        />
        <StatCard
          iconName="bars"
          label="Pounds Added"
          value={`${totalAdded.toFixed(3)} lb`}
          helper="Within selected date range"
          tone="green"
        />
        <StatCard
          iconName="calendar"
          label="Compliance Risks"
          value={riskCount}
          helper="Overdue or federal trigger"
          tone="amber"
        />
      </div>

      <ShellCard className="p-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="max-w-2xl">
            <h3 className="text-sm font-bold text-slate-950">Compliance Basis</h3>
            <p className="mt-1 text-sm leading-6 text-slate-500">
              Federal leak-repair triggers are applied to ODS appliances with a full charge of 50 lb or more. Substitute and non-ODS systems stay in the record set for usage, recovery, service history, and internal review.
            </p>
          </div>
          <div className="grid w-full gap-2 sm:grid-cols-3 lg:w-auto lg:min-w-[42rem]">
            <div className="rounded-2xl border border-amber-100 bg-amber-50 px-4 py-3">
              <div className="text-xs font-bold uppercase tracking-wide text-amber-700">EPA Trigger Scope</div>
              <div className="mt-1 text-sm font-semibold text-slate-950">ODS + 50 lb charge</div>
            </div>
            <div className="rounded-2xl border border-blue-100 bg-blue-50 px-4 py-3">
              <div className="text-xs font-bold uppercase tracking-wide text-blue-700">Leak Rate Default</div>
              <div className="mt-1 text-sm font-semibold text-slate-950">Rolling 365-day average</div>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3">
              <div className="text-xs font-bold uppercase tracking-wide text-slate-500">Tracked Only</div>
              <div className="mt-1 text-sm font-semibold text-slate-950">Below-threshold and non-ODS</div>
            </div>
          </div>
        </div>
      </ShellCard>

      <ResizableSplit
        storageKey="refrigerant-reports-alert-width"
        defaultLeft={72}
        minLeft={55}
        maxLeft={82}
        left={(
          <div className="space-y-6">
            <ShellCard className="p-5">
              <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
                <SettingsField label="Customer">
                  <SettingsSelect
                    value={filters.customerId}
                    onChange={(value) => {
                      updateFilter("customerId", value);
                      updateFilter("siteName", "");
                      updateFilter("assetId", "");
                    }}
                    options={[
                      { value: "", label: "All customers" },
                      ...customerOptions,
                    ]}
                  />
                </SettingsField>
                <SettingsField label="Site">
                  <SettingsSelect
                    value={filters.siteName}
                    onChange={(value) => {
                      updateFilter("siteName", value);
                      updateFilter("assetId", "");
                    }}
                    options={[
                      { value: "", label: "All sites" },
                      ...siteOptions.map((siteName) => ({ value: siteName, label: siteName })),
                    ]}
                  />
                </SettingsField>
                <SettingsField label="Plumbing System">
                  <SettingsSelect
                    value={filters.assetId}
                    onChange={(value) => updateFilter("assetId", value)}
                    options={[
                      { value: "", label: "All plumbing system" },
                      ...filteredBySite.map((asset) => ({ value: asset.id, label: asset.name })),
                    ]}
                  />
                </SettingsField>
                <SettingsField label="Start Date">
                  <SettingsInput
                    type="date"
                    value={filters.startDate}
                    onChange={(value) => updateFilter("startDate", value)}
                  />
                </SettingsField>
                <SettingsField label="End Date">
                  <SettingsInput
                    type="date"
                    value={filters.endDate}
                    onChange={(value) => updateFilter("endDate", value)}
                  />
                </SettingsField>
                <SettingsField label="Leak Rate Method">
                  <SettingsSelect
                    value={leakRateMethod}
                    onChange={setLeakRateMethod}
                    options={Object.entries(refrigerantLeakRateMethodLabels).map(([value, label]) => ({
                      value,
                      label,
                    }))}
                  />
                </SettingsField>
              </div>
              <div className="mt-4 border-t border-slate-100 pt-4">
                <div className="mb-2 flex flex-wrap items-center justify-between gap-3">
                  <div className="text-xs font-bold uppercase tracking-wide text-slate-500">
                    Active Filters
                  </div>
                  {activeReportFilterChips.length > 0 && (
                    <Button variant="secondary" onClick={clearReportFilters}>
                      Clear All Filters
                    </Button>
                  )}
                </div>
                {activeReportFilterChips.length ? (
                  <div className="flex flex-wrap gap-2">
                    {activeReportFilterChips.map((chip) => (
                      <button
                        key={chip.key}
                        type="button"
                        onClick={chip.onClear}
                        className="inline-flex items-center gap-2 rounded-full bg-slate-100 px-3 py-1.5 text-xs font-semibold text-slate-700 ring-1 ring-slate-200 transition hover:bg-slate-200"
                        title="Remove filter"
                      >
                        {chip.label}
                        <Icon name="x" size={12} />
                      </button>
                    ))}
                  </div>
                ) : (
                  <div className="text-sm text-slate-500">No report filters applied.</div>
                )}
              </div>
              <div className="mt-4 flex flex-col items-stretch gap-3 border-t border-slate-100 pt-4 sm:flex-row sm:flex-wrap sm:items-end">
                <SettingsField label="Email Report" span="w-full min-w-0 flex-1 sm:min-w-72">
                  <SettingsInput
                    type="email"
                    value={reportEmail}
                    onChange={setReportEmail}
                    placeholder="recipient@example.com"
                  />
                </SettingsField>
                <Button
                  variant="blue"
                  onClick={() =>
                    runReportAction("email", () => onSendReport(reportEmail.trim(), exportFilters, leakRateMethod))
                  }
                  disabled={Boolean(reportAction) || !reportEmail.trim()}
                >
                  <Icon name="send" size={16} />
                  {reportAction === "email" ? "Sending" : "Send Report"}
                </Button>
                <Button
                  variant="secondary"
                  onClick={() =>
                    runReportAction("audit-email", () =>
                      onSendAuditPacket(reportEmail.trim(), exportFilters, leakRateMethod),
                    )
                  }
                  disabled={Boolean(reportAction) || !reportEmail.trim()}
                >
                  <Icon name="send" size={16} />
                  {reportAction === "audit-email" ? "Sending" : "Send Audit Packet"}
                </Button>
              </div>
            </ShellCard>

            <ShellCard className="overflow-hidden">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 p-5">
                <div>
                  <h3 className="text-sm font-bold text-slate-950">Monthly Recovery</h3>
                  <p className="text-sm text-slate-500">
                    Recovered refrigerant totals grouped by refrigerant type.
                  </p>
                </div>
                <div className="flex w-full min-w-0 flex-col items-stretch gap-2 sm:flex-row sm:flex-wrap sm:items-center sm:justify-end md:w-auto md:flex-nowrap">
                  <Button variant="secondary" onClick={loadMonthlyRecovery} disabled={monthlyRecoveryLoading}>
                    <Icon name="clock" size={16} />
                    {monthlyRecoveryLoading ? "Loading" : "Reload"}
                  </Button>
                  <Button
                    variant="secondary"
                    onClick={() => runMonthlyRecoveryAction("csv", () => onExportMonthlyRecoveryCsv(monthlyRecoveryMonth))}
                    disabled={Boolean(monthlyRecoveryAction)}
                  >
                    <Icon name="bars" size={16} />
                    {monthlyRecoveryAction === "csv" ? "Exporting" : "CSV"}
                  </Button>
                  <Button
                    variant="secondary"
                    onClick={() => runMonthlyRecoveryAction("pdf", () => onExportMonthlyRecoveryPdf(monthlyRecoveryMonth))}
                    disabled={Boolean(monthlyRecoveryAction)}
                  >
                    <Icon name="file" size={16} />
                    {monthlyRecoveryAction === "pdf" ? "Exporting" : "PDF"}
                  </Button>
                  <div className="w-full min-w-0 sm:w-56 sm:shrink-0">
                    <SettingsInput
                      type="month"
                      value={monthlyRecoveryMonth}
                      onChange={setMonthlyRecoveryMonth}
                    />
                  </div>
                </div>
              </div>
              <div className="grid gap-4 p-5 md:grid-cols-3">
                <StatCard
                  iconName="gauge"
                  label="Recovered"
                  value={`${Number(monthlyRecovery?.totals?.poundsRecovered || 0).toFixed(3)} lb`}
                  helper={monthlyRecovery?.month || monthlyRecoveryMonth}
                  tone="green"
                />
                <StatCard
                  iconName="calendar"
                  label="Recovery Events"
                  value={monthlyRecovery?.totals?.eventCount || 0}
                  helper="Recorded in selected month"
                  tone="slate"
                />
                <StatCard
                  iconName="bars"
                  label="Backflows"
                  value={monthlyRecovery?.totals?.refrigerantTypes || 0}
                  helper="Types recovered"
                  tone="slate"
                />
              </div>
              {monthlyRecoveryError && (
                <div className="px-5 pb-5 text-sm font-semibold text-amber-700">
                  {monthlyRecoveryError}
                </div>
              )}
              <div className="flex flex-col items-stretch gap-3 border-t border-slate-100 px-5 py-4 sm:flex-row sm:flex-wrap sm:items-end">
                <SettingsField label="Email Monthly Report" span="w-full min-w-0 flex-1 sm:min-w-72">
                  <SettingsInput
                    type="email"
                    value={monthlyRecoveryEmail}
                    onChange={setMonthlyRecoveryEmail}
                    placeholder="recipient@example.com"
                  />
                </SettingsField>
                <Button
                  variant="blue"
                  onClick={() =>
                    runMonthlyRecoveryAction("email", () =>
                      onSendMonthlyRecovery(monthlyRecoveryEmail.trim(), monthlyRecoveryMonth),
                    )
                  }
                  disabled={Boolean(monthlyRecoveryAction) || !monthlyRecoveryEmail.trim()}
                >
                  <Icon name="send" size={16} />
                  {monthlyRecoveryAction === "email" ? "Sending" : "Send Monthly"}
                </Button>
              </div>
              <div className="overflow-x-auto border-t border-slate-100">
                <table className="min-w-full text-left text-sm">
                  <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                    <tr>
                      <th className="p-4 font-bold">Backflow</th>
                      <th className="p-4 font-bold">Recovered</th>
                      <th className="p-4 font-bold">Events</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {(monthlyRecovery?.byBackflow || []).map((row) => (
                      <tr key={row.refrigerantType}>
                        <td className="p-4 font-semibold text-slate-950">{row.refrigerantType}</td>
                        <td className="p-4 text-slate-600">{Number(row.poundsRecovered || 0).toFixed(3)} lb</td>
                        <td className="p-4 text-slate-600">{row.eventCount}</td>
                      </tr>
                    ))}
                    {!monthlyRecoveryLoading && !(monthlyRecovery?.byBackflow || []).length && (
                      <tr>
                        <td colSpan={3} className="p-6 text-center text-sm text-slate-500">
                          No recovery events.
                        </td>
                      </tr>
                    )}
                    {monthlyRecoveryLoading && (
                      <tr>
                        <td colSpan={3} className="p-6 text-center text-sm text-slate-500">
                          Loading monthly compliance...
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </ShellCard>

            <ShellCard className="overflow-hidden">
              <div className="space-y-4 border-b border-slate-100 p-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3 className="text-sm font-bold text-slate-950">Compliance Report</h3>
                    <p className="text-sm text-slate-500">
                      Filter by compliance status and scan high-risk plumbing system first.
                    </p>
                  </div>
                  <Badge tone="slate">
                    {filteredReportRows.length} shown
                  </Badge>
                </div>
                <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-5">
                  {statusFilterOptions.map((option) => (
                    <button
                      key={option.value || "all"}
                      type="button"
                      onClick={() => setReportStatusFilter(option.value)}
                      className={classNames(
                        "rounded-2xl border px-3 py-2 text-left transition",
                        effectiveReportStatusFilter === option.value
                          ? "border-blue-300 bg-blue-50 ring-4 ring-blue-50"
                          : "border-slate-200 bg-white hover:bg-slate-50",
                      )}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold uppercase tracking-wide text-slate-500">
                          {option.label}
                        </span>
                        <Badge tone={option.tone}>{option.count}</Badge>
                      </div>
                    </button>
                  ))}
                </div>
              </div>
              <div className="max-h-[720px] overflow-auto">
                <table className="min-w-full text-left text-sm">
                  <thead className="sticky top-0 z-10 bg-slate-50 text-xs uppercase text-slate-500 shadow-sm">
                    <tr>
                      <th className="p-4 font-bold">Asset</th>
                      <th className="p-4 font-bold">Customer / Site</th>
                      <th className="p-4 font-bold">Backflow</th>
                      <th className="p-4 font-bold">Charge</th>
                      <th className="p-4 font-bold">Added</th>
                      <th className="p-4 font-bold">Recovered</th>
                      <th className="p-4 font-bold">Leak Rate</th>
                      <th className="p-4 font-bold">Trigger</th>
                      <th className="p-4 font-bold">Rule Basis</th>
                      <th className="p-4 font-bold">Last Inspection</th>
                      <th className="p-4 font-bold">Next Review</th>
                      <th className="p-4 font-bold">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredReportRows.map((row) => (
                      <tr
                        key={row.asset.id}
                        className={classNames(
                          "cursor-pointer align-top transition hover:bg-slate-50",
                          (row.status === "Trigger Rate Exceeded" || row.status === "Overdue") && "bg-amber-50/40",
                          row.status === "Due Soon" && "bg-amber-50/40",
                        )}
                        onClick={() => onEditAsset?.(row.asset)}
                      >
                        <td className="p-4">
                          <div className="font-semibold text-slate-950">{row.asset.name}</div>
                          <div className="text-xs text-slate-500">{row.asset.equipmentType}</div>
                        </td>
                        <td className="p-4 text-slate-600">
                          <div>{refrigerantCustomerName(row.asset, customers)}</div>
                          <div className="text-xs text-slate-400">{refrigerantSiteName(row.asset)}</div>
                        </td>
                        <td className="p-4 text-slate-600">{row.asset.refrigerantType}</td>
                        <td className="p-4 text-slate-600">
                          {Number(row.asset.fullChargeLbs || 0).toFixed(3)} lb
                        </td>
                        <td className="p-4 text-slate-600">{row.added.toFixed(3)} lb</td>
                        <td className="p-4 text-slate-600">{row.recovered.toFixed(3)} lb</td>
                        <td className="p-4 font-semibold text-slate-700">{row.leakRate.toFixed(2)}%</td>
                        <td className="p-4 text-slate-600">
                          <div>{row.triggerRate}%</div>
                          <div className="mt-1 text-xs font-semibold text-slate-400">
                            {row.triggerRateApplies ? "Applies" : "Tracked only"}
                          </div>
                        </td>
                        <td className="p-4 text-slate-600">
                          <div className="max-w-[14rem] text-xs font-semibold leading-5 text-slate-500">
                            {row.ruleBasis}
                          </div>
                        </td>
                        <td className="p-4 text-slate-600">
                          {row.lastInspection ? calendarDateValue(row.lastInspection.eventDate) : "-"}
                        </td>
                        <td className="p-4 text-slate-600">{row.dueDate}</td>
                        <td className="p-4">
                          <Badge tone={row.status === "Overdue" || row.status === "Trigger Rate Exceeded" ? "amber" : row.status === "Due Soon" ? "amber" : "green"}>
                            {row.status}
                          </Badge>
                        </td>
                      </tr>
                    ))}
                    {!filteredReportRows.length && (
                      <tr>
                        <td colSpan={12} className="px-4 py-8 text-center text-sm text-slate-500">
                          {loading ? "Loading backflow reports..." : "No matching assemblies."}
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </ShellCard>
          </div>
        )}
        right={(
          <BackflowAlertsPanel
            title="Report Alerts"
            alerts={alerts}
            emptyText="No report alerts."
            compact
            technicians={technicians}
            onEditAsset={onEditAsset}
            onRecordEvent={onRecordEvent}
            onEditEvent={onEditEvent}
            onViewEvent={onViewEvent}
            onDownloadAuditPacket={onDownloadAuditPacket}
            onEditTechnician={onEditTechnician}
          />
        )}
      />

      <ShellCard className="overflow-hidden">
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 p-5">
          <div>
            <h3 className="text-sm font-bold text-slate-950">Audit Log</h3>
            <p className="text-sm text-slate-500">
              Recent refrigerant record changes for chain-of-custody review.
            </p>
          </div>
          <Badge tone="slate">
            {auditLogLoading ? "Loading" : `${auditLog.length} recent`}
          </Badge>
        </div>
        <div className="divide-y divide-slate-100">
          {auditLog.map((item) => {
            const changed = refrigerantAuditChangedFields(item);
            const metadataSummary = refrigerantAuditMetadataSummary(item);
            return (
              <div key={item.id} className="grid gap-3 p-4 md:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)_auto] md:items-center">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge tone={item.action === "delete" ? "amber" : item.action === "create" ? "green" : "slate"}>
                      {refrigerantAuditActionLabel(item.action)}
                    </Badge>
                    <span className="text-sm font-bold text-slate-950">
                      {refrigerantAuditResourceLabel(item.resourceType)}
                    </span>
                  </div>
                  <p className="mt-1 truncate text-xs font-semibold text-slate-400">
                    {item.resourceId || "No resource id"}
                  </p>
                </div>
                <div className="min-w-0 text-sm text-slate-600">
                  <div className="font-semibold text-slate-700">
                    {refrigerantAuditActorName(item.performedByUser)}
                  </div>
                  <div className="mt-1 text-xs font-semibold text-slate-400">
                    {changed ? `Changed: ${changed}` : metadataSummary || "Snapshot recorded"}
                  </div>
                </div>
                <div className="text-left text-xs font-semibold text-slate-500 md:text-right">
                  {displayDateTimeValue(item.createdAt)}
                </div>
              </div>
            );
          })}
          {!auditLog.length && (
            <div className="px-5 py-8 text-center text-sm text-slate-500">
              {auditLogLoading ? "Loading refrigerant audit log..." : "No audit activity yet."}
            </div>
          )}
        </div>
      </ShellCard>
    </div>
  );
}


export { BackflowUsageView, BackflowCalendarView, BackflowReportsView };
