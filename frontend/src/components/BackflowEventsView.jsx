import Button from "./ui/Button";
import Icon from "./ui/Icon";
import Badge from "./ui/Badge";
import { classNames } from "./ui/classNames";
import ShellCard from "./ui/ShellCard";
import { calendarDateValue } from "../utils/dates";
import { refrigerantEventTypeLabels } from "../utils/refrigerant";

export default function BackflowEventsView({
  events,
  assemblies,
  onRecordEvent,
  onEditEvent,
  onViewEvent,
  canManageEvents,
}) {
  const canOpenEvent = Boolean(onViewEvent || (canManageEvents && onEditEvent));
  const openEvent = (event) => {
    if (onViewEvent) {
      onViewEvent(event);
      return;
    }
    if (canManageEvents) {
      onEditEvent?.(event);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
        <div>
          <h2 className="text-lg font-bold text-slate-950">Record Event</h2>
          <p className="text-sm text-slate-500">
            Log additions, recovery, inspections, repairs, and verification results.
          </p>
        </div>
        <Button variant="blue" onClick={onRecordEvent} className="w-full sm:w-auto">
          <Icon name="plus" size={16} />
          New Event
        </Button>
      </div>
      <ShellCard className="overflow-hidden">
        <div className="border-b border-slate-100 p-5">
          <h3 className="text-sm font-bold text-slate-950">Recent Backflow Events</h3>
        </div>
        <div className="grid gap-3 p-4 sm:hidden">
          {events.map((event) => {
            const asset = event.asset || assemblies.find((item) => item.id === event.assetId);
            const eventLabel = refrigerantEventTypeLabels[event.eventType] || event.eventType;
            return (
              <button
                key={event.id}
                type="button"
                className={classNames(
                  "rounded-xl border border-slate-200 bg-white p-4 text-left transition",
                  canOpenEvent && "hover:border-slate-300 hover:bg-slate-50",
                )}
                onClick={() => canOpenEvent && openEvent(event)}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-slate-950">{asset?.name || "Unknown asset"}</p>
                    <p className="mt-1 text-xs font-semibold uppercase tracking-wide text-slate-500">
                      {eventLabel}
                    </p>
                  </div>
                  <Badge tone="slate">{calendarDateValue(event.eventDate)}</Badge>
                </div>
                <div className="mt-4 grid grid-cols-2 gap-2 text-sm">
                  <div className="rounded-xl bg-slate-50 p-3">
                    <p className="text-xs font-bold uppercase text-slate-500">Added</p>
                    <p className="mt-1 font-bold text-slate-950">
                      {Number(event.poundsAdded || 0).toFixed(3)} lb
                    </p>
                  </div>
                  <div className="rounded-xl bg-slate-50 p-3">
                    <p className="text-xs font-bold uppercase text-slate-500">Recovered</p>
                    <p className="mt-1 font-bold text-slate-950">
                      {Number(event.poundsRecovered || 0).toFixed(3)} lb
                    </p>
                  </div>
                </div>
                {event.notes && <p className="mt-3 text-sm text-slate-500">{event.notes}</p>}
              </button>
            );
          })}
          {!events.length && (
            <div className="rounded-xl border border-slate-100 bg-slate-50/60 px-4 py-6 text-center text-sm text-slate-500">
              No events yet.
            </div>
          )}
        </div>
        <div className="hidden overflow-x-auto sm:block">
          <table className="min-w-full text-left text-sm">
            <thead className="bg-slate-50 text-xs uppercase text-slate-500">
              <tr>
                <th className="p-4 font-bold">Date</th>
                <th className="p-4 font-bold">Plumbing System</th>
                <th className="p-4 font-bold">Event</th>
                <th className="p-4 font-bold">Added</th>
                <th className="p-4 font-bold">Recovered</th>
                <th className="p-4 font-bold">Notes</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {events.map((event) => {
                const asset = event.asset || assemblies.find((item) => item.id === event.assetId);
                return (
                  <tr
                    key={event.id}
                    className={classNames(
                      canOpenEvent && "cursor-pointer transition hover:bg-slate-50",
                    )}
                    onClick={() => canOpenEvent && openEvent(event)}
                  >
                    <td className="p-4 text-slate-600">{calendarDateValue(event.eventDate)}</td>
                    <td className="p-4 font-semibold text-slate-950">{asset?.name || "Unknown asset"}</td>
                    <td className="p-4 text-slate-600">
                      {refrigerantEventTypeLabels[event.eventType] || event.eventType}
                    </td>
                    <td className="p-4 text-slate-600">{Number(event.poundsAdded || 0).toFixed(3)} lb</td>
                    <td className="p-4 text-slate-600">{Number(event.poundsRecovered || 0).toFixed(3)} lb</td>
                    <td className="p-4 text-slate-500">{event.notes || "-"}</td>
                  </tr>
                );
              })}
              {!events.length && (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-sm text-slate-500">
                    No events yet.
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
