/** Grounded underwriting rules for ClearRail Payments. Synthetic example data only. */

export const ACCEPTS = {
  shareable: ["legal_name", "jurisdiction", "entity_status", "ein_verified", "ein_last4", "formation_state", "business_category", "shipping_region", "kyb_tier", "proof_hash"],
  never: ["passport_number", "residential_address", "bank_balance", "ubo_dob", "full_ein"],
};

export const GATEWAY = {
  name: "ClearRail Payments",
  desk: "Payment Gateway — ClearRail Payments",
  hours: "Monday to Friday, 8:00 to 18:00",
  phone: "555-0164",
};

export const RULES = {
  allowed_status: "Active",
  allowed_jurisdictions: ["Wyoming LLC", "Delaware LLC", "Wyoming", "Delaware"],
  allowed_categories: ["E-commerce Retail", "Wholesale Trade"],
  tiers: {
    preferred: { tier: "Preferred", fee: "2.4% + $0.30", note: "Active US LLC, verified EIN, e-commerce retail." },
    standard: { tier: "Standard", fee: "2.9% + $0.30", note: "Active entity with a verified EIN in an allowed category." },
    declined: { tier: "Declined", fee: "none", note: "The entity is inactive, the EIN is missing, or the category is outside underwriting." },
  },
};

export const SLOTS = [
  { id: "uw-mon-am", day: "Monday", window: "09:00–11:00", open: true },
  { id: "uw-tue-pm", day: "Tuesday", window: "13:00–15:00", open: true },
  { id: "uw-wed-am", day: "Wednesday", window: "09:00–11:00", open: false },
  { id: "uw-thu-pm", day: "Thursday", window: "14:00–16:00", open: true },
];
