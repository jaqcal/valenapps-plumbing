import { useCallback, useEffect, useState } from "react";
import { getInvoices } from "../api/api";
import { invoiceUiRecord } from "../utils/invoices";

export function useInvoices({
  active,
  checkingAuth,
  setToast,
  token,
  user,
}) {
  const [invoices, setInvoices] = useState([]);

  const mapInvoice = useCallback(
    (invoice) => invoiceUiRecord(invoice),
    [],
  );

  const hydrateInvoices = useCallback((items = []) => {
    setInvoices(items.map((invoice) => invoiceUiRecord(invoice)));
  }, []);

  const resetInvoices = useCallback(() => {
    setInvoices([]);
  }, []);

  const refreshInvoices = useCallback(async (options = {}) => {
    if (!user?.companyId) return;

    try {
      const invoiceData = await getInvoices();
      hydrateInvoices(invoiceData.items || []);
    } catch (err) {
      console.error(err);
      if (!options.quiet) {
        setToast(err.message || "Could not refresh invoices");
      }
    }
  }, [hydrateInvoices, setToast, user]);

  useEffect(() => {
    if (!token || checkingAuth || !user || active !== "Invoices") return;
    if (!["ADMIN", "SERVICE_MANAGER", "BOOKKEEPER"].includes(user.role)) return;

    const frameId = window.requestAnimationFrame(() => {
      refreshInvoices();
    });

    return () => window.cancelAnimationFrame(frameId);
  }, [active, checkingAuth, refreshInvoices, token, user]);

  useEffect(() => {
    if (!token || checkingAuth || !user) return;
    if (!["Dashboard", "Invoices"].includes(active)) return;
    if (!["ADMIN", "SERVICE_MANAGER", "BOOKKEEPER"].includes(user.role)) return;

    const timer = setInterval(() => {
      if (document.visibilityState !== "visible") return;
      refreshInvoices({ quiet: true });
    }, 30000);

    return () => clearInterval(timer);
  }, [active, checkingAuth, refreshInvoices, token, user]);

  return {
    hydrateInvoices,
    invoices,
    mapInvoice,
    refreshInvoices,
    resetInvoices,
    setInvoices,
  };
}
