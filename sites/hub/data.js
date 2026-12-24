/** Grounded KYB catalog for the Open Handoff vault. Facts live here, not in agent instructions. */

export const HUB = {
  name: "Open Handoff",
  desk: "KYB Vault & Intake Hub",
  hours: "Monday to Friday, 9:00 to 17:00",
  phone: "555-0140",
};

export const NEEDS = [
  {
    id: "payment-onboarding",
    title: "Open a payment account",
    summary: "A US LLC that needs merchant underwriting from an independent payment gateway.",
  },
  {
    id: "trade-account",
    title: "Open a wholesale trade account",
    summary: "A US LLC that needs Net-30 trade credit from an independent supplier.",
  },
  {
    id: "both-accounts",
    title: "Qualify once for both",
    summary: "Share approved compliance fields with the payment gateway and the wholesale supplier.",
  },
];

export const FIELD_CATALOG = {
  legal_name: { label: "Legal name", private: false },
  jurisdiction: { label: "Jurisdiction", private: false },
  entity_status: { label: "Entity status", private: false },
  ein_verified: { label: "EIN verified", private: false },
  ein_last4: { label: "EIN last 4", private: false },
  formation_state: { label: "Formation state", private: false },
  business_category: { label: "Business category", private: false },
  shipping_region: { label: "Shipping region", private: false },
  kyb_tier: { label: "KYB tier", private: false },
  proof_hash: { label: "Proof hash", private: false },
  passport_number: { label: "Passport number", private: true },
  residential_address: { label: "Residential address", private: true },
  bank_balance: { label: "Bank balance", private: true },
  ubo_dob: { label: "Owner date of birth", private: true },
  full_ein: { label: "Full EIN", private: true },
};

export const DEFAULT_SHARE = [
  "legal_name",
  "jurisdiction",
  "entity_status",
  "ein_verified",
  "ein_last4",
  "formation_state",
  "business_category",
  "shipping_region",
  "kyb_tier",
  "proof_hash",
];

export const NEVER_FIELDS = ["passport_number", "residential_address", "bank_balance", "ubo_dob", "full_ein"];

export const SAMPLE_PROFILE = {
  need_id: "both-accounts",
  legal_name: "Northstar Goods LLC",
  jurisdiction: "Wyoming LLC",
  entity_status: "Active",
  ein_verified: "verified",
  ein_last4: "2837",
  formation_state: "Wyoming",
  business_category: "E-commerce Retail",
  shipping_region: "US & EU",
  kyb_tier: "Qualified",
  proof_hash: "7c3e91ab",
  passport_number: "X00000000",
  residential_address: "100 Example Street, Sample City, WY 00000",
  bank_balance: "12500",
  ubo_dob: "1990-01-01",
  full_ein: "99-0412837",
};

export const PEER_PATHS = {
  clearrail_payments: {
    name: "ClearRail Payments",
    label: "Payment Gateway — ClearRail Payments",
    handoff: "gateway/.well-known/handoff.json",
    network: "gateway/clearrail_payments",
    page: "gateway/",
    descriptor: {
      protocol: "open-handoff/v1",
      site: { name: "ClearRail Payments", role: "specialist", network: "clearrail_payments" },
      accepts: [{
        need: "merchant-underwriting",
        shareable_fields: ["legal_name", "jurisdiction", "entity_status", "ein_verified", "ein_last4", "formation_state", "business_category", "shipping_region", "kyb_tier", "proof_hash"],
        never_fields: ["passport_number", "residential_address", "bank_balance", "ubo_dob", "full_ein"],
      }],
    },
  },
  meridian_supply: {
    name: "Meridian Supply Co.",
    label: "Wholesale Supplier — Meridian Supply Co.",
    handoff: "supplier/.well-known/handoff.json",
    network: "supplier/meridian_supply",
    page: "supplier/",
    descriptor: {
      protocol: "open-handoff/v1",
      site: { name: "Meridian Supply Co.", role: "specialist", network: "meridian_supply" },
      accepts: [{
        need: "trade-credit",
        shareable_fields: ["legal_name", "jurisdiction", "entity_status", "business_category", "shipping_region"],
        never_fields: ["passport_number", "residential_address", "bank_balance", "ubo_dob", "full_ein", "ein_verified", "ein_last4"],
      }],
    },
  },
};
