export const refrigerantEventTypeLabels = {
  ADDED: "Test Recorded",
  RECOVERED: "Recovered",
  TRANSFERRED: "Transferred",
  LEAK_INSPECTION: "Annual Test",
  REPAIR: "Repair",
  VERIFICATION_TEST: "Verification Test",
  DISPOSAL: "Disposal",
};

export const refrigerantEventTypeHints = {
  ADDED: "Initial test or annual certification",
  RECOVERED: "Repair or retest record",
  TRANSFERRED: "Document filed with authority",
  LEAK_INSPECTION: "Inspection result",
  REPAIR: "Repair work",
  VERIFICATION_TEST: "Retest or verification",
  DISPOSAL: "Assembly removed",
};

export const refrigerantLeakRateMethodLabels = {
  rolling_365: "Rolling 365-Day Review",
  annualizing: "Annual Compliance Method",
};

export const refrigerantCylinderStatusLabels = {
  available: "Available",
  in_use: "In Use",
  empty: "Empty",
  sent_for_reclaim: "Sent for Calibration",
  disposed: "Disposed",
  lost: "Lost",
};

export const refrigerantComplianceEventTypes = new Set(["LEAK_INSPECTION", "VERIFICATION_TEST"]);

export const refrigerantAttachmentTypes = [
  {
    key: "invoice",
    label: "Invoice",
    helper: "Plumbing invoice, parts invoice, or parts or permit record.",
  },
  {
    key: "photo",
    label: "Photo",
    helper: "Assembly tag, installation location, repair work, or field condition photo.",
  },
  {
    key: "cylinder_receipt",
    label: "Test Kit Record",
    helper: "Repair or retest record tag, disposal manifest, or reclaim receipt.",
  },
  {
    key: "leak_inspection_proof",
    label: "Annual Test Proof",
    helper: "Backflow test form, verification result, or technician signoff.",
  },
];
