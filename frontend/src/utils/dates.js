export const localDateValue = (date = new Date()) => {
  const local = new Date(date);
  local.setMinutes(local.getMinutes() - local.getTimezoneOffset());
  return local.toISOString().slice(0, 10);
};

export const addMonthsDateValue = (months) => {
  const date = new Date();
  date.setMonth(date.getMonth() + months);
  return localDateValue(date);
};

export const scheduledDateValue = (value) => {
  if (!value) return "";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "" : localDateValue(date);
};

export const calendarDateValue = (value) => {
  if (!value) return "";
  const dateOnly = typeof value === "string" ? value.match(/^(\d{4}-\d{2}-\d{2})/)?.[1] : "";
  return dateOnly || scheduledDateValue(value);
};

export const calendarDateFromValue = (value) => {
  const dateValue = calendarDateValue(value);
  if (!dateValue) return null;
  const [year, month, day] = dateValue.split("-").map(Number);
  const date = new Date(year, month - 1, day);
  return Number.isNaN(date.getTime()) ? null : date;
};

export const calendarTimeValue = (value) => calendarDateFromValue(value)?.getTime() || 0;
