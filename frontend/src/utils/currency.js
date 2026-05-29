function parseCurrency(value) {
  const numericValue = Number(
    String(value ?? "")
      .replace(/,/g, "")
      .replace(/[^0-9.-]/g, ""),
  );

  if (!Number.isFinite(numericValue)) {
    return null;
  }

  return numericValue;
}

export function formatCurrency(value) {
  const numericValue = parseCurrency(value);

  if (numericValue === null) {
    return "";
  }

  return `$${numericValue.toFixed(2)}`;
}

export function currencyNumber(value) {
  return parseCurrency(value) ?? 0;
}

export function normalizeCurrencyValue(value) {
  const numericValue = parseCurrency(value);

  if (numericValue === null) {
    return "";
  }

  return numericValue.toFixed(2);
}
