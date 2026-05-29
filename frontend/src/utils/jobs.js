import { scheduledDateValue } from "./dates";

export const scheduleStartValue = (job) => scheduledDateValue(job?.scheduledStart);

export const scheduleEndValue = (job) =>
  scheduledDateValue(job?.scheduledEnd) || scheduleStartValue(job);

export const formatScheduleRange = (job) => {
  const start = scheduleStartValue(job);
  const end = scheduleEndValue(job);
  if (!start) return "Unscheduled";
  if (!end || end === start) return start;
  return `${start} to ${end}`;
};

export const jobOverlapsDate = (job, dateValue) => {
  const start = scheduleStartValue(job);
  const end = scheduleEndValue(job);
  return Boolean(start && dateValue >= start && dateValue <= end);
};

export const jobOverlapsRange = (job, startValue, endValue) => {
  const start = scheduleStartValue(job);
  const end = scheduleEndValue(job);
  return Boolean(start && end && start <= endValue && end >= startValue);
};
