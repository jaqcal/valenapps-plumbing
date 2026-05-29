const readEnv = (key, fallback) => {
  const value = import.meta.env[key];
  return typeof value === "string" && value.trim() ? value.trim() : fallback;
};

const readBooleanEnv = (key, fallback = false) => {
  const value = import.meta.env[key];
  if (typeof value !== "string" || !value.trim()) return fallback;
  return ["1", "true", "yes", "on"].includes(value.trim().toLowerCase());
};

export const industryConfig = {
  industryKey: readEnv("VITE_INDUSTRY_KEY", "plumbing"),
  appName: readEnv("VITE_APP_NAME", "Valen Apps Plumbing"),
  appDescription: readEnv("VITE_APP_DESCRIPTION", "Plumbing Service Operations Platform"),
  loginSummary: readEnv(
    "VITE_LOGIN_SUMMARY",
    "A plumbing operations platform for dispatching service calls, tracking technician closeouts, managing customer history, estimates, invoices, and compliance records",
  ),
  corePlanDescription: readEnv("VITE_CORE_PLAN_DESCRIPTION", "Core plumbing operations"),
  customerLabel: readEnv("VITE_CUSTOMER_LABEL", "Customer"),
  customerLabelPlural: readEnv("VITE_CUSTOMER_LABEL_PLURAL", "Customers"),
  jobLabel: readEnv("VITE_JOB_LABEL", "Job"),
  jobLabelPlural: readEnv("VITE_JOB_LABEL_PLURAL", "Jobs"),
  technicianLabel: readEnv("VITE_TECHNICIAN_LABEL", "Technician"),
  technicianLabelPlural: readEnv("VITE_TECHNICIAN_LABEL_PLURAL", "Technicians"),
  estimateDefaultName: readEnv("VITE_ESTIMATE_DEFAULT_NAME", "Plumbing Estimate"),
  showQuickBooksModule: readBooleanEnv("VITE_SHOW_QUICKBOOKS_MODULE"),
  showBackflowModule: readBooleanEnv("VITE_SHOW_BACKFLOW_MODULE", true),
  showTechnicianCertification: readBooleanEnv("VITE_SHOW_TECHNICIAN_CERTIFICATION"),
  certificationSectionLabel: readEnv("VITE_CERTIFICATION_SECTION_LABEL", "License & Certification"),
  certificationTypeLabel: readEnv("VITE_CERTIFICATION_TYPE_LABEL", "License or Certification Type"),
  certificationNumberLabel: readEnv("VITE_CERTIFICATION_NUMBER_LABEL", "License or Certification Number"),
  certificationExpirationLabel: readEnv("VITE_CERTIFICATION_EXPIRATION_LABEL", "Expiration Date"),
  certificationDocumentLabel: readEnv("VITE_CERTIFICATION_DOCUMENT_LABEL", "License or Certification Document"),
};
