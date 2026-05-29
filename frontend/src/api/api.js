import { industryConfig } from "../config/industry";

const API_BASE = import.meta.env.VITE_API_BASE_URL;

const industryLabel = (label) => label.toLowerCase();

function requiredApiBase() {
  if (!API_BASE) {
    throw new Error("VITE_API_BASE_URL is required.");
  }

  return API_BASE;
}

const AUTH_ACTION_HEADER = "x-valen-auth-action";
const ACCESS_TOKEN_STORAGE_KEY = import.meta.env.VITE_ACCESS_TOKEN_STORAGE_KEY || "plumbing_access_token";

function storedAccessToken() {
  try {
    return sessionStorage.getItem(ACCESS_TOKEN_STORAGE_KEY) || "";
  } catch {
    return "";
  }
}

let accessToken = storedAccessToken();

export function getAuthToken() {
  return accessToken || storedAccessToken();
}

export function setAuthToken(token) {
  accessToken = token || "";
  try {
    if (accessToken) {
      sessionStorage.setItem(ACCESS_TOKEN_STORAGE_KEY, accessToken);
    } else {
      sessionStorage.removeItem(ACCESS_TOKEN_STORAGE_KEY);
    }
  } catch {
    // Session storage can be unavailable in restricted browser modes.
  }
}

export function clearAuthToken() {
  accessToken = "";
  try {
    sessionStorage.removeItem(ACCESS_TOKEN_STORAGE_KEY);
  } catch {
    // Session storage can be unavailable in restricted browser modes.
  }
}

async function authFetch(path, options = {}, retry = true) {
  const token = getAuthToken();
  const headers = {
    ...(options.body ? { "Content-Type": "application/json" } : {}),
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...(options.headers || {}),
  };

  const response = await fetch(`${requiredApiBase()}${path}`, {
    ...options,
    headers,
    credentials: "include",
  });

  if (response.status === 401 && retry) {
    const refreshed = await refreshSessionApi();
    if (refreshed) {
      return authFetch(path, options, false);
    }
  }

  return response;
}

export async function login(email, password, rememberMe = false, twoFactorCode = "") {
  const response = await fetch(`${requiredApiBase()}/api/auth/login`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    credentials: "include",
    body: JSON.stringify({ email, password, rememberMe, twoFactorCode }),
  });

  if (!response.ok) {
    const data = await response.json().catch(() => ({}));
    if (data.twoFactorRequired) {
      const error = new Error(data.error || "Authentication code required");
      error.code = "TWO_FACTOR_REQUIRED";
      error.twoFactorRequired = true;
      throw error;
    }
    const error = new Error(data.error || "Login failed");
    Object.assign(error, data);
    throw error;
  }

  const data = await response.json();
  setAuthToken(data.token);
  return data.token;
}

export async function refreshSessionApi() {
  let response;

  try {
    response = await fetch(`${requiredApiBase()}/api/auth/refresh`, {
      method: "POST",
      headers: {
        [AUTH_ACTION_HEADER]: "refresh",
      },
      credentials: "include",
    });
  } catch {
    clearAuthToken();
    return null;
  }

  if (!response.ok) {
    clearAuthToken();
    return null;
  }

  const data = await response.json();
  setAuthToken(data.token);
  return data;
}

export async function logoutApi() {
  await fetch(`${requiredApiBase()}/api/auth/logout`, {
    method: "POST",
    headers: {
      [AUTH_ACTION_HEADER]: "logout",
    },
    credentials: "include",
  }).catch(() => null);
  clearAuthToken();
}

export async function register(email, password, firstName, lastName, companyName, inviteToken = "", billingPlan = "basic") {
  const response = await fetch(`${requiredApiBase()}/api/auth/register`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    credentials: "include",
    body: JSON.stringify({ email, password, firstName, lastName, companyName, inviteToken, billingPlan }),
  });

  if (!response.ok) {
    const data = await response.json().catch(() => ({}));
    throw new Error(data.error || "Registration failed");
  }

  return response.json();
}

export async function getCustomers() {
  const response = await authFetch("/api/customers");

  if (!response.ok) {
    throw new Error(`Failed to fetch ${industryLabel(industryConfig.customerLabelPlural)}`);
  }

  return response.json();
}

export async function createCustomerApi(customer) {
  const response = await authFetch("/api/customers", {
    method: "POST",
    body: JSON.stringify(customer),
  });

  if (!response.ok) {
    throw new Error(`Failed to create ${industryLabel(industryConfig.customerLabel)}`);
  }

  return response.json();
}

export async function updateCustomerApi(id, customer) {
  const response = await authFetch(`/api/customers/${id}`, {
    method: "PATCH",
    body: JSON.stringify(customer),
  });

  if (!response.ok) {
    throw new Error(`Failed to update ${industryLabel(industryConfig.customerLabel)}`);
  }

  return response.json();
}

export async function deleteCustomerApi(id) {
  const response = await authFetch(`/api/customers/${id}`, {
    method: "DELETE",
  });

  if (!response.ok) {
    throw new Error(`Failed to delete ${industryLabel(industryConfig.customerLabel)}`);
  }

  return response.json();
}

export async function getTwoFactorStatusApi() {
  const response = await authFetch("/api/auth/2fa");

  if (!response.ok) {
    const data = await response.json().catch(() => ({}));
    throw new Error(data.error || "Failed to load two-factor settings");
  }

  return response.json();
}

export async function startTwoFactorSetupApi() {
  const response = await authFetch("/api/auth/2fa/setup", {
    method: "POST",
  });

  if (!response.ok) {
    const data = await response.json().catch(() => ({}));
    throw new Error(data.error || "Failed to start two-factor setup");
  }

  return response.json();
}

export async function enableTwoFactorApi(code) {
  const response = await authFetch("/api/auth/2fa/enable", {
    method: "POST",
    body: JSON.stringify({ code }),
  });

  if (!response.ok) {
    const data = await response.json().catch(() => ({}));
    throw new Error(data.error || "Failed to enable two-factor authentication");
  }

  return response.json();
}

export async function disableTwoFactorApi(password, code) {
  const response = await authFetch("/api/auth/2fa/disable", {
    method: "POST",
    body: JSON.stringify({ password, code }),
  });

  if (!response.ok) {
    const data = await response.json().catch(() => ({}));
    throw new Error(data.error || "Failed to disable two-factor authentication");
  }

  return response.json();
}

export async function previewQuickBooksCustomerImportApi() {
  const response = await authFetch("/api/quickbooks/customers/import-preview");
  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    throw new Error(data.error || "Failed to preview QuickBooks customers");
  }

  return data;
}

export async function importQuickBooksCustomersApi(quickBooksCustomerIds = []) {
  const response = await authFetch("/api/quickbooks/customers/import", {
    method: "POST",
    body: JSON.stringify({ quickBooksCustomerIds }),
  });
  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    throw new Error(data.error || "Failed to import QuickBooks customers");
  }

  return data;
}

export async function previewQuickBooksInvoiceImportApi() {
  const response = await authFetch("/api/quickbooks/invoices/import-preview");
  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    throw new Error(data.error || "Failed to preview QuickBooks invoices");
  }

  return data;
}

export async function importQuickBooksInvoicesApi(quickBooksInvoiceIds = []) {
  const response = await authFetch("/api/quickbooks/invoices/import", {
    method: "POST",
    body: JSON.stringify({ quickBooksInvoiceIds }),
  });
  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    throw new Error(data.error || "Failed to import QuickBooks invoices");
  }

  return data;
}

export async function getJobs() {
  const response = await authFetch("/api/jobs?limit=100");

  if (!response.ok) {
    throw new Error(`Failed to fetch ${industryLabel(industryConfig.jobLabelPlural)}`);
  }

  return response.json();
}

export async function getTechniciansApi() {
  const response = await authFetch("/api/technicians");

  if (!response.ok) {
    throw new Error(`Failed to fetch ${industryLabel(industryConfig.technicianLabelPlural)}`);
  }

  return response.json();
}

export async function createTechnicianApi(technician) {
  const response = await authFetch("/api/technicians", {
    method: "POST",
    body: JSON.stringify(technician),
  });

  if (!response.ok) {
    throw new Error(`Failed to create ${industryLabel(industryConfig.technicianLabel)}`);
  }

  return response.json();
}

export async function updateTechnicianApi(id, technician) {
  const response = await authFetch(`/api/technicians/${id}`, {
    method: "PATCH",
    body: JSON.stringify(technician),
  });

  if (!response.ok) {
    throw new Error(`Failed to update ${industryLabel(industryConfig.technicianLabel)}`);
  }

  return response.json();
}

export async function getTechnicianCertificationUploadUrlApi(id, document) {
  const response = await authFetch(`/api/technicians/${id}/certification-document/upload-url`, {
    method: "POST",
    body: JSON.stringify(document),
  });
  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    throw new Error(data.error || "Failed to prepare certification document upload");
  }

  return data;
}

export async function getTechnicianCertificationDownloadUrlApi(id) {
  const response = await authFetch(`/api/technicians/${id}/certification-document/download-url`, {
    method: "POST",
  });
  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    throw new Error(data.error || "Failed to open certification document");
  }

  return data;
}

export async function deleteTechnicianApi(id) {
  const response = await authFetch(`/api/technicians/${id}`, {
    method: "DELETE",
  });

  if (!response.ok) {
    const data = await response.json().catch(() => ({}));
    throw new Error(data.error || `Failed to delete ${industryLabel(industryConfig.technicianLabel)}`);
  }

  return response.json();
}

export async function getBackflowAssembliesApi() {
  const response = await authFetch("/api/refrigerants/assets");
  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    throw new Error(data.error || "Failed to fetch backflow assemblies");
  }

  return data;
}

export async function createBackflowAssetApi(asset) {
  const response = await authFetch("/api/refrigerants/assets", {
    method: "POST",
    body: JSON.stringify(asset),
  });
  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    throw new Error(data.error || "Failed to create backflow assembly");
  }

  return data;
}

export async function updateBackflowAssetApi(id, asset) {
  const response = await authFetch(`/api/refrigerants/assets/${id}`, {
    method: "PATCH",
    body: JSON.stringify(asset),
  });
  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    throw new Error(data.error || "Failed to update backflow assembly");
  }

  return data;
}

export async function deleteBackflowAssetApi(id) {
  const response = await authFetch(`/api/refrigerants/assets/${id}`, {
    method: "DELETE",
  });
  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    throw new Error(data.error || "Failed to delete backflow assembly");
  }

  return data;
}

export async function getBackflowCylindersApi(params = {}) {
  const query = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined && value !== null && String(value).trim()) {
      query.set(key, value);
    }
  });
  const suffix = query.toString() ? `?${query}` : "";
  const response = await authFetch(`/api/refrigerants/cylinders${suffix}`);
  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    throw new Error(data.error || "Failed to fetch test kits");
  }

  return data;
}

export async function createBackflowCylinderApi(cylinder) {
  const response = await authFetch("/api/refrigerants/cylinders", {
    method: "POST",
    body: JSON.stringify(cylinder),
  });
  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    throw new Error(data.error || "Failed to create test kit");
  }

  return data;
}

export async function updateBackflowCylinderApi(id, cylinder) {
  const response = await authFetch(`/api/refrigerants/cylinders/${id}`, {
    method: "PATCH",
    body: JSON.stringify(cylinder),
  });
  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    throw new Error(data.error || "Failed to update test kit");
  }

  return data;
}

export async function deleteBackflowCylinderApi(id) {
  const response = await authFetch(`/api/refrigerants/cylinders/${id}`, {
    method: "DELETE",
  });
  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    throw new Error(data.error || "Failed to delete test kit");
  }

  return data;
}

export async function getBackflowEventsApi(assetId = "") {
  const query = assetId ? `?assetId=${encodeURIComponent(assetId)}` : "";
  const response = await authFetch(`/api/refrigerants/events${query}`);
  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    throw new Error(data.error || "Failed to fetch backflow events");
  }

  return data;
}

export async function getBackflowAuditLogApi(params = {}) {
  const query = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined && value !== null && String(value).trim()) {
      query.set(key, value);
    }
  });
  const suffix = query.toString() ? `?${query}` : "";
  const response = await authFetch(`/api/refrigerants/audit-log${suffix}`);
  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    throw new Error(data.error || "Failed to fetch backflow audit log");
  }

  return data;
}

export async function createBackflowEventApi(event) {
  const response = await authFetch("/api/refrigerants/events", {
    method: "POST",
    body: JSON.stringify(event),
  });
  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    const detail = data.details?.[0];
    const field = detail?.path?.length ? detail.path.join(".") : "";
    const message = [field, detail?.message].filter(Boolean).join(": ");
    throw new Error(message || data.error || "Failed to record backflow event");
  }

  return data;
}

export async function updateBackflowEventApi(id, event) {
  const response = await authFetch(`/api/refrigerants/events/${id}`, {
    method: "PATCH",
    body: JSON.stringify(event),
  });
  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    const detail = data.details?.[0];
    const field = detail?.path?.length ? detail.path.join(".") : "";
    const message = [field, detail?.message].filter(Boolean).join(": ");
    throw new Error(message || data.error || "Failed to update backflow event");
  }

  return data;
}

export async function deleteBackflowEventApi(id) {
  const response = await authFetch(`/api/refrigerants/events/${id}`, {
    method: "DELETE",
  });
  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    throw new Error(data.error || "Failed to delete backflow event");
  }

  return data;
}

export async function getBackflowEventAttachmentsApi(eventId) {
  const response = await authFetch(`/api/refrigerants/events/${eventId}/attachments`);
  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    throw new Error(data.error || "Failed to fetch backflow event attachments");
  }

  return data;
}

export async function createBackflowEventAttachmentApi(eventId, attachment) {
  const response = await authFetch(`/api/refrigerants/events/${eventId}/attachments`, {
    method: "POST",
    body: JSON.stringify(attachment),
  });
  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    const detail = data.details?.[0];
    const field = detail?.path?.length ? detail.path.join(".") : "";
    const message = [field, detail?.message].filter(Boolean).join(": ");
    throw new Error(message || data.error || "Failed to add backflow event attachment");
  }

  return data;
}

export async function uploadBackflowEventAttachmentFileApi(eventId, attachment) {
  const file = attachment.file;
  const response = await authFetch(`/api/refrigerants/events/${eventId}/attachments/upload`, {
    method: "POST",
    headers: {
      "Content-Type": file.type || "application/octet-stream",
      "x-document-type": attachment.documentType,
      "x-file-name": encodeURIComponent(file.name || "backflow-document"),
    },
    body: file,
  });
  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    const detail = data.details?.[0];
    const field = detail?.path?.length ? detail.path.join(".") : "";
    const message = [field, detail?.message].filter(Boolean).join(": ");
    throw new Error(message || data.error || "Failed to upload backflow document");
  }

  return data;
}

export async function getBackflowEventAttachmentUploadUrlApi(eventId, attachment) {
  const response = await authFetch(`/api/refrigerants/events/${eventId}/attachments/upload-url`, {
    method: "POST",
    body: JSON.stringify(attachment),
  });
  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    const detail = data.details?.[0];
    const field = detail?.path?.length ? detail.path.join(".") : "";
    const message = [field, detail?.message].filter(Boolean).join(": ");
    throw new Error(message || data.error || "Failed to prepare backflow document upload");
  }

  return data;
}

export async function getBackflowEventAttachmentDownloadUrlApi(eventId, attachmentId) {
  const response = await authFetch(`/api/refrigerants/events/${eventId}/attachments/${attachmentId}/download-url`, {
    method: "POST",
  });
  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    throw new Error(data.error || "Failed to open backflow document");
  }

  return data;
}

export async function deleteBackflowEventAttachmentApi(eventId, attachmentId) {
  const response = await authFetch(`/api/refrigerants/events/${eventId}/attachments/${attachmentId}`, {
    method: "DELETE",
  });
  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    throw new Error(data.error || "Failed to delete backflow event attachment");
  }

  return data;
}

export async function downloadBackflowEventAuditPacketApi(eventId) {
  const response = await authFetch(`/api/refrigerants/events/${eventId}/audit-packet.pdf`);

  if (!response.ok) {
    const data = await response.json().catch(() => ({}));
    throw new Error(data.error || "Failed to download backflow audit packet");
  }

  const blob = await response.blob();
  const disposition = response.headers.get("content-disposition") || "";
  const fileName =
    disposition.match(/filename="([^"]+)"/)?.[1] || `backflow-event-audit-${eventId}.pdf`;

  return { blob, fileName };
}

async function downloadBackflowReportApi(path, filters, settings = {}, leakRateMethod = "rolling_365") {
  const response = await authFetch(path, {
    method: "POST",
    body: JSON.stringify({ filters, settings, leakRateMethod }),
  });

  if (!response.ok) {
    const data = await response.json().catch(() => ({}));
    throw new Error(data.error || "Failed to export backflow report");
  }

  const blob = await response.blob();
  const disposition = response.headers.get("content-disposition") || "";
  const fileName =
    disposition.match(/filename="([^"]+)"/)?.[1] || "backflow-compliance-report";

  return { blob, fileName };
}

export async function downloadBackflowReportCsvApi(filters, leakRateMethod) {
  return downloadBackflowReportApi(
    "/api/refrigerants/reports/compliance.csv",
    filters,
    {},
    leakRateMethod,
  );
}

export async function downloadBackflowReportPdfApi(filters, settings, leakRateMethod) {
  return downloadBackflowReportApi(
    "/api/refrigerants/reports/compliance.pdf",
    filters,
    settings,
    leakRateMethod,
  );
}

export async function downloadBackflowReportAuditPacketApi(filters, settings, leakRateMethod) {
  return downloadBackflowReportApi(
    "/api/refrigerants/reports/audit-packet.pdf",
    filters,
    settings,
    leakRateMethod,
  );
}

export async function sendBackflowReportApi(recipient, filters, settings, leakRateMethod) {
  const response = await authFetch("/api/refrigerants/reports/compliance/send", {
    method: "POST",
    body: JSON.stringify({ recipient, filters, settings, leakRateMethod }),
  });
  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    throw new Error(data.error || "Failed to send backflow report");
  }

  return data;
}

export async function sendBackflowReportAuditPacketApi(recipient, filters, settings, leakRateMethod) {
  const response = await authFetch("/api/refrigerants/reports/audit-packet/send", {
    method: "POST",
    body: JSON.stringify({ recipient, filters, settings, leakRateMethod }),
  });
  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    throw new Error(data.error || "Failed to send backflow audit packet");
  }

  return data;
}

export async function getBackflowMonthlyRecoveryApi(month) {
  const response = await authFetch(`/api/refrigerants/reports/monthly-recovery?month=${encodeURIComponent(month)}`);
  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    throw new Error(data.error || "Failed to load monthly compliance report");
  }

  return data;
}

async function downloadBackflowMonthlyRecoveryApi(path, month, settings = {}) {
  const response = await authFetch(path, {
    method: "POST",
    body: JSON.stringify({ month, settings }),
  });

  if (!response.ok) {
    const data = await response.json().catch(() => ({}));
    throw new Error(data.error || "Failed to export monthly compliance report");
  }

  const blob = await response.blob();
  const disposition = response.headers.get("content-disposition") || "";
  const fileName =
    disposition.match(/filename="([^"]+)"/)?.[1] || `backflow-monthly-compliance-${month}`;

  return { blob, fileName };
}

export async function downloadBackflowMonthlyRecoveryCsvApi(month) {
  return downloadBackflowMonthlyRecoveryApi(
    "/api/refrigerants/reports/monthly-recovery.csv",
    month,
  );
}

export async function downloadBackflowMonthlyRecoveryPdfApi(month, settings) {
  return downloadBackflowMonthlyRecoveryApi(
    "/api/refrigerants/reports/monthly-recovery.pdf",
    month,
    settings,
  );
}

export async function sendBackflowMonthlyRecoveryApi(recipient, month, settings) {
  const response = await authFetch("/api/refrigerants/reports/monthly-recovery/send", {
    method: "POST",
    body: JSON.stringify({ recipient, month, settings }),
  });
  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    throw new Error(data.error || "Failed to send monthly compliance report");
  }

  return data;
}

export async function createJobApi(job) {
  const response = await authFetch("/api/jobs", {
    method: "POST",
    body: JSON.stringify(job),
  });

  if (!response.ok) {
    throw new Error(`Failed to create ${industryLabel(industryConfig.jobLabel)}`);
  }

  return response.json();
}

export async function updateJobApi(id, job) {
  const response = await authFetch(`/api/jobs/${id}`, {
    method: "PATCH",
    body: JSON.stringify(job),
  });

  if (!response.ok) {
    throw new Error(`Failed to update ${industryLabel(industryConfig.jobLabel)}`);
  }

  return response.json();
}

export async function deleteJobApi(id) {
  const response = await authFetch(`/api/jobs/${id}`, {
    method: "DELETE",
  });

  if (!response.ok) {
    throw new Error(`Failed to delete ${industryLabel(industryConfig.jobLabel)}`);
  }

  return response.json();
}

export async function getJobAttachmentsApi(jobId) {
  const response = await authFetch(`/api/jobs/${jobId}/attachments`);
  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    throw new Error(data.error || `Failed to fetch ${industryLabel(industryConfig.jobLabel)} photos`);
  }

  return data;
}

export async function createJobAttachmentApi(jobId, attachment) {
  const response = await authFetch(`/api/jobs/${jobId}/attachments`, {
    method: "POST",
    body: JSON.stringify(attachment),
  });
  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    throw new Error(data.error || `Failed to add ${industryLabel(industryConfig.jobLabel)} photo`);
  }

  return data;
}

export async function uploadJobAttachmentFileApi(jobId, file) {
  const response = await authFetch(`/api/jobs/${jobId}/attachments/upload`, {
    method: "POST",
    headers: {
      "Content-Type": file.type || "application/octet-stream",
      "x-file-name": encodeURIComponent(file.name || "job-photo"),
    },
    body: file,
  });
  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    throw new Error(data.error || `Failed to upload ${industryLabel(industryConfig.jobLabel)} photo`);
  }

  return data;
}

export async function getJobAttachmentUploadUrlApi(jobId, attachment) {
  const response = await authFetch(`/api/jobs/${jobId}/attachments/upload-url`, {
    method: "POST",
    body: JSON.stringify(attachment),
  });
  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    throw new Error(data.error || `Failed to prepare ${industryLabel(industryConfig.jobLabel)} photo upload`);
  }

  return data;
}

export async function getJobAttachmentDownloadUrlApi(jobId, attachmentId) {
  const response = await authFetch(`/api/jobs/${jobId}/attachments/${attachmentId}/download-url`, {
    method: "POST",
  });
  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    throw new Error(data.error || `Failed to open ${industryLabel(industryConfig.jobLabel)} photo`);
  }

  return data;
}

export async function deleteJobAttachmentApi(jobId, attachmentId) {
  const response = await authFetch(`/api/jobs/${jobId}/attachments/${attachmentId}`, {
    method: "DELETE",
  });
  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    throw new Error(data.error || `Failed to delete ${industryLabel(industryConfig.jobLabel)} photo`);
  }

  return data;
}

export async function computeDispatchRouteApi(origin, stops) {
  const response = await authFetch("/api/dispatch/route", {
    method: "POST",
    body: JSON.stringify({ origin, stops }),
  });
  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    throw new Error(data.error || "Failed to compute dispatch route");
  }

  return data;
}

export async function getEstimates() {
  const response = await authFetch("/api/estimates");

  if (!response.ok) {
    throw new Error("Failed to fetch estimates");
  }

  return response.json();
}

export async function createEstimateApi(estimate) {
  const response = await authFetch("/api/estimates", {
    method: "POST",
    body: JSON.stringify(estimate),
  });

  if (!response.ok) {
    throw new Error("Failed to create estimate");
  }

  return response.json();
}

export async function updateEstimateApi(id, estimate) {
  const response = await authFetch(`/api/estimates/${id}`, {
    method: "PATCH",
    body: JSON.stringify(estimate),
  });

  if (!response.ok) {
    throw new Error("Failed to update estimate");
  }

  return response.json();
}

export async function deleteEstimateApi(id) {
  const response = await authFetch(`/api/estimates/${id}`, {
    method: "DELETE",
  });

  if (!response.ok) {
    throw new Error("Failed to delete estimate");
  }

  return response.json();
}

export async function downloadEstimatePdfApi(id, settings) {
  const response = await authFetch(`/api/estimates/${id}/pdf`, {
    method: "POST",
    body: JSON.stringify({ settings }),
  });

  if (!response.ok) {
    throw new Error("Failed to generate estimate PDF");
  }

  const blob = await response.blob();
  const disposition = response.headers.get("content-disposition") || "";
  const fileName =
    disposition.match(/filename="([^"]+)"/)?.[1] || `estimate-${id}.pdf`;
  const encodedRecord = response.headers.get("x-estimate-pdf-record") || "";
  const pdfRecord = encodedRecord
    ? JSON.parse(atob(encodedRecord))
    : {
        fileName,
        generatedAt: new Date().toISOString(),
        estimateId: id,
        estimateNumber: id,
      };

  return { blob, fileName, pdfRecord };
}

export async function sendEstimatePdfApi(id, recipient, settings) {
  const response = await authFetch(`/api/estimates/${id}/send-pdf`, {
    method: "POST",
    body: JSON.stringify({ recipient, settings }),
  });

  if (!response.ok) {
    const data = await response.json().catch(() => ({}));
    throw new Error(data.error || "Failed to send estimate PDF");
  }

  return response.json();
}

export async function getInvoices() {
  const response = await authFetch("/api/invoices?limit=100");

  if (!response.ok) {
    throw new Error("Failed to fetch invoices");
  }

  return response.json();
}

export async function createInvoiceApi(invoice) {
  const response = await authFetch("/api/invoices", {
    method: "POST",
    body: JSON.stringify(invoice),
  });

  if (!response.ok) {
    throw new Error("Failed to create invoice");
  }

  return response.json();
}

export async function updateInvoiceApi(id, invoice) {
  const response = await authFetch(`/api/invoices/${id}`, {
    method: "PATCH",
    body: JSON.stringify(invoice),
  });

  if (!response.ok) {
    throw new Error("Failed to update invoice");
  }

  return response.json();
}

export async function deleteInvoiceApi(id) {
  const response = await authFetch(`/api/invoices/${id}`, {
    method: "DELETE",
  });

  if (!response.ok) {
    throw new Error("Failed to delete invoice");
  }

  return response.json();
}

export async function downloadInvoicePdfApi(id, settings) {
  const response = await authFetch(`/api/invoices/${id}/pdf`, {
    method: "POST",
    body: JSON.stringify({ settings }),
  });

  if (!response.ok) {
    throw new Error("Failed to generate invoice PDF");
  }

  const blob = await response.blob();
  const disposition = response.headers.get("content-disposition") || "";
  const fileName =
    disposition.match(/filename="([^"]+)"/)?.[1] || `invoice-${id}.pdf`;
  const encodedRecord = response.headers.get("x-invoice-pdf-record") || "";
  const pdfRecord = encodedRecord
    ? JSON.parse(atob(encodedRecord))
    : {
        fileName,
        generatedAt: new Date().toISOString(),
        invoiceId: id,
        invoiceNumber: id,
      };

  return { blob, fileName, pdfRecord };
}

export async function previewInvoicePdfApi(settings) {
  const response = await authFetch("/api/invoices/preview-pdf", {
    method: "POST",
    body: JSON.stringify({ settings }),
  });

  if (!response.ok) {
    throw new Error("Failed to preview invoice PDF");
  }

  const blob = await response.blob();
  const disposition = response.headers.get("content-disposition") || "";
  const fileName =
    disposition.match(/filename="([^"]+)"/)?.[1] || "invoice-preview.pdf";

  return { blob, fileName };
}

export async function sendInvoicePdfApi(id, recipient, settings) {
  const response = await authFetch(`/api/invoices/${id}/send-pdf`, {
    method: "POST",
    body: JSON.stringify({ recipient, settings }),
  });

  if (!response.ok) {
    const data = await response.json().catch(() => ({}));
    throw new Error(data.error || "Failed to send invoice PDF");
  }

  return response.json();
}

export async function syncInvoiceToQuickBooksApi(id) {
  const response = await authFetch(`/api/quickbooks/invoices/${id}/sync`, {
    method: "POST",
  });

  if (!response.ok) {
    const data = await response.json().catch(() => ({}));
    throw new Error(data.error || "Failed to send invoice to QuickBooks");
  }

  return response.json();
}

export async function refreshInvoiceFromQuickBooksApi(id) {
  const response = await authFetch(`/api/quickbooks/invoices/${id}/refresh`, {
    method: "POST",
  });

  if (!response.ok) {
    const data = await response.json().catch(() => ({}));
    throw new Error(data.error || "Failed to refresh invoice from QuickBooks");
  }

  return response.json();
}

export async function getEmailSettingsApi() {
  const response = await authFetch("/api/email-settings");

  if (!response.ok) {
    throw new Error("Failed to fetch email settings");
  }

  return response.json();
}

export async function saveEmailSettingsApi(settings) {
  const response = await authFetch("/api/email-settings", {
    method: "PUT",
    body: JSON.stringify(settings),
  });

  if (!response.ok) {
    throw new Error("Failed to save email settings");
  }

  return response.json();
}

export async function testEmailSettingsApi(settings) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 55000);

  try {
    const response = await authFetch("/api/email-settings/test", {
      method: "POST",
      body: JSON.stringify(settings),
      signal: controller.signal,
    });

    if (!response.ok) {
      const data = await response.json().catch(() => ({}));
      throw new Error(data.error || "Failed to send test email");
    }

    return response.json();
  } catch (err) {
    if (err.name === "AbortError") {
      throw new Error("Test email timed out", { cause: err });
    }

    throw err;
  } finally {
    clearTimeout(timeout);
  }
}

export async function getAppSettingsApi() {
  const response = await authFetch("/api/settings");

  if (!response.ok) {
    throw new Error("Failed to fetch app settings");
  }

  return response.json();
}

export async function saveAppSettingsApi(settings) {
  const response = await authFetch("/api/settings", {
    method: "PUT",
    body: JSON.stringify(settings),
  });

  if (!response.ok) {
    throw new Error("Failed to save app settings");
  }

  return response.json();
}

export async function getFeaturesApi() {
  const response = await authFetch("/api/features");

  if (!response.ok) {
    throw new Error("Failed to fetch feature entitlements");
  }

  return response.json();
}

export async function updateFeatureEntitlementApi(featureKey, entitlement) {
  const response = await authFetch(`/api/features/${featureKey}`, {
    method: "PUT",
    body: JSON.stringify(entitlement),
  });

  if (!response.ok) {
    const data = await response.json().catch(() => ({}));
    throw new Error(data.error || "Failed to update feature entitlement");
  }

  return response.json();
}

export async function getBillingStatusApi() {
  const response = await authFetch("/api/billing/status");

  if (!response.ok) {
    const data = await response.json().catch(() => ({}));
    throw new Error(data.error || "Failed to fetch billing status");
  }

  return response.json();
}

export async function startProCheckoutApi() {
  const response = await authFetch("/api/billing/checkout/pro", {
    method: "POST",
  });

  if (!response.ok) {
    const data = await response.json().catch(() => ({}));
    throw new Error(data.error || "Failed to start checkout");
  }

  return response.json();
}

export async function openBillingPortalApi() {
  const response = await authFetch("/api/billing/portal", {
    method: "POST",
  });

  if (!response.ok) {
    const data = await response.json().catch(() => ({}));
    throw new Error(data.error || "Failed to open billing portal");
  }

  return response.json();
}

export async function getQuickBooksStatusApi() {
  const response = await authFetch("/api/quickbooks/status");

  if (!response.ok) {
    const data = await response.json().catch(() => ({}));
    throw new Error(data.error || "Failed to fetch QuickBooks status");
  }

  return response.json();
}

export async function getQuickBooksDiagnosticsApi() {
  const response = await authFetch("/api/quickbooks/diagnostics");

  if (!response.ok) {
    const data = await response.json().catch(() => ({}));
    throw new Error(data.error || "Failed to fetch QuickBooks diagnostics");
  }

  return response.json();
}

export async function replayQuickBooksWebhookEventApi(eventId) {
  const response = await authFetch(`/api/quickbooks/webhook-events/${eventId}/replay`, {
    method: "POST",
  });

  if (!response.ok) {
    const data = await response.json().catch(() => ({}));
    throw new Error(data.error || "Failed to replay QuickBooks webhook event");
  }

  return response.json();
}

export async function getQuickBooksConnectUrlApi() {
  const response = await authFetch("/api/quickbooks/connect");

  if (!response.ok) {
    const data = await response.json().catch(() => ({}));
    throw new Error(data.error || "Failed to start QuickBooks connection");
  }

  return response.json();
}

export async function disconnectQuickBooksApi() {
  const response = await authFetch("/api/quickbooks/disconnect", {
    method: "POST",
  });

  if (!response.ok) {
    const data = await response.json().catch(() => ({}));
    throw new Error(data.error || "Failed to disconnect QuickBooks");
  }

  return response.json();
}

export async function getUsersApi() {
  const response = await authFetch("/api/users");

  if (!response.ok) {
    throw new Error("Failed to fetch users");
  }

  return response.json();
}

export async function createUserInviteApi(email, role) {
  const response = await authFetch("/api/users/invites", {
    method: "POST",
    body: JSON.stringify({ email, role }),
  });

  if (!response.ok) {
    const data = await response.json().catch(() => ({}));
    throw new Error(data.error || "Failed to create invite");
  }

  return response.json();
}

export async function updateUserRoleApi(id, role) {
  const response = await authFetch(`/api/users/${id}/role`, {
    method: "PATCH",
    body: JSON.stringify({ role }),
  });

  if (!response.ok) {
    throw new Error("Failed to update user role");
  }

  return response.json();
}

export async function updateUserApi(id, user) {
  const response = await authFetch(`/api/users/${id}`, {
    method: "PATCH",
    body: JSON.stringify(user),
  });

  if (!response.ok) {
    const data = await response.json().catch(() => ({}));
    throw new Error(data.error || "Failed to update user");
  }

  return response.json();
}

export async function deleteUserApi(id) {
  const response = await authFetch(`/api/users/${id}`, {
    method: "DELETE",
  });

  if (!response.ok) {
    const data = await response.json().catch(() => ({}));
    throw new Error(data.error || "Failed to delete user");
  }

  return response.json();
}

export async function getMe() {
  const response = await authFetch("/api/auth/me");

  if (!response.ok) {
    throw new Error("Failed to fetch current user");
  }

  return response.json();
}

export async function getSuperAdminStatsApi() {
  const response = await authFetch("/api/super-admin/stats");

  if (!response.ok) {
    const data = await response.json().catch(() => ({}));
    throw new Error(data.error || "Failed to fetch platform stats");
  }

  return response.json();
}

export async function getSuperAdminNotificationConfigApi() {
  const response = await authFetch("/api/super-admin/notifications/config");

  if (!response.ok) {
    const data = await response.json().catch(() => ({}));
    throw new Error(data.error || "Failed to fetch notification config");
  }

  return response.json();
}

export async function sendSuperAdminNotificationTestApi() {
  const response = await authFetch("/api/super-admin/notifications/test", {
    method: "POST",
  });
  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    const failure = data.result?.failures?.[0];
    const details = failure?.responseText || failure?.message || data.error;
    throw new Error(details || "Failed to send notification test");
  }

  return data;
}

export async function approveCompanyApi(companyId, options = {}) {
  const response = await authFetch(`/api/super-admin/companies/${companyId}/approve`, {
    method: "POST",
    body: options.billingOverride ? JSON.stringify({ billingOverride: true }) : undefined,
  });

  if (!response.ok) {
    const data = await response.json().catch(() => ({}));
    throw new Error(data.error || "Failed to approve company");
  }

  return response.json();
}

export async function denyCompanyApi(companyId) {
  const response = await authFetch(`/api/super-admin/companies/${companyId}/deny`, {
    method: "POST",
  });

  if (!response.ok) {
    const data = await response.json().catch(() => ({}));
    throw new Error(data.error || "Failed to deny company request");
  }

  return response.json();
}

export async function denyCompanyUserApi(companyId, userId) {
  const response = await authFetch(`/api/super-admin/companies/${companyId}/users/${userId}/deny`, {
    method: "POST",
  });

  if (!response.ok) {
    const data = await response.json().catch(() => ({}));
    throw new Error(data.error || "Failed to deny user request");
  }

  return response.json();
}

export async function deleteCompanyApi(companyId) {
  const response = await authFetch(`/api/super-admin/companies/${companyId}`, {
    method: "DELETE",
  });

  if (!response.ok) {
    const data = await response.json().catch(() => ({}));
    throw new Error(data.error || "Failed to delete company");
  }

  return response.json();
}
