import { App } from "./script.js";

class SiteActions {
  static registerActions(actions) {
    actions.register(SiteActions.readStateAction());
    actions.register(SiteActions.saveIntakeAction());
    actions.register(SiteActions.discoverPeersAction());
    actions.register(SiteActions.sendHandoffAction());
  }

  static readStateAction() {
    return {
      name: "get_desk_state",
      description: "Read the KYB vault: onboarding needs, the public business profile, names of private fields kept on this page, discovered specialist sites, consent, receipt count and version. Passport number, residential address, bank balance and owner date of birth are never returned. Call it before answering about any of these, and again in each turn that needs it.",
      effect: "read",
      inputSchema: { type: "object", properties: {}, additionalProperties: false },
      execute: () => App.page.getState(),
    };
  }

  static saveIntakeAction() {
    return {
      name: "save_intake",
      description: "Save the business profile on this page. Use a need id from website_get_desk_state when they picked one. Private fields may be stored on the page, but the result returns only the public profile and the names of private fields kept here. Does not contact a specialist. Returns ok false with a reason when the profile cannot be saved.",
      effect: "write",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        properties: {
          need_id: { type: "string", enum: ["payment-onboarding", "trade-account", "both-accounts"] },
          legal_name: { type: "string", maxLength: 80 },
          jurisdiction: { type: "string", maxLength: 40 },
          entity_status: { type: "string", maxLength: 20 },
          ein_verified: { type: "string", maxLength: 20 },
          ein_last4: { type: "string", maxLength: 4 },
          formation_state: { type: "string", maxLength: 40 },
          business_category: { type: "string", maxLength: 40 },
          shipping_region: { type: "string", maxLength: 20 },
          kyb_tier: { type: "string", maxLength: 20 },
          proof_hash: { type: "string", maxLength: 64 },
          passport_number: { type: "string", maxLength: 40 },
          residential_address: { type: "string", maxLength: 120 },
          bank_balance: { type: "string", maxLength: 40 },
          ubo_dob: { type: "string", maxLength: 20 },
          full_ein: { type: "string", maxLength: 20 },
        },
      },
      execute: (args) => App.page.saveIntake(args),
    };
  }

  static discoverPeersAction() {
    return {
      name: "discover_peers",
      description: "List the specialist sites this vault can hand off to, with the needs they accept and the fields they may receive. Does not contact a specialist. Call it before recommending a handoff. A specialist origin is contacted only after the visitor approves.",
      effect: "read",
      inputSchema: { type: "object", properties: {}, additionalProperties: false },
      execute: () => App.page.discoverPeers(),
    };
  }

  static sendHandoffAction() {
    return {
      name: "send_handoff",
      description: "Send a consented handoff package to one specialist. First call website_get_desk_state and website_discover_peers in this turn. The browser asks the visitor to confirm and to choose which fields may travel. Never include passport_number, residential_address, bank_balance or ubo_dob. Returns the receipt or ok false.",
      effect: "irreversible",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["peer", "expectedVersion"],
        properties: {
          peer: { type: "string", description: "Specialist name or network path from website_discover_peers." },
          expectedVersion: { type: "integer", minimum: 0 },
        },
      },
      execute: (args) => App.page.sendHandoff(args),
    };
  }
}

export const registerActions = SiteActions.registerActions;
