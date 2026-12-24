import { GATEWAY, RULES, SLOTS } from "../data.js";
import { App } from "../script.js";

class BridgeActions {
  static EVERY_SITE = ["*"];

  static registerActions(actions) {
    actions.register({
      name: "get_gateway_state",
      description: "Read the public underwriting rules and onboarding slots. Changes nothing.",
      effect: "read",
      availability: "bridge",
      callerOrigins: BridgeActions.EVERY_SITE,
      inputSchema: { type: "object", properties: {}, additionalProperties: false },
      execute: () => ({ ok: true, gateway: { ...GATEWAY }, rules: { ...RULES }, slots: SLOTS.map((slot) => ({ ...slot })) }),
    });
    actions.register({
      name: "check_merchant_eligibility",
      description: "Evaluate public merchant fields against ClearRail underwriting rules. Changes nothing.",
      effect: "read",
      availability: "bridge",
      callerOrigins: BridgeActions.EVERY_SITE,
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
    });
  }
}

export const registerActions = BridgeActions.registerActions;
