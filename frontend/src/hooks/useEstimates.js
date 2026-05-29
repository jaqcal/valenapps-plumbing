import { useCallback, useEffect, useState } from "react";
import { getEstimates } from "../api/api";
import { estimateUiRecord } from "../utils/estimates";

export function useEstimates({
  active,
  checkingAuth,
  setToast,
  token,
  user,
}) {
  const [estimates, setEstimates] = useState([]);

  const mapEstimate = useCallback(
    (estimate) => estimateUiRecord(estimate),
    [],
  );

  const hydrateEstimates = useCallback((items = []) => {
    setEstimates(items.map((estimate) => estimateUiRecord(estimate)));
  }, []);

  const resetEstimates = useCallback(() => {
    setEstimates([]);
  }, []);

  const refreshEstimates = useCallback(async (options = {}) => {
    if (!user?.companyId) return;

    try {
      const estimateData = await getEstimates();
      hydrateEstimates(estimateData.items || []);
    } catch (err) {
      console.error(err);
      if (!options.quiet) {
        setToast(err.message || "Could not refresh estimates");
      }
    }
  }, [hydrateEstimates, setToast, user]);

  useEffect(() => {
    if (!token || checkingAuth || !user || active !== "Estimates") return;
    if (!["ADMIN", "SERVICE_MANAGER", "BOOKKEEPER"].includes(user.role)) return;

    const frameId = window.requestAnimationFrame(() => {
      refreshEstimates();
    });

    return () => window.cancelAnimationFrame(frameId);
  }, [active, checkingAuth, refreshEstimates, token, user]);

  useEffect(() => {
    if (!token || checkingAuth || !user) return;
    if (!["Dashboard", "Estimates"].includes(active)) return;
    if (!["ADMIN", "SERVICE_MANAGER", "BOOKKEEPER"].includes(user.role)) return;

    const timer = setInterval(() => {
      if (document.visibilityState !== "visible") return;
      refreshEstimates({ quiet: true });
    }, 30000);

    return () => clearInterval(timer);
  }, [active, checkingAuth, refreshEstimates, token, user]);

  return {
    estimates,
    hydrateEstimates,
    mapEstimate,
    refreshEstimates,
    resetEstimates,
    setEstimates,
  };
}
