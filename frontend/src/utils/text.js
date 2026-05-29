export const normalizeText = (value) => String(value || "").trim().toLowerCase();

export const uniqueSortedValues = (items, key) =>
  [...new Set(items.map((item) => String(item?.[key] || "").trim()).filter(Boolean))].sort((a, b) =>
    a.localeCompare(b),
  );
