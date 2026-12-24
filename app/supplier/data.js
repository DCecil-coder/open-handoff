/** Grounded trade-credit rules for Meridian Supply Co. Synthetic example data only. */

export const ACCEPTS = {
  shareable: ["legal_name", "jurisdiction", "entity_status", "business_category", "shipping_region"],
  never: ["passport_number", "residential_address", "bank_balance", "ubo_dob", "full_ein", "ein_verified", "ein_last4"],
};

export const SUPPLIER = {
  name: "Meridian Supply Co.",
  desk: "Wholesale Supplier — Meridian Supply Co.",
  hours: "Monday to Friday, 8:30 to 17:30",
  phone: "555-0188",
};

export const RULES = {
  allowed_status: "Active",
  regions: {
    "US & EU": { eligible: true, terms: "Net-30", limit_usd: 25000 },
    US: { eligible: true, terms: "Net-30", limit_usd: 10000 },
    EU: { eligible: true, terms: "Net-30", limit_usd: 8000 },
  },
};
