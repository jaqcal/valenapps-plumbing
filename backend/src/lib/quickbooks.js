const crypto = require('crypto');
const { config } = require('./config');
const { industryConfig } = require('./industry');
const { prisma: defaultPrisma } = require('./prisma');
const { encryptSecret, decryptSecret } = require('./secret-box');
const { logger } = require('./logger');
const { amountNumberFromInvoice } = require('./money');

const authorizationEndpoint = 'https://appcenter.intuit.com/connect/oauth2';
const tokenEndpoint = 'https://oauth.platform.intuit.com/oauth2/v1/tokens/bearer';
const accountingScope = 'com.intuit.quickbooks.accounting';
const refreshBufferMs = 2 * 60 * 1000;
const defaultServiceItemName = industryConfig.serviceItemName;
const webhookMaxAttempts = 5;
const webhookStaleProcessingMs = 5 * 60 * 1000;
const customerImportPageSize = 1000;
const invoiceImportPageSize = 1000;
let prisma = defaultPrisma;
let processQuickBooksWebhookPayloadForEvent = processQuickBooksWebhookPayload;
const activeCustomerImports = new Set();
const activeInvoiceImports = new Set();

function setQuickBooksTestOverrides(overrides = {}) {
  if (process.env.NODE_ENV !== 'test') {
    throw new Error('QuickBooks test overrides are only available when NODE_ENV=test');
  }

  if (overrides.prisma) prisma = overrides.prisma;
  if (overrides.processQuickBooksWebhookPayload) {
    processQuickBooksWebhookPayloadForEvent = overrides.processQuickBooksWebhookPayload;
  }
}

function resetQuickBooksTestOverrides() {
  prisma = defaultPrisma;
  processQuickBooksWebhookPayloadForEvent = processQuickBooksWebhookPayload;
}

function quickBooksMockMode() {
  return config.QUICKBOOKS_MOCK_MODE;
}

function quickBooksConfigured() {
  if (quickBooksMockMode()) return true;

  return Boolean(
    config.QUICKBOOKS_CLIENT_ID &&
      config.QUICKBOOKS_CLIENT_SECRET &&
      config.QUICKBOOKS_REDIRECT_URI,
  );
}

function requireQuickBooksConfig() {
  if (!quickBooksConfigured()) {
    const error = new Error('QuickBooks credentials are not configured');
    error.status = 501;
    throw error;
  }
}

function hashStateToken(token) {
  return crypto.createHash('sha256').update(token).digest('hex');
}

function createStateToken() {
  return crypto.randomBytes(32).toString('base64url');
}

function authorizationUrl(state) {
  requireQuickBooksConfig();
  const url = new URL(authorizationEndpoint);
  url.searchParams.set('client_id', config.QUICKBOOKS_CLIENT_ID);
  url.searchParams.set('redirect_uri', config.QUICKBOOKS_REDIRECT_URI);
  url.searchParams.set('response_type', 'code');
  url.searchParams.set('scope', accountingScope);
  url.searchParams.set('state', state);
  return url.toString();
}

function tokenBasicAuth() {
  return Buffer.from(
    `${config.QUICKBOOKS_CLIENT_ID}:${config.QUICKBOOKS_CLIENT_SECRET}`,
    'utf8',
  ).toString('base64');
}

async function exchangeAuthorizationCode(code) {
  requireQuickBooksConfig();
  const body = new URLSearchParams({
    grant_type: 'authorization_code',
    code,
    redirect_uri: config.QUICKBOOKS_REDIRECT_URI,
  });

  const response = await fetch(tokenEndpoint, {
    method: 'POST',
    headers: {
      Accept: 'application/json',
      Authorization: `Basic ${tokenBasicAuth()}`,
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body,
  });
  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    const error = new Error(data.error_description || data.error || 'QuickBooks token exchange failed');
    error.status = 502;
    error.quickBooksCode = data.error || null;
    error.quickBooksDescription = data.error_description || null;
    throw error;
  }

  return data;
}

async function refreshToken(refreshTokenValue) {
  requireQuickBooksConfig();
  const body = new URLSearchParams({
    grant_type: 'refresh_token',
    refresh_token: refreshTokenValue,
  });

  const response = await fetch(tokenEndpoint, {
    method: 'POST',
    headers: {
      Accept: 'application/json',
      Authorization: `Basic ${tokenBasicAuth()}`,
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body,
  });
  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    const error = new Error(data.error_description || data.error || 'QuickBooks token refresh failed');
    error.status = 502;
    throw error;
  }

  return data;
}

function tokenExpiry(seconds) {
  return new Date(Date.now() + Math.max(0, Number(seconds || 0)) * 1000);
}

function connectionDataFromTokenResponse(companyId, realmId, tokenResponse) {
  return {
    companyId,
    realmId,
    environment: config.QUICKBOOKS_ENVIRONMENT,
    status: 'CONNECTED',
    encryptedAccessToken: encryptSecret(tokenResponse.access_token),
    encryptedRefreshToken: encryptSecret(tokenResponse.refresh_token),
    accessTokenExpiresAt: tokenExpiry(tokenResponse.expires_in),
    refreshTokenExpiresAt: tokenResponse.x_refresh_token_expires_in
      ? tokenExpiry(tokenResponse.x_refresh_token_expires_in)
      : null,
    connectedAt: new Date(),
    disconnectedAt: null,
    lastRefreshedAt: null,
    lastError: null,
  };
}

function mockRealmId(companyId) {
  return `mock-realm-${String(companyId).slice(0, 8)}`;
}

function isMockConnection(connection) {
  return String(connection?.realmId || '').startsWith('mock-realm-');
}

async function saveMockConnection(companyId, client = prisma) {
  return saveConnectionFromTokenResponse(
    companyId,
    mockRealmId(companyId),
    {
      access_token: `mock-access-token-${companyId}`,
      refresh_token: `mock-refresh-token-${companyId}`,
      expires_in: 60 * 60,
      x_refresh_token_expires_in: 60 * 60 * 24 * 30,
    },
    client,
  );
}

function mockConnectUrl() {
  const redirectUrl = new URL('/', config.FRONTEND_APP_URL);
  redirectUrl.searchParams.set('quickbooks', 'connected');
  redirectUrl.searchParams.set('mode', 'mock');
  return redirectUrl.toString();
}

function publicConnection(connection) {
  const ignoreMockConnection = connection && isMockConnection(connection) && !quickBooksMockMode();

  if (ignoreMockConnection) {
    return {
      connected: false,
      configured: quickBooksConfigured(),
      environment: config.QUICKBOOKS_ENVIRONMENT,
      status: 'DISCONNECTED',
      mockMode: false,
    };
  }

  if (!connection) {
    return {
      connected: false,
      configured: quickBooksConfigured(),
      environment: config.QUICKBOOKS_ENVIRONMENT,
      mockMode: quickBooksMockMode(),
    };
  }

  return {
    connected: connection.status === 'CONNECTED',
    configured: quickBooksConfigured(),
    environment: connection.environment,
    realmId: connection.realmId,
    status: connection.status,
    connectedAt: connection.connectedAt,
    disconnectedAt: connection.disconnectedAt,
    accessTokenExpiresAt: connection.accessTokenExpiresAt,
    refreshTokenExpiresAt: connection.refreshTokenExpiresAt,
    lastRefreshedAt: connection.lastRefreshedAt,
    lastError: connection.lastError,
    mockMode: quickBooksMockMode(),
  };
}

async function findConnection(companyId) {
  return prisma.quickBooksConnection.findUnique({
    where: { companyId },
  });
}

async function findConnectionByRealmId(realmId) {
  return prisma.quickBooksConnection.findFirst({
    where: {
      realmId: String(realmId || ''),
      environment: config.QUICKBOOKS_ENVIRONMENT,
      status: 'CONNECTED',
    },
  });
}

async function saveConnectionFromTokenResponse(companyId, realmId, tokenResponse, client = prisma) {
  const normalizedRealmId = String(realmId || '');
  const existingRealmConnection = await client.quickBooksConnection.findFirst({
    where: {
      realmId: normalizedRealmId,
      environment: config.QUICKBOOKS_ENVIRONMENT,
      status: 'CONNECTED',
      companyId: { not: companyId },
    },
    select: { companyId: true },
  });

  if (existingRealmConnection) {
    const error = new Error('This QuickBooks company is already connected to another Valen company');
    error.status = 409;
    throw error;
  }

  const connectionData = connectionDataFromTokenResponse(companyId, realmId, tokenResponse);

  return client.quickBooksConnection.upsert({
    where: { companyId },
    create: connectionData,
    update: connectionData,
  });
}

function parseJson(text) {
  if (!text) return null;
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

function escapeQueryValue(value) {
  return String(value || '').replace(/\\/g, '\\\\').replace(/'/g, "\\'");
}

function normalizeMoney(value) {
  const numeric = Number(String(value || '').replace(/[^0-9.-]/g, ''));
  return Number.isFinite(numeric) ? Math.max(0, Number(numeric.toFixed(2))) : 0;
}

function normalizeInvoiceAmount(invoice) {
  return normalizeMoney(amountNumberFromInvoice(invoice));
}

function compactObject(value) {
  return Object.fromEntries(
    Object.entries(value).filter(([, item]) => item !== undefined && item !== null && item !== ''),
  );
}

function firstPresent(...values) {
  return values.find((value) => String(value || '').trim()) || null;
}

function quickBooksContactName(customer = {}) {
  const personName = [customer.GivenName, customer.MiddleName, customer.FamilyName]
    .filter(Boolean)
    .join(' ')
    .trim();

  if (personName) return personName;
  if (customer.CompanyName && customer.DisplayName && customer.CompanyName !== customer.DisplayName) {
    return customer.DisplayName;
  }

  return null;
}

function mapQuickBooksCustomerToValen(customer = {}) {
  const address = customer.BillAddr || customer.ShipAddr || {};
  const name = firstPresent(customer.DisplayName, customer.CompanyName, customer.FullyQualifiedName, `QuickBooks Customer ${customer.Id}`);

  return compactObject({
    name,
    contactName: quickBooksContactName(customer),
    email: customer.PrimaryEmailAddr?.Address || null,
    phone: customer.PrimaryPhone?.FreeFormNumber || customer.Mobile?.FreeFormNumber || null,
    address: firstPresent(address.Line1, address.Line2),
    city: address.City || null,
    state: address.CountrySubDivisionCode || null,
    zip: address.PostalCode || null,
    notes: customer.Notes || null,
    plan: 'None',
    equipment: null,
    lastVisit: 'New',
    balance: '$0',
    rating: 'A',
    quickBooksCustomerId: customer.Id ? String(customer.Id) : null,
    quickBooksSyncToken: customer.SyncToken ? String(customer.SyncToken) : null,
    quickBooksSyncStatus: 'SYNCED',
    quickBooksLastSyncedAt: new Date(),
  });
}

function mockQuickBooksCustomers() {
  return [
    {
      Id: 'mock-qb-customer-acme',
      SyncToken: '0',
      DisplayName: 'Acme Service Test',
      CompanyName: 'Acme Service Test',
      GivenName: 'Jane',
      FamilyName: 'Smith',
      PrimaryEmailAddr: { Address: 'jane@example.com' },
      PrimaryPhone: { FreeFormNumber: '555-111-2222' },
      BillAddr: {
        Line1: '123 Main St',
        City: 'San Diego',
        CountrySubDivisionCode: 'CA',
        PostalCode: '92101',
      },
      Notes: 'Imported from QuickBooks mock data',
    },
    {
      Id: 'mock-qb-customer-harbor',
      SyncToken: '0',
      DisplayName: 'Harbor Coffee',
      CompanyName: 'Harbor Coffee',
      PrimaryEmailAddr: { Address: 'ops@harbor.example' },
      PrimaryPhone: { FreeFormNumber: '555-222-3333' },
      BillAddr: {
        Line1: '48 Market St',
        City: 'San Diego',
        CountrySubDivisionCode: 'CA',
        PostalCode: '92103',
      },
    },
  ];
}

async function quickBooksQuery(companyId, query) {
  return quickBooksApiRequest(companyId, '/query', {
    query: { query, minorversion: 75 },
  });
}

async function disconnectConnection(companyId) {
  const existing = await findConnection(companyId);
  if (!existing) return null;

  return prisma.quickBooksConnection.update({
    where: { companyId },
    data: {
      status: 'DISCONNECTED',
      disconnectedAt: new Date(),
    },
  });
}

function needsRefresh(connection, now = new Date()) {
  return !connection.accessTokenExpiresAt ||
    connection.accessTokenExpiresAt.getTime() - now.getTime() <= refreshBufferMs;
}

async function markConnectionError(companyId, error) {
  await prisma.quickBooksConnection.updateMany({
    where: { companyId },
    data: {
      status: 'ERROR',
      lastError: error.message || 'QuickBooks connection error',
    },
  });
}

async function refreshConnection(connection) {
  try {
    const tokenResponse = await refreshToken(decryptSecret(connection.encryptedRefreshToken));
    return prisma.quickBooksConnection.update({
      where: { companyId: connection.companyId },
      data: {
        status: 'CONNECTED',
        encryptedAccessToken: encryptSecret(tokenResponse.access_token),
        encryptedRefreshToken: tokenResponse.refresh_token
          ? encryptSecret(tokenResponse.refresh_token)
          : connection.encryptedRefreshToken,
        accessTokenExpiresAt: tokenExpiry(tokenResponse.expires_in),
        refreshTokenExpiresAt: tokenResponse.x_refresh_token_expires_in
          ? tokenExpiry(tokenResponse.x_refresh_token_expires_in)
          : connection.refreshTokenExpiresAt,
        lastRefreshedAt: new Date(),
        lastError: null,
      },
    });
  } catch (error) {
    await markConnectionError(connection.companyId, error);
    throw error;
  }
}

async function getUsableConnection(companyId) {
  let connection = await findConnection(companyId);

  if (
    !connection ||
    connection.status === 'DISCONNECTED' ||
    (isMockConnection(connection) && !quickBooksMockMode())
  ) {
    const error = new Error('QuickBooks is not connected');
    error.status = 409;
    throw error;
  }

  if (needsRefresh(connection)) {
    connection = await refreshConnection(connection);
  }

  return {
    connection,
    accessToken: decryptSecret(connection.encryptedAccessToken),
  };
}

function apiBaseUrl(environment = config.QUICKBOOKS_ENVIRONMENT) {
  return environment === 'production'
    ? 'https://quickbooks.api.intuit.com'
    : 'https://sandbox-quickbooks.api.intuit.com';
}

async function quickBooksApiRequest(companyId, path, options = {}) {
  const { connection, accessToken } = await getUsableConnection(companyId);
  const url = new URL(`/v3/company/${connection.realmId}${path}`, apiBaseUrl(connection.environment));
  Object.entries(options.query || {}).forEach(([key, value]) => {
    if (value !== undefined && value !== null) {
      url.searchParams.set(key, String(value));
    }
  });

  let response;
  try {
    response = await fetch(url, {
      method: options.method || 'GET',
      headers: {
        Accept: 'application/json',
        Authorization: `Bearer ${accessToken}`,
        ...(options.body ? { 'Content-Type': 'application/json' } : {}),
        ...(options.headers || {}),
      },
      body: options.body ? JSON.stringify(options.body) : undefined,
    });
  } catch (error) {
    const requestError = new Error('Could not reach QuickBooks API');
    requestError.status = 502;
    requestError.cause = error;
    throw requestError;
  }

  const text = await response.text();
  const data = parseJson(text);

  if (!response.ok) {
    const fault = data?.Fault?.Error?.[0];
    const error = new Error(fault?.Message || data?.error_description || 'QuickBooks API request failed');
    error.status = response.status;
    error.quickBooks = data;
    if ([401, 403].includes(response.status)) {
      await markConnectionError(companyId, error);
    }
    throw error;
  }

  return data;
}

function mockQuickBooksId(prefix, id) {
  return `mock-${prefix}-${String(id).replace(/[^a-zA-Z0-9]/g, '').slice(0, 24)}`;
}

async function requireMockConnection(companyId) {
  const connection = await findConnection(companyId);

  if (!connection || connection.status !== 'CONNECTED') {
    const error = new Error('QuickBooks is not connected');
    error.status = 409;
    throw error;
  }

  return connection;
}

async function syncInvoiceToMockQuickBooks(companyId, invoice) {
  await requireMockConnection(companyId);

  let customer = invoice.customerId
    ? await prisma.customer.findFirst({
        where: { id: invoice.customerId, companyId },
      })
    : null;

  const quickBooksCustomerId =
    customer?.quickBooksCustomerId ||
    mockQuickBooksId('customer', customer?.id || invoice.customerName || invoice.id);
  const quickBooksInvoice = {
    Id: mockQuickBooksId('invoice', invoice.publicId || invoice.id),
    SyncToken: String(Date.now()),
    Balance: normalizeInvoiceAmount(invoice),
    TotalAmt: normalizeInvoiceAmount(invoice),
  };

  if (customer && !customer.quickBooksCustomerId) {
    customer = await prisma.customer.update({
      where: { id: customer.id },
      data: {
        quickBooksCustomerId,
        quickBooksSyncToken: '0',
        quickBooksSyncStatus: 'SYNCED',
        quickBooksLastSyncedAt: new Date(),
      },
    });
  }

  const updated = await prisma.invoice.update({
    where: { id: invoice.id },
    data: {
      billingSource: 'quickbooks',
      quickBooksInvoiceId: quickBooksInvoice.Id,
      quickBooksSyncToken: quickBooksInvoice.SyncToken,
      quickBooksSyncStatus: 'SYNCED',
      quickBooksLastSyncedAt: new Date(),
      ...quickBooksPaymentData(quickBooksInvoice, invoice),
    },
  });

  return { invoice: updated, quickBooksInvoice, alreadySynced: false };
}

async function findQuickBooksCustomerByDisplayName(companyId, displayName) {
  const data = await quickBooksQuery(
    companyId,
    `select * from Customer where DisplayName = '${escapeQueryValue(displayName)}' maxresults 1`,
  );

  return data?.QueryResponse?.Customer?.[0] || null;
}

function quickBooksCustomerPayload(customer, fallbackName) {
  const displayName = customer?.name || fallbackName;

  return compactObject({
    DisplayName: displayName,
    CompanyName: customer?.name || undefined,
    PrimaryEmailAddr: customer?.email ? { Address: customer.email } : undefined,
    PrimaryPhone: customer?.phone ? { FreeFormNumber: customer.phone } : undefined,
    BillAddr: customer?.address
      ? compactObject({
          Line1: customer.address,
          City: customer.city,
          CountrySubDivisionCode: customer.state,
          PostalCode: customer.zip,
        })
      : undefined,
    Notes: customer?.notes || undefined,
  });
}

async function createQuickBooksCustomer(companyId, customer, fallbackName) {
  const data = await quickBooksApiRequest(companyId, '/customer', {
    method: 'POST',
    body: quickBooksCustomerPayload(customer, fallbackName),
    query: { minorversion: 75 },
  });

  return data?.Customer;
}

async function getQuickBooksCustomer(companyId, quickBooksCustomerId) {
  const data = await quickBooksApiRequest(
    companyId,
    `/customer/${encodeURIComponent(quickBooksCustomerId)}`,
    { query: { minorversion: 75 } },
  );

  return data?.Customer;
}

function quickBooksErrorText(error) {
  const faultErrors = error?.quickBooks?.Fault?.Error || [];
  const faultText = faultErrors
    .flatMap((item) => [item?.code, item?.Message, item?.Detail])
    .filter(Boolean)
    .join(' ');

  return `${error?.message || ''} ${faultText}`.toLowerCase();
}

function isMissingQuickBooksReferenceError(error) {
  const text = quickBooksErrorText(error);

  return error?.status === 404 ||
    text.includes('object not found') ||
    text.includes('invalid reference') ||
    text.includes('invalid reference id');
}

async function clearCustomerQuickBooksReference(customer) {
  if (!customer?.id) return null;

  return prisma.customer.update({
    where: { id: customer.id },
    data: {
      quickBooksCustomerId: null,
      quickBooksSyncToken: null,
      quickBooksSyncStatus: 'ERROR',
    },
  });
}

async function saveCustomerQuickBooksReference(companyId, customer, quickBooksCustomer) {
  if (!customer?.id || !quickBooksCustomer?.Id) return customer;

  const existingCustomer = await prisma.customer.findFirst({
    where: {
      companyId,
      quickBooksCustomerId: String(quickBooksCustomer.Id),
      id: { not: customer.id },
    },
    select: { id: true },
  });

  if (existingCustomer) {
    logger.warn({
      companyId,
      customerId: customer.id,
      existingCustomerId: existingCustomer.id,
      quickBooksCustomerId: String(quickBooksCustomer.Id),
    }, 'Skipped duplicate local QuickBooks customer reference');
    return customer;
  }

  return prisma.customer.update({
    where: { id: customer.id },
    data: {
      quickBooksCustomerId: quickBooksCustomer.Id,
      quickBooksSyncToken: quickBooksCustomer.SyncToken || null,
      quickBooksSyncStatus: 'SYNCED',
      quickBooksLastSyncedAt: new Date(),
    },
  });
}

async function storedQuickBooksCustomerRef(companyId, customer, fallbackName) {
  if (!customer?.quickBooksCustomerId) return null;

  try {
    const quickBooksCustomer = await getQuickBooksCustomer(companyId, customer.quickBooksCustomerId);
    if (!quickBooksCustomer?.Id) return null;

    return {
      value: quickBooksCustomer.Id,
      name: quickBooksCustomer.DisplayName || customer.name || fallbackName,
    };
  } catch (error) {
    if (!isMissingQuickBooksReferenceError(error)) throw error;

    await clearCustomerQuickBooksReference(customer);
    return null;
  }
}

async function ensureQuickBooksCustomer(companyId, invoice) {
  const fallbackName = invoice.customerName || industryConfig.customerLabel;
  let customer = invoice.customerId
    ? await prisma.customer.findFirst({
        where: { id: invoice.customerId, companyId },
      })
    : null;

  const storedCustomerRef = await storedQuickBooksCustomerRef(companyId, customer, fallbackName);
  if (storedCustomerRef) return storedCustomerRef;

  const found = await findQuickBooksCustomerByDisplayName(companyId, customer?.name || fallbackName);
  const quickBooksCustomer = found || await createQuickBooksCustomer(companyId, customer, fallbackName);

  if (!quickBooksCustomer?.Id) {
    const error = new Error('QuickBooks customer sync failed');
    error.status = 502;
    throw error;
  }

  if (customer) {
    customer = await saveCustomerQuickBooksReference(companyId, customer, quickBooksCustomer);
  }

  return {
    value: quickBooksCustomer.Id,
    name: quickBooksCustomer.DisplayName || customer?.name || fallbackName,
  };
}

async function findQuickBooksItemByName(companyId, name = defaultServiceItemName) {
  const data = await quickBooksQuery(
    companyId,
    `select * from Item where Name = '${escapeQueryValue(name)}' maxresults 1`,
  );

  return data?.QueryResponse?.Item?.[0] || null;
}

async function defaultIncomeAccountRef(companyId) {
  const data = await quickBooksQuery(
    companyId,
    "select * from Account where AccountType = 'Income' maxresults 1",
  );
  const account = data?.QueryResponse?.Account?.[0];

  if (!account?.Id) {
    const error = new Error('No QuickBooks income account found for service item creation');
    error.status = 409;
    throw error;
  }

  return { value: account.Id, name: account.Name };
}

async function createQuickBooksServiceItem(companyId, name = defaultServiceItemName) {
  const data = await quickBooksApiRequest(companyId, '/item', {
    method: 'POST',
    query: { minorversion: 75 },
    body: {
      Name: name,
      Type: 'Service',
      IncomeAccountRef: await defaultIncomeAccountRef(companyId),
    },
  });

  return data?.Item;
}

async function ensureQuickBooksServiceItem(companyId) {
  const item = await findQuickBooksItemByName(companyId) ||
    await createQuickBooksServiceItem(companyId);

  if (!item?.Id) {
    const error = new Error('QuickBooks service item sync failed');
    error.status = 502;
    throw error;
  }

  return {
    value: item.Id,
    name: item.Name || defaultServiceItemName,
  };
}

function quickBooksInvoiceDescription(invoice) {
  return invoice.workDone ||
    invoice.problemDescription ||
    invoice.note ||
    invoice.notes ||
    'Plumbing invoice';
}

function invoiceLineItems(invoice) {
  return Array.isArray(invoice?.lineItems)
    ? invoice.lineItems
        .map((item) => {
          const description = String(item.description || '').trim();
          const quantity = Number(item.quantity) || 1;
          const unitPrice = normalizeMoney(item.unitCost);
          const amount = normalizeMoney(item.total || (quantity * unitPrice));

          return description && amount > 0
            ? { description, quantity, unitPrice, amount }
            : null;
        })
        .filter(Boolean)
    : [];
}

async function listQuickBooksCustomers(companyId, options = {}) {
  if (quickBooksMockMode()) {
    await requireMockConnection(companyId);
    return mockQuickBooksCustomers().slice(0, options.limit || customerImportPageSize);
  }

  const limit = Math.min(customerImportPageSize, Math.max(1, Number(options.limit || customerImportPageSize)));
  let startPosition = 1;
  const customers = [];

  while (customers.length < limit) {
    const take = Math.min(customerImportPageSize, limit - customers.length);
    const data = await quickBooksQuery(
      companyId,
      `select * from Customer where Active = true startposition ${startPosition} maxresults ${take}`,
    );
    const page = data?.QueryResponse?.Customer || [];

    if (!page.length) break;
    customers.push(...page);

    if (page.length < take) break;
    startPosition += page.length;
  }

  return customers;
}

function normalizeMatchValue(value) {
  return String(value || '').trim().toLowerCase();
}

function normalizeNameForSimilarity(value) {
  return normalizeMatchValue(value)
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((word) => word && !['the', 'llc', 'inc', 'co', 'company', 'corp', 'corporation', 'limited'].includes(word))
    .join(' ');
}

function normalizePhoneForMatch(value) {
  return String(value || '').replace(/\D/g, '');
}

function normalizeAddressForMatch(customer = {}) {
  return [
    customer.address,
    customer.city,
    customer.state,
    customer.zip,
  ]
    .map((value) => normalizeMatchValue(value).replace(/[^a-z0-9]/g, ''))
    .filter(Boolean)
    .join('|');
}

function levenshteinDistance(left, right) {
  if (left === right) return 0;
  if (!left) return right.length;
  if (!right) return left.length;

  const previous = Array.from({ length: right.length + 1 }, (_, index) => index);
  const current = Array.from({ length: right.length + 1 }, () => 0);

  for (let i = 1; i <= left.length; i += 1) {
    current[0] = i;
    for (let j = 1; j <= right.length; j += 1) {
      const cost = left[i - 1] === right[j - 1] ? 0 : 1;
      current[j] = Math.min(
        current[j - 1] + 1,
        previous[j] + 1,
        previous[j - 1] + cost,
      );
    }
    previous.splice(0, previous.length, ...current);
  }

  return previous[right.length];
}

function nameSimilarity(left, right) {
  const normalizedLeft = normalizeNameForSimilarity(left);
  const normalizedRight = normalizeNameForSimilarity(right);
  if (!normalizedLeft || !normalizedRight) return 0;
  if (normalizedLeft === normalizedRight) return 1;

  const longer = Math.max(normalizedLeft.length, normalizedRight.length);
  return longer ? 1 - (levenshteinDistance(normalizedLeft, normalizedRight) / longer) : 0;
}

function possibleDuplicateCustomer(mapped, existingCustomers) {
  const phone = normalizePhoneForMatch(mapped.phone);
  if (phone.length >= 7) {
    const byPhone = existingCustomers.find((customer) =>
      normalizePhoneForMatch(customer.phone).endsWith(phone.slice(-7)));
    if (byPhone) return { existingCustomer: byPhone, matchReason: 'similar phone' };
  }

  const address = normalizeAddressForMatch(mapped);
  if (address) {
    const byAddress = existingCustomers.find((customer) => normalizeAddressForMatch(customer) === address);
    if (byAddress) return { existingCustomer: byAddress, matchReason: 'same service address' };
  }

  const bySimilarName = existingCustomers
    .map((customer) => ({ customer, score: nameSimilarity(mapped.name, customer.name) }))
    .filter((item) => item.score >= 0.82)
    .sort((a, b) => b.score - a.score)[0];

  if (bySimilarName) {
    return {
      existingCustomer: bySimilarName.customer,
      matchReason: `similar name (${Math.round(bySimilarName.score * 100)}%)`,
    };
  }

  return null;
}

function quickBooksImportAction(mapped, existingCustomers) {
  const byQuickBooksId = mapped.quickBooksCustomerId
    ? existingCustomers.find((customer) => customer.quickBooksCustomerId === mapped.quickBooksCustomerId)
    : null;
  if (byQuickBooksId) return { action: 'update', existingCustomer: byQuickBooksId, matchReason: 'QuickBooks ID' };

  const email = normalizeMatchValue(mapped.email);
  if (email) {
    const byEmail = existingCustomers.find((customer) => normalizeMatchValue(customer.email) === email);
    if (byEmail) return { action: 'update', existingCustomer: byEmail, matchReason: 'email' };
  }

  const name = normalizeMatchValue(mapped.name);
  const byName = existingCustomers.find((customer) => normalizeMatchValue(customer.name) === name);
  if (byName) return { action: 'update', existingCustomer: byName, matchReason: 'name' };

  const possibleDuplicate = possibleDuplicateCustomer(mapped, existingCustomers);
  if (possibleDuplicate) {
    return {
      action: 'possible_duplicate',
      existingCustomer: possibleDuplicate.existingCustomer,
      matchReason: possibleDuplicate.matchReason,
    };
  }

  return { action: 'create', existingCustomer: null, matchReason: null };
}

function publicCustomerImportRow(mapped, action, existingCustomer, matchReason) {
  return {
    action,
    matchReason,
    quickBooksCustomerId: mapped.quickBooksCustomerId,
    quickBooksSyncToken: mapped.quickBooksSyncToken,
    name: mapped.name,
    contactName: mapped.contactName || null,
    email: mapped.email || null,
    phone: mapped.phone || null,
    address: mapped.address || null,
    city: mapped.city || null,
    state: mapped.state || null,
    zip: mapped.zip || null,
    notes: mapped.notes || null,
    existingCustomer: existingCustomer
      ? {
          id: existingCustomer.id,
          name: existingCustomer.name,
          email: existingCustomer.email,
        }
      : null,
  };
}

function selectedQuickBooksCustomerIdSet(options = {}) {
  if (!Array.isArray(options.quickBooksCustomerIds)) return null;
  const ids = options.quickBooksCustomerIds
    .map((id) => String(id || '').trim())
    .filter(Boolean);

  return ids.length ? new Set(ids) : new Set();
}

function selectedQuickBooksInvoiceIdSet(options = {}) {
  if (!Array.isArray(options.quickBooksInvoiceIds)) return null;
  const ids = options.quickBooksInvoiceIds
    .map((id) => String(id || '').trim())
    .filter(Boolean);

  return ids.length ? new Set(ids) : new Set();
}

async function previewQuickBooksCustomerImport(companyId, options = {}) {
  const quickBooksCustomers = await listQuickBooksCustomers(companyId, options);
  const existingCustomers = await prisma.customer.findMany({
    where: { companyId },
    select: {
      id: true,
      name: true,
      email: true,
      phone: true,
      address: true,
      city: true,
      state: true,
      zip: true,
      quickBooksCustomerId: true,
    },
  });

  const rows = quickBooksCustomers
    .map(mapQuickBooksCustomerToValen)
    .filter((customer) => customer.name && customer.quickBooksCustomerId)
    .map((mapped) => {
      const { action, existingCustomer, matchReason } = quickBooksImportAction(mapped, existingCustomers);
      return publicCustomerImportRow(mapped, action, existingCustomer, matchReason);
    });

  const summary = rows.reduce(
    (counts, row) => ({
      total: counts.total + 1,
      create: counts.create + (row.action === 'create' ? 1 : 0),
      update: counts.update + (row.action === 'update' ? 1 : 0),
      possibleDuplicate: counts.possibleDuplicate + (row.action === 'possible_duplicate' ? 1 : 0),
      skip: counts.skip + (['skip', 'possible_duplicate'].includes(row.action) ? 1 : 0),
    }),
    { total: 0, create: 0, update: 0, possibleDuplicate: 0, skip: 0 },
  );

  return {
    summary,
    rows,
    hasMore: quickBooksCustomers.length >= Number(options.limit || customerImportPageSize),
  };
}

function mockQuickBooksInvoices() {
  return [
    {
      Id: 'mock-qb-invoice-1001',
      SyncToken: '0',
      DocNumber: '1001',
      CustomerRef: { value: 'mock-qb-customer-acme', name: 'Acme Service Test' },
      TotalAmt: 525,
      Balance: 525,
      DueDate: '2026-05-31',
      EmailStatus: 'NeedToSend',
      PrivateNote: 'Imported from QuickBooks mock data',
      Line: [{
        Description: 'Quarterly maintenance service',
      }],
    },
    {
      Id: 'mock-qb-invoice-1002',
      SyncToken: '0',
      DocNumber: '1002',
      CustomerRef: { value: 'mock-qb-customer-harbor', name: 'Harbor Coffee' },
      TotalAmt: 1200,
      Balance: 0,
      EmailStatus: 'EmailSent',
      Line: [{
        Description: 'Rooftop unit repair',
      }],
    },
  ];
}

async function listQuickBooksInvoices(companyId, options = {}) {
  if (quickBooksMockMode()) {
    await requireMockConnection(companyId);
    return mockQuickBooksInvoices().slice(0, options.limit || invoiceImportPageSize);
  }

  const limit = Math.min(invoiceImportPageSize, Math.max(1, Number(options.limit || invoiceImportPageSize)));
  let startPosition = 1;
  const invoices = [];

  while (invoices.length < limit) {
    const take = Math.min(invoiceImportPageSize, limit - invoices.length);
    const data = await quickBooksQuery(
      companyId,
      `select * from Invoice startposition ${startPosition} maxresults ${take}`,
    );
    const page = data?.QueryResponse?.Invoice || [];

    if (!page.length) break;
    invoices.push(...page);

    if (page.length < take) break;
    startPosition += page.length;
  }

  return invoices;
}

function invoicePublicIdFromQuickBooksInvoice(quickBooksInvoice) {
  const docNumber = String(quickBooksInvoice?.DocNumber || quickBooksInvoice?.Id || '').trim();
  const safeDocNumber = docNumber.replace(/[^a-zA-Z0-9-]/g, '').slice(0, 40);
  return `QB-${safeDocNumber || 'INVOICE'}`;
}

function invoiceDescriptionFromQuickBooksInvoice(quickBooksInvoice) {
  const descriptions = (quickBooksInvoice?.Line || [])
    .map((line) => String(line?.Description || '').trim())
    .filter(Boolean);

  return descriptions.join('\n').slice(0, 1000) || 'Imported from QuickBooks';
}

function invoiceLineItemsFromQuickBooksInvoice(quickBooksInvoice) {
  return (quickBooksInvoice?.Line || [])
    .filter((line) => line?.DetailType === 'SalesItemLineDetail' || line?.Amount)
    .map((line) => {
      const detail = line.SalesItemLineDetail || {};
      const quantity = Number(detail.Qty) || 1;
      const amount = normalizeMoney(line.Amount);
      const unitCost = detail.UnitPrice !== undefined
        ? normalizeMoney(detail.UnitPrice)
        : quantity ? amount / quantity : amount;

      return {
        description: String(line.Description || detail.ItemRef?.name || 'QuickBooks line item').trim(),
        quantity,
        unitCost: `$${unitCost.toFixed(2)}`,
        total: `$${amount.toFixed(2)}`,
      };
    })
    .filter((item) => item.description && normalizeMoney(item.total) > 0)
    .slice(0, 30);
}

function mapQuickBooksInvoiceToValen(quickBooksInvoice = {}, customer = null) {
  const totalAmount = normalizeMoney(quickBooksInvoice.TotalAmt);
  const publicId = invoicePublicIdFromQuickBooksInvoice(quickBooksInvoice);
  const description = invoiceDescriptionFromQuickBooksInvoice(quickBooksInvoice);
  const lineItems = invoiceLineItemsFromQuickBooksInvoice(quickBooksInvoice);

  return compactObject({
    publicId,
    customerId: customer?.id || null,
    customerName: quickBooksInvoice.CustomerRef?.name || customer?.name || 'QuickBooks Customer',
    status: localStatusFromQuickBooksInvoice(quickBooksInvoice, 'Ready'),
    value: `$${totalAmount.toFixed(2)}`,
    amountCents: Math.round(totalAmount * 100),
    terms: quickBooksInvoice.SalesTermRef?.name || (quickBooksInvoice.DueDate ? `Due ${quickBooksInvoice.DueDate}` : 'Net 15'),
    note: quickBooksInvoice.PrivateNote || null,
    problemDescription: description,
    workDone: description,
    lineItems,
    notes: quickBooksInvoice.PrivateNote || null,
    billingSource: 'quickbooks',
    quickBooksInvoiceId: quickBooksInvoice.Id ? String(quickBooksInvoice.Id) : null,
    quickBooksSyncToken: quickBooksInvoice.SyncToken ? String(quickBooksInvoice.SyncToken) : null,
    quickBooksSyncStatus: 'SYNCED',
    quickBooksLastSyncedAt: new Date(),
    ...quickBooksPaymentData(quickBooksInvoice),
  });
}

async function existingCustomersByQuickBooksId(companyId) {
  const customers = await prisma.customer.findMany({
    where: {
      companyId,
      quickBooksCustomerId: { not: null },
    },
    select: {
      id: true,
      name: true,
      quickBooksCustomerId: true,
    },
  });

  return new Map(customers.map((customer) => [customer.quickBooksCustomerId, customer]));
}

function quickBooksInvoiceImportAction(mapped, existingInvoices) {
  const byQuickBooksId = mapped.quickBooksInvoiceId
    ? existingInvoices.find((invoice) => invoice.quickBooksInvoiceId === mapped.quickBooksInvoiceId)
    : null;
  if (byQuickBooksId) return { action: 'update', existingInvoice: byQuickBooksId, matchReason: 'QuickBooks ID' };

  const byPublicId = existingInvoices.find((invoice) => normalizeMatchValue(invoice.publicId) === normalizeMatchValue(mapped.publicId));
  if (byPublicId) return { action: 'possible_duplicate', existingInvoice: byPublicId, matchReason: 'invoice number' };

  return { action: 'create', existingInvoice: null, matchReason: null };
}

function publicInvoiceImportRow(mapped, action, existingInvoice, matchReason) {
  return {
    action,
    matchReason,
    quickBooksInvoiceId: mapped.quickBooksInvoiceId,
    quickBooksSyncToken: mapped.quickBooksSyncToken,
    publicId: mapped.publicId,
    customerName: mapped.customerName,
    status: mapped.status,
    value: mapped.value,
    paymentStatus: mapped.paymentStatus,
    quickBooksBalance: mapped.quickBooksBalance,
    quickBooksTotalAmount: mapped.quickBooksTotalAmount,
    existingInvoice: existingInvoice
      ? {
          id: existingInvoice.id,
          publicId: existingInvoice.publicId,
          customerName: existingInvoice.customerName,
        }
      : null,
  };
}

async function quickBooksInvoiceImportRows(companyId, options = {}) {
  const selectedIds = selectedQuickBooksInvoiceIdSet(options);
  const quickBooksInvoices = (await listQuickBooksInvoices(companyId, options))
    .filter((invoice) => !selectedIds || selectedIds.has(String(invoice.Id || '')));
  const customersByQuickBooksId = await existingCustomersByQuickBooksId(companyId);
  const existingInvoices = await prisma.invoice.findMany({
    where: { companyId },
    select: {
      id: true,
      publicId: true,
      customerName: true,
      quickBooksInvoiceId: true,
    },
  });

  return quickBooksInvoices
    .map((quickBooksInvoice) => mapQuickBooksInvoiceToValen(
      quickBooksInvoice,
      customersByQuickBooksId.get(String(quickBooksInvoice.CustomerRef?.value || '')),
    ))
    .filter((invoice) => invoice.publicId && invoice.quickBooksInvoiceId)
    .map((mapped) => {
      const { action, existingInvoice, matchReason } = quickBooksInvoiceImportAction(mapped, existingInvoices);
      return {
        mapped,
        row: publicInvoiceImportRow(mapped, action, existingInvoice, matchReason),
        existingInvoice,
      };
    });
}

function invoiceImportSummary(rows) {
  return rows.reduce(
    (counts, row) => ({
      total: counts.total + 1,
      create: counts.create + (row.action === 'create' ? 1 : 0),
      update: counts.update + (row.action === 'update' ? 1 : 0),
      possibleDuplicate: counts.possibleDuplicate + (row.action === 'possible_duplicate' ? 1 : 0),
      skip: counts.skip + (['skip', 'possible_duplicate'].includes(row.action) ? 1 : 0),
    }),
    { total: 0, create: 0, update: 0, possibleDuplicate: 0, skip: 0 },
  );
}

async function previewQuickBooksInvoiceImport(companyId, options = {}) {
  const importRows = await quickBooksInvoiceImportRows(companyId, options);
  const rows = importRows.map((item) => item.row);

  return {
    summary: invoiceImportSummary(rows),
    rows,
    hasMore: rows.length >= Number(options.limit || invoiceImportPageSize),
  };
}

function invoiceImportData(mapped, existingInvoice = null) {
  const now = new Date();
  const data = {
    customerId: mapped.customerId || null,
    customerName: mapped.customerName,
    status: mapped.status,
    value: mapped.value,
    amountCents: mapped.amountCents,
    terms: mapped.terms,
    note: mapped.note || null,
    problemDescription: mapped.problemDescription || null,
    workDone: mapped.workDone || null,
    notes: mapped.notes || null,
    lineItems: mapped.lineItems || [],
    billingSource: 'quickbooks',
    quickBooksInvoiceId: mapped.quickBooksInvoiceId,
    quickBooksSyncToken: mapped.quickBooksSyncToken || null,
    quickBooksSyncStatus: 'SYNCED',
    quickBooksLastSyncedAt: now,
    quickBooksBalance: mapped.quickBooksBalance,
    quickBooksTotalAmount: mapped.quickBooksTotalAmount,
    quickBooksPaidAt: mapped.quickBooksPaidAt || null,
    paymentStatus: mapped.paymentStatus,
  };

  if (!existingInvoice) data.publicId = mapped.publicId;
  return data;
}

function normalizeQuickBooksActionError(error, fallbackMessage = 'QuickBooks action failed') {
  if (error.status) return error;

  const wrapped = new Error(error.message || fallbackMessage);
  wrapped.status = 502;
  wrapped.cause = error;
  return wrapped;
}

async function importQuickBooksInvoices(companyId, options = {}) {
  if (activeInvoiceImports.has(companyId)) {
    const error = new Error('QuickBooks invoice import already in progress');
    error.status = 409;
    throw error;
  }

  activeInvoiceImports.add(companyId);
  try {
    const importRows = await quickBooksInvoiceImportRows(companyId, options);
    const created = [];
    const updated = [];
    const skipped = [];

    for (const { mapped, row, existingInvoice } of importRows) {
      if (row.action === 'possible_duplicate') {
        skipped.push(row);
        continue;
      }

      if (row.action === 'update' && existingInvoice) {
        const invoice = await prisma.invoice.update({
          where: { id: existingInvoice.id },
          data: invoiceImportData(mapped, existingInvoice),
        });
        updated.push(publicInvoiceImportRow(mapped, 'update', invoice, row.matchReason));
        continue;
      }

      const invoice = await prisma.invoice.create({
        data: {
          ...invoiceImportData(mapped),
          companyId,
        },
      });
      created.push(publicInvoiceImportRow(mapped, 'create', invoice, null));
    }

    return {
      summary: {
        total: created.length + updated.length + skipped.length,
        create: created.length,
        update: updated.length,
        possibleDuplicate: skipped.filter((row) => row.action === 'possible_duplicate').length,
        skip: skipped.length,
      },
      created,
      updated,
      skipped,
    };
  } finally {
    activeInvoiceImports.delete(companyId);
  }
}

function customerImportData(mapped, existingCustomer = null) {
  const now = new Date();
  const imported = {
    ...mapped,
    quickBooksLastSyncedAt: now,
  };

  if (!existingCustomer) return imported;

  const data = {
    quickBooksCustomerId: imported.quickBooksCustomerId,
    quickBooksSyncToken: imported.quickBooksSyncToken || null,
    quickBooksSyncStatus: 'SYNCED',
    quickBooksLastSyncedAt: now,
  };

  for (const field of ['name', 'contactName', 'email', 'phone', 'address', 'city', 'state', 'zip', 'notes']) {
    if (String(imported[field] || '').trim()) data[field] = imported[field];
  }

  return data;
}

async function importQuickBooksCustomers(companyId, options = {}) {
  if (activeCustomerImports.has(companyId)) {
    const error = new Error('QuickBooks customer import already in progress');
    error.status = 409;
    throw error;
  }

  activeCustomerImports.add(companyId);
  try {
    const selectedIds = selectedQuickBooksCustomerIdSet(options);
    const quickBooksCustomers = (await listQuickBooksCustomers(companyId, options))
      .filter((customer) => !selectedIds || selectedIds.has(String(customer.Id || '')));
    const existingCustomers = await prisma.customer.findMany({
      where: { companyId },
    });
    const created = [];
    const updated = [];
    const skipped = [];

    for (const quickBooksCustomer of quickBooksCustomers) {
      const mapped = mapQuickBooksCustomerToValen(quickBooksCustomer);
      if (!mapped.name || !mapped.quickBooksCustomerId) {
        skipped.push({ name: mapped.name || 'Unnamed customer', reason: 'Missing QuickBooks customer id or name' });
        continue;
      }

      const { action, existingCustomer, matchReason } = quickBooksImportAction(mapped, existingCustomers);
      if (action === 'possible_duplicate') {
        skipped.push(publicCustomerImportRow(mapped, 'possible_duplicate', existingCustomer, matchReason));
        continue;
      }

      if (action === 'update' && existingCustomer) {
        const customer = await prisma.customer.update({
          where: { id: existingCustomer.id },
          data: customerImportData(mapped, existingCustomer),
        });
        Object.assign(existingCustomer, customer);
        updated.push(publicCustomerImportRow(mapped, 'update', customer, matchReason));
        continue;
      }

      const customer = await prisma.customer.create({
        data: {
          ...customerImportData(mapped),
          companyId,
        },
      });
      existingCustomers.push(customer);
      created.push(publicCustomerImportRow(mapped, 'create', customer, null));
    }

    return {
      summary: {
        total: created.length + updated.length + skipped.length,
        create: created.length,
        update: updated.length,
        possibleDuplicate: skipped.filter((row) => row.action === 'possible_duplicate').length,
        skip: skipped.length,
      },
      created,
      updated,
      skipped,
    };
  } finally {
    activeCustomerImports.delete(companyId);
  }
}

function buildQuickBooksInvoicePayload(invoice, customerRef, itemRef) {
  const amount = normalizeInvoiceAmount(invoice);
  const lineItems = invoiceLineItems(invoice);
  const lines = lineItems.length
    ? lineItems.map((item) => ({
        Amount: item.amount,
        Description: item.description,
        DetailType: 'SalesItemLineDetail',
        SalesItemLineDetail: {
          ItemRef: itemRef,
          Qty: item.quantity,
          UnitPrice: item.unitPrice,
        },
      }))
    : [
        {
          Amount: amount,
          Description: quickBooksInvoiceDescription(invoice),
          DetailType: 'SalesItemLineDetail',
          SalesItemLineDetail: {
            ItemRef: itemRef,
            Qty: 1,
            UnitPrice: amount,
          },
        },
      ];

  return {
    CustomerRef: customerRef,
    Line: lines,
    PrivateNote: [
      invoice.publicId ? `Valen invoice ${invoice.publicId}` : null,
      invoice.sourceJobId ? `Source ${industryConfig.jobLabel.toLowerCase()} ${invoice.sourceJobId}` : null,
      invoice.notes || invoice.note || null,
    ].filter(Boolean).join('\n'),
  };
}

async function quickBooksInvoicePayload(companyId, invoice) {
  const customerRef = await ensureQuickBooksCustomer(companyId, invoice);
  const itemRef = await ensureQuickBooksServiceItem(companyId);

  return buildQuickBooksInvoicePayload(invoice, customerRef, itemRef);
}

async function createQuickBooksInvoice(companyId, invoice) {
  const data = await quickBooksApiRequest(companyId, '/invoice', {
    method: 'POST',
    query: { minorversion: 75 },
    body: await quickBooksInvoicePayload(companyId, invoice),
  });

  return data?.Invoice;
}

async function getQuickBooksInvoice(companyId, quickBooksInvoiceId) {
  const data = await quickBooksApiRequest(companyId, `/invoice/${quickBooksInvoiceId}`, {
    query: { minorversion: 75 },
  });

  return data?.Invoice;
}

async function getQuickBooksPayment(companyId, quickBooksPaymentId) {
  const data = await quickBooksApiRequest(companyId, `/payment/${quickBooksPaymentId}`, {
    query: { minorversion: 75 },
  });

  return data?.Payment;
}

function moneyNumber(value) {
  const numeric = Number(value);
  return Number.isFinite(numeric) ? numeric : null;
}

function moneyString(value) {
  const numeric = moneyNumber(value);
  return numeric === null ? null : numeric.toFixed(2);
}

function paymentStatusFromQuickBooksInvoice(quickBooksInvoice) {
  const txnStatus = String(quickBooksInvoice?.TxnStatus || '').toLowerCase();
  const balance = moneyNumber(quickBooksInvoice?.Balance);
  const total = moneyNumber(quickBooksInvoice?.TotalAmt);

  if (txnStatus.includes('void')) return 'VOID';
  if (txnStatus.includes('delete')) return 'DELETED';
  if (balance !== null && balance <= 0 && (total === null || total > 0)) return 'PAID';
  if (balance !== null && total !== null && balance > 0 && balance < total) return 'PARTIAL';
  return 'UNPAID';
}

function quickBooksPaymentData(quickBooksInvoice, invoice = {}) {
  const paymentStatus = paymentStatusFromQuickBooksInvoice(quickBooksInvoice);

  return {
    quickBooksBalance: moneyString(quickBooksInvoice?.Balance),
    quickBooksTotalAmount: moneyString(quickBooksInvoice?.TotalAmt),
    quickBooksPaidAt:
      paymentStatus === 'PAID'
        ? invoice.quickBooksPaidAt || new Date()
        : null,
    paymentStatus,
  };
}

function localStatusFromQuickBooksInvoice(quickBooksInvoice, currentStatus) {
  const txnStatus = String(quickBooksInvoice?.TxnStatus || '').toLowerCase();
  const emailStatus = String(quickBooksInvoice?.EmailStatus || '').toLowerCase();
  const paymentStatus = paymentStatusFromQuickBooksInvoice(quickBooksInvoice);

  if (txnStatus.includes('void') || txnStatus.includes('delete')) {
    return 'Blocked';
  }

  if (paymentStatus === 'PAID') {
    return 'Paid';
  }

  if (['PARTIAL', 'UNPAID'].includes(paymentStatus) && currentStatus === 'Paid') {
    return 'Sent';
  }

  if (emailStatus === 'emailsent') {
    return 'Sent';
  }

  return currentStatus;
}

async function refreshInvoiceFromMockQuickBooks(companyId, invoice) {
  await requireMockConnection(companyId);

  const quickBooksInvoice = {
    Id: invoice.quickBooksInvoiceId,
    SyncToken: String(Number(invoice.quickBooksSyncToken || 0) + 1),
    Balance: normalizeInvoiceAmount(invoice),
    TotalAmt: normalizeInvoiceAmount(invoice),
  };

  const updated = await prisma.invoice.update({
    where: { id: invoice.id },
    data: {
      quickBooksSyncToken: quickBooksInvoice.SyncToken,
      quickBooksSyncStatus: 'SYNCED',
      quickBooksLastSyncedAt: new Date(),
      ...quickBooksPaymentData(quickBooksInvoice, invoice),
    },
  });

  return { invoice: updated, quickBooksInvoice };
}

async function refreshInvoiceFromQuickBooks(companyId, invoiceId) {
  const invoice = await prisma.invoice.findFirst({
    where: { id: invoiceId, companyId },
  });

  if (!invoice) {
    const error = new Error('Invoice not found');
    error.status = 404;
    throw error;
  }

  if (!invoice.quickBooksInvoiceId) {
    const error = new Error('Invoice has not been sent to QuickBooks');
    error.status = 409;
    throw error;
  }

  try {
    if (quickBooksMockMode()) {
      return refreshInvoiceFromMockQuickBooks(companyId, invoice);
    }

    const quickBooksInvoice = await getQuickBooksInvoice(companyId, invoice.quickBooksInvoiceId);

    if (!quickBooksInvoice?.Id) {
      const error = new Error('QuickBooks invoice refresh failed');
      error.status = 502;
      throw error;
    }

    const updated = await prisma.invoice.update({
      where: { id: invoice.id },
      data: {
        status: localStatusFromQuickBooksInvoice(quickBooksInvoice, invoice.status),
        quickBooksSyncToken: quickBooksInvoice.SyncToken || invoice.quickBooksSyncToken,
        quickBooksSyncStatus: 'SYNCED',
        quickBooksLastSyncedAt: new Date(),
        ...quickBooksPaymentData(quickBooksInvoice, invoice),
      },
    });

    return { invoice: updated, quickBooksInvoice };
  } catch (error) {
    const notFound = error.status === 404 ||
      error.quickBooks?.Fault?.Error?.some((item) => String(item?.code) === '610');

    if (notFound) {
      const updated = await prisma.invoice.update({
        where: { id: invoice.id },
        data: {
          quickBooksSyncStatus: 'DELETED',
          quickBooksLastSyncedAt: new Date(),
          paymentStatus: 'DELETED',
        },
      });
      return { invoice: updated, quickBooksInvoice: null, deleted: true };
    }

    await prisma.invoice.update({
      where: { id: invoice.id },
      data: {
        quickBooksSyncStatus: 'ERROR',
      },
    });
    throw error;
  }
}

async function handleQuickBooksInvoiceWebhookEvent(companyId, quickBooksInvoiceId, operation) {
  const invoice = await prisma.invoice.findFirst({
    where: {
      companyId,
      quickBooksInvoiceId: String(quickBooksInvoiceId || ''),
    },
  });

  if (!invoice) {
    return { handled: false, reason: 'invoice_not_found' };
  }

  const normalizedOperation = String(operation || '').toLowerCase();
  if (['delete', 'void'].includes(normalizedOperation)) {
    const updated = await prisma.invoice.update({
      where: { id: invoice.id },
      data: {
        status: 'Blocked',
        quickBooksSyncStatus: normalizedOperation === 'delete' ? 'DELETED' : 'SYNCED',
        paymentStatus: normalizedOperation === 'delete' ? 'DELETED' : 'VOID',
        quickBooksLastSyncedAt: new Date(),
      },
    });
    return { handled: true, invoice: updated };
  }

  const refreshed = await refreshInvoiceFromQuickBooks(companyId, invoice.id);
  return { handled: true, invoice: refreshed.invoice };
}

function linkedInvoiceRefsFromQuickBooksPayment(payment) {
  const refs = new Map();

  for (const line of payment?.Line || []) {
    for (const linkedTxn of line.LinkedTxn || []) {
      if (String(linkedTxn?.TxnType || '').toLowerCase() === 'invoice' && linkedTxn?.TxnId) {
        const quickBooksInvoiceId = String(linkedTxn.TxnId);
        const currentAmount = Number(refs.get(quickBooksInvoiceId)?.amount || 0);
        const lineAmount = Number(line.Amount || 0);
        refs.set(quickBooksInvoiceId, {
          quickBooksInvoiceId,
          amount: Number.isFinite(lineAmount) ? String(currentAmount + lineAmount) : null,
        });
      }
    }
  }

  return [...refs.values()];
}

async function persistQuickBooksPaymentInvoiceLinks(companyId, payment, operation) {
  const quickBooksPaymentId = payment?.Id ? String(payment.Id) : null;

  if (!quickBooksPaymentId) {
    return { activeLinks: [], removedLinks: [], skippedCount: 1 };
  }

  const linkedRefs = linkedInvoiceRefsFromQuickBooksPayment(payment);
  const activeInvoiceIds = linkedRefs.map((ref) => ref.quickBooksInvoiceId);
  const activeLinks = [];
  let skippedCount = 0;

  for (const ref of linkedRefs) {
    const invoice = await prisma.invoice.findFirst({
      where: { companyId, quickBooksInvoiceId: ref.quickBooksInvoiceId },
      select: { id: true },
    });

    if (!invoice) {
      skippedCount += 1;
    }

    const link = await prisma.quickBooksPaymentInvoiceLink.upsert({
      where: {
        companyId_quickBooksPaymentId_quickBooksInvoiceId: {
          companyId,
          quickBooksPaymentId,
          quickBooksInvoiceId: ref.quickBooksInvoiceId,
        },
      },
      create: {
        companyId,
        quickBooksPaymentId,
        quickBooksInvoiceId: ref.quickBooksInvoiceId,
        invoiceId: invoice?.id || null,
        paymentSyncToken: payment?.SyncToken ? String(payment.SyncToken) : null,
        amount: ref.amount,
        operation: operation || null,
      },
      update: {
        invoiceId: invoice?.id || null,
        paymentSyncToken: payment?.SyncToken ? String(payment.SyncToken) : null,
        amount: ref.amount,
        operation: operation || null,
        deletedAt: null,
        lastSeenAt: new Date(),
      },
    });

    activeLinks.push(link);
  }

  const removedLinks = await prisma.quickBooksPaymentInvoiceLink.findMany({
    where: {
      companyId,
      quickBooksPaymentId,
      deletedAt: null,
      quickBooksInvoiceId: { notIn: activeInvoiceIds.length ? activeInvoiceIds : [''] },
    },
  });

  if (removedLinks.length) {
    await prisma.quickBooksPaymentInvoiceLink.updateMany({
      where: {
        id: { in: removedLinks.map((link) => link.id) },
      },
      data: {
        operation: 'unlink',
        deletedAt: new Date(),
        lastSeenAt: new Date(),
      },
    });
  }

  return { activeLinks, removedLinks, skippedCount };
}

async function refreshInvoicesForPaymentLinks(companyId, links) {
  let handled = 0;
  let skipped = 0;
  const refreshedInvoiceIds = new Set();

  for (const link of links) {
    let invoice = null;

    if (link.invoiceId) {
      invoice = await prisma.invoice.findFirst({
        where: { id: link.invoiceId, companyId },
        select: { id: true },
      });
    }

    if (!invoice) {
      invoice = await prisma.invoice.findFirst({
        where: { companyId, quickBooksInvoiceId: link.quickBooksInvoiceId },
        select: { id: true },
      });
    }

    if (!invoice || refreshedInvoiceIds.has(invoice.id)) {
      skipped += invoice ? 0 : 1;
      continue;
    }

    await refreshInvoiceFromQuickBooks(companyId, invoice.id);
    refreshedInvoiceIds.add(invoice.id);
    handled += 1;
  }

  return { handledCount: handled, skippedCount: skipped };
}

async function handleQuickBooksPaymentWebhookEvent(companyId, quickBooksPaymentId, operation) {
  const normalizedOperation = String(operation || '').toLowerCase();

  if (normalizedOperation === 'delete') {
    const existingLinks = await prisma.quickBooksPaymentInvoiceLink.findMany({
      where: {
        companyId,
        quickBooksPaymentId: String(quickBooksPaymentId),
        deletedAt: null,
      },
    });

    if (!existingLinks.length) {
      logger.warn({
        companyId,
        quickBooksPaymentId,
        operation: normalizedOperation,
      }, 'QuickBooks payment delete webhook had no persisted invoice links');
      return {
        handled: false,
        handledCount: 0,
        skippedCount: 1,
        reason: 'payment_delete_no_linked_invoices_manual_review',
        suppressFallback: true,
      };
    }

    await prisma.quickBooksPaymentInvoiceLink.updateMany({
      where: {
        id: { in: existingLinks.map((link) => link.id) },
      },
      data: {
        operation: 'delete',
        deletedAt: new Date(),
        lastSeenAt: new Date(),
      },
    });

    const result = await refreshInvoicesForPaymentLinks(companyId, existingLinks);
    return {
      handled: result.handledCount > 0,
      handledCount: result.handledCount,
      skippedCount: result.skippedCount,
      reason: result.handledCount ? null : 'linked_invoices_not_found',
    };
  }

  const payment = await getQuickBooksPayment(companyId, quickBooksPaymentId);
  const { activeLinks, removedLinks, skippedCount } = await persistQuickBooksPaymentInvoiceLinks(
    companyId,
    payment,
    normalizedOperation,
  );
  const result = await refreshInvoicesForPaymentLinks(companyId, [...activeLinks, ...removedLinks]);
  const skipped = skippedCount + result.skippedCount;

  return {
    handled: result.handledCount > 0,
    handledCount: result.handledCount,
    skippedCount: skipped,
    reason: result.handledCount ? null : 'payment_linked_invoices_not_found',
  };
}

async function refreshPaidInvoiceCandidates(companyId, emptyReason = 'no_candidate_invoices') {
  const candidates = await prisma.invoice.findMany({
    where: {
      companyId,
      quickBooksInvoiceId: { not: null },
      paymentStatus: { in: ['PAID', 'PARTIAL'] },
    },
    orderBy: { quickBooksLastSyncedAt: 'desc' },
    take: 25,
  });
  let handled = 0;
  let skipped = 0;

  for (const invoice of candidates) {
    try {
      await refreshInvoiceFromQuickBooks(companyId, invoice.id);
      handled += 1;
    } catch {
      skipped += 1;
    }
  }

  return {
    handled: handled > 0,
    handledCount: handled,
    skippedCount: skipped,
    reason: handled ? null : emptyReason,
  };
}

async function processQuickBooksWebhookNotification(notification) {
  const realmId = notification?.realmId;
  const connection = await findConnectionByRealmId(realmId);
  const events = [];

  if (!connection) {
    return { handled: 0, skipped: 1, reason: 'connection_not_found', realmId, events };
  }

  const entities = notification?.dataChangeEvent?.entities || [];
  let handled = 0;
  let skipped = 0;
  let allowFallback = true;

  for (const entity of entities) {
    const entityName = String(entity?.name || '').toLowerCase();

    if (entityName === 'invoice') {
      const result = await handleQuickBooksInvoiceWebhookEvent(
        connection.companyId,
        entity.id,
        entity.operation,
      );
      events.push({
        name: entity.name,
        id: entity.id,
        operation: entity.operation,
        handled: Boolean(result.handled),
        reason: result.reason || null,
      });
      if (result.handled) handled += 1;
      else skipped += 1;
      continue;
    }

    if (entityName === 'payment') {
      const result = await handleQuickBooksPaymentWebhookEvent(
        connection.companyId,
        entity.id,
        entity.operation,
      );
      events.push({
        name: entity.name,
        id: entity.id,
        operation: entity.operation,
        handled: Boolean(result.handled),
        reason: result.reason || null,
        handledCount: result.handledCount || 0,
        skippedCount: result.skippedCount || 0,
      });
      if (result.suppressFallback) allowFallback = false;
      handled += result.handledCount || (result.handled ? 1 : 0);
      skipped += result.skippedCount || (result.handled ? 0 : 1);
      continue;
    }

    events.push({
      name: entity.name,
      id: entity.id,
      operation: entity.operation,
      handled: false,
      reason: 'unsupported_entity',
    });
    skipped += 1;
  }

  if (handled === 0 && allowFallback) {
    const fallback = await refreshPaidInvoiceCandidates(
      connection.companyId,
      'notification_no_direct_invoice_match',
    );
    events.push({
      name: 'PaidInvoiceFallback',
      handled: Boolean(fallback.handled),
      reason: fallback.reason || null,
      handledCount: fallback.handledCount || 0,
      skippedCount: fallback.skippedCount || 0,
    });
    handled += fallback.handledCount || 0;
    skipped += fallback.skippedCount || 0;
  }

  return { handled, skipped, realmId, events };
}

async function processQuickBooksWebhookPayload(payload) {
  const notifications = payload?.eventNotifications || [];
  const results = [];

  for (const notification of notifications) {
    results.push(await processQuickBooksWebhookNotification(notification));
  }

  return {
    notifications: notifications.length,
    handled: results.reduce((sum, result) => sum + (result.handled || 0), 0),
    skipped: results.reduce((sum, result) => sum + (result.skipped || 0), 0),
    results,
  };
}

function realmIdsFromWebhookPayload(payload) {
  return [
    ...new Set(
      (payload?.eventNotifications || [])
        .map((notification) => String(notification?.realmId || '').trim())
        .filter(Boolean),
    ),
  ];
}

async function enqueueQuickBooksWebhookEvent(payload, transactionId = null) {
  return prisma.quickBooksWebhookEvent.create({
    data: {
      transactionId,
      realmIds: realmIdsFromWebhookPayload(payload),
      payload: payload || {},
    },
  });
}

async function processQuickBooksWebhookEvent(eventId) {
  const event = await prisma.quickBooksWebhookEvent.findUnique({
    where: { id: eventId },
  });

  if (!event || event.status === 'PROCESSED') {
    return null;
  }

  if (event.attempts >= webhookMaxAttempts) {
    return prisma.quickBooksWebhookEvent.update({
      where: { id: event.id },
      data: {
        status: 'FAILED',
        lastError: event.lastError || 'QuickBooks webhook event exceeded retry limit',
      },
    });
  }

  const staleProcessingCutoff = new Date(Date.now() - webhookStaleProcessingMs);
  const claimed = await prisma.quickBooksWebhookEvent.updateMany({
    where: {
      id: event.id,
      attempts: { lt: webhookMaxAttempts },
      OR: [
        { status: { in: ['PENDING', 'FAILED'] } },
        {
          status: 'PROCESSING',
          processingAt: { lt: staleProcessingCutoff },
        },
      ],
    },
    data: {
      status: 'PROCESSING',
      attempts: { increment: 1 },
      processingAt: new Date(),
      lastError: null,
    },
  });

  if (claimed.count === 0) {
    return null;
  }

  try {
    const result = await processQuickBooksWebhookPayloadForEvent(event.payload);

    return prisma.quickBooksWebhookEvent.update({
      where: { id: event.id },
      data: {
        status: 'PROCESSED',
        result,
        processedAt: new Date(),
        lastError: null,
      },
    });
  } catch (error) {
    return prisma.quickBooksWebhookEvent.update({
      where: { id: event.id },
      data: {
        status: 'FAILED',
        lastError: error.message || 'QuickBooks webhook processing failed',
      },
    });
  }
}

async function processPendingQuickBooksWebhookEvents(limit = 10) {
  const staleProcessingCutoff = new Date(Date.now() - webhookStaleProcessingMs);
  const events = await prisma.quickBooksWebhookEvent.findMany({
    where: {
      attempts: { lt: webhookMaxAttempts },
      OR: [
        { status: { in: ['PENDING', 'FAILED'] } },
        {
          status: 'PROCESSING',
          processingAt: { lt: staleProcessingCutoff },
        },
      ],
    },
    orderBy: { receivedAt: 'asc' },
    take: limit,
  });
  const results = [];

  for (const event of events) {
    results.push(await processQuickBooksWebhookEvent(event.id));
  }

  return results;
}

async function syncInvoiceToQuickBooks(companyId, invoiceId) {
  const invoice = await prisma.invoice.findFirst({
    where: { id: invoiceId, companyId },
  });

  if (!invoice) {
    const error = new Error('Invoice not found');
    error.status = 404;
    throw error;
  }

  if (invoice.quickBooksInvoiceId) {
    return {
      invoice,
      quickBooksInvoice: {
        Id: invoice.quickBooksInvoiceId,
        SyncToken: invoice.quickBooksSyncToken,
      },
      alreadySynced: true,
    };
  }

  try {
    await prisma.invoice.update({
      where: { id: invoice.id },
      data: {
        billingSource: 'quickbooks',
        quickBooksSyncStatus: 'SYNCING',
      },
    });

    if (quickBooksMockMode()) {
      return syncInvoiceToMockQuickBooks(companyId, invoice);
    }

    const quickBooksInvoice = await createQuickBooksInvoice(companyId, invoice);

    if (!quickBooksInvoice?.Id) {
      const error = new Error('QuickBooks invoice sync failed');
      error.status = 502;
      throw error;
    }

    const updated = await prisma.invoice.update({
      where: { id: invoice.id },
      data: {
        billingSource: 'quickbooks',
        quickBooksInvoiceId: quickBooksInvoice.Id,
        quickBooksSyncToken: quickBooksInvoice.SyncToken || null,
        quickBooksSyncStatus: 'SYNCED',
        quickBooksLastSyncedAt: new Date(),
        ...quickBooksPaymentData(quickBooksInvoice, invoice),
      },
    });

    return { invoice: updated, quickBooksInvoice, alreadySynced: false };
  } catch (error) {
    try {
      await prisma.invoice.update({
        where: { id: invoice.id },
        data: {
          billingSource: 'quickbooks',
          quickBooksSyncStatus: 'ERROR',
        },
      });
    } catch (updateError) {
      logger.error({ err: updateError, invoiceId: invoice.id }, 'Failed to mark invoice QuickBooks sync error');
    }

    throw normalizeQuickBooksActionError(error, 'Could not send invoice to QuickBooks');
  }
}

module.exports = {
  quickBooksConfigured,
  quickBooksMockMode,
  hashStateToken,
  createStateToken,
  authorizationUrl,
  exchangeAuthorizationCode,
  refreshToken,
  connectionDataFromTokenResponse,
  publicConnection,
  findConnection,
  findConnectionByRealmId,
  saveConnectionFromTokenResponse,
  saveMockConnection,
  mockConnectUrl,
  disconnectConnection,
  refreshConnection,
  getUsableConnection,
  quickBooksQuery,
  quickBooksApiRequest,
  ensureQuickBooksCustomer,
  previewQuickBooksCustomerImport,
  importQuickBooksCustomers,
  previewQuickBooksInvoiceImport,
  importQuickBooksInvoices,
  ensureQuickBooksServiceItem,
  buildQuickBooksInvoicePayload,
  quickBooksInvoicePayload,
  getQuickBooksInvoice,
  getQuickBooksPayment,
  syncInvoiceToQuickBooks,
  refreshInvoiceFromQuickBooks,
  processQuickBooksWebhookPayload,
  enqueueQuickBooksWebhookEvent,
  processQuickBooksWebhookEvent,
  processPendingQuickBooksWebhookEvents,
  _test: {
    setQuickBooksTestOverrides,
    resetQuickBooksTestOverrides,
    mapQuickBooksCustomerToValen,
    quickBooksImportAction,
    nameSimilarity,
    selectedQuickBooksCustomerIdSet,
    mapQuickBooksInvoiceToValen,
    quickBooksInvoiceImportAction,
    selectedQuickBooksInvoiceIdSet,
    buildQuickBooksInvoicePayload,
    paymentStatusFromQuickBooksInvoice,
    quickBooksPaymentData,
    localStatusFromQuickBooksInvoice,
    linkedInvoiceRefsFromQuickBooksPayment,
    persistQuickBooksPaymentInvoiceLinks,
    handleQuickBooksPaymentWebhookEvent,
    webhookStaleProcessingMs,
  },
};
