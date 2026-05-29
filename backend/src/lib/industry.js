const { config } = require('./config');

const industryConfig = {
  industryKey: config.INDUSTRY_KEY,
  appName: config.APP_NAME,
  customerLabel: config.CUSTOMER_LABEL,
  jobLabel: config.JOB_LABEL,
  technicianLabel: config.TECHNICIAN_LABEL,
  estimateDefaultName: config.ESTIMATE_DEFAULT_NAME,
  serviceItemName: config.SERVICE_ITEM_NAME,
};

module.exports = { industryConfig };
