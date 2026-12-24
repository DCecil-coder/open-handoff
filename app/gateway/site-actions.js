import { App } from "./script.js";

class SiteActions {
  static registerActions(actions) {
    actions.register(SiteActions.readStateAction());
    actions.register(SiteActions.checkEligibilityAction());
    actions.register(SiteActions.receiveHandoffAction());
    actions.register(SiteActions.reserveSlotAction());
  }

  static readStateAction() {
    return {
      name: "get_gateway_state",
      description: "Read ClearRail Payments hours, underwriting rules, onboarding slots, reservations in this visit, any received handoff, and the version. Call it before answering about eligibility or a slot.",
      effect: "read",
      inputSchema: { type: "object", properties: {}, additionalProperties: false },
      execute: () => App.page.getState(),
    };
  }

  static checkEligibilityAction() {
    return {
      name: "check_merchant_eligibility",
      description: "Evaluate legal_name, jurisdiction, entity_status, ein_verified and business_category against ClearRail underwriting rules. Returns a tier and fee pre-qualification. Uses the received handoff when a field is omitted.",
      effect: "read",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        properties: {
          legal_name: { type: "string" },
          jurisdiction: { type: "string" },
          entity_status: { type: "string" },
          ein_verified: { type: "string" },
          ein_last4: { type: "string" },
          business_category: { type: "string" },
        },
      },
      execute: (args) => App.page.checkMerchantEligibility(args),
    };
  }

  static receiveHandoffAction() {
    return {
      name: "receive_handoff",
      description: "Record the consented compliance fields from a referral. Drops passport_number, residential_address, bank_balance, ubo_dob and full_ein. Does not reserve a slot.",
      effect: "write",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        properties: {
          legal_name: { type: "string" },
          jurisdiction: { type: "string" },
          entity_status: { type: "string" },
          ein_verified: { type: "string" },
          ein_last4: { type: "string" },
          formation_state: { type: "string" },
          business_category: { type: "string" },
          shipping_region: { type: "string" },
          kyb_tier: { type: "string" },
          proof_hash: { type: "string" },
        },
      },
      execute: (args) => App.page.receiveHandoff(args),
    };
  }

  static reserveSlotAction() {
    return {
      name: "reserve_onboarding_slot",
      description: "Reserve one open merchant-onboarding slot. First call website_get_gateway_state in this turn and pass its version. The browser asks the visitor to confirm. Returns a reservation code or ok false.",
      effect: "irreversible",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["id", "expectedVersion"],
        properties: {
          id: { type: "string", enum: App.page.slotIds() },
          expectedVersion: { type: "integer", minimum: 0 },
        },
      },
      execute: (args) => App.page.reserveOnboardingSlot(args),
    };
  }
}

export const registerActions = SiteActions.registerActions;
