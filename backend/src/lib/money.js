function moneyNumber(value) {
  const numericValue = Number(
    String(value ?? '')
      .replace(/,/g, '')
      .replace(/[^0-9.-]/g, ''),
  );

  return Number.isFinite(numericValue) ? numericValue : 0;
}

function amountCentsFromValue(value) {
  return Math.max(0, Math.round(moneyNumber(value) * 100));
}

function amountNumberFromInvoice(invoice) {
  if (Number.isInteger(invoice?.amountCents)) {
    return Math.max(0, invoice.amountCents / 100);
  }

  return Math.max(0, moneyNumber(invoice?.value));
}

function amountDisplayFromInvoice(invoice) {
  return `$${amountNumberFromInvoice(invoice).toFixed(2)}`;
}

module.exports = {
  amountCentsFromValue,
  amountDisplayFromInvoice,
  amountNumberFromInvoice,
  moneyNumber,
};
