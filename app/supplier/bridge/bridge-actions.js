import { RULES, SUPPLIER } from "../data.js";
import { App } from "../script.js";

class BridgeActions {
  static EVERY_SITE = ["*"];

  static registerActions(actions) {
    actions.register({
      name: "get_supplier_state",
      description: "Read the public trade-credit rules and supplier hours. Changes nothing.",
      effect: "read",
      availability: "bridge",
      callerOrigins: BridgeActions.EVERY_SITE,
      inputSchema: { type: "object", properties: {}, additionalProperties: false },
      execute: () => ({ ok: true, supplier: { ...SUPPLIER }, rules: { ...RULES } }),
    });
    actions.register({
      name: "check_trade_credit",
      description: "Evaluate public trade fields for Net-30 eligibility. Does not use an EIN. Changes nothing.",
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
          shipping_region: { type: "string" },
        },
      },
      execute: (args) => App.page.checkTradeCredit(args),
    });
  }
}

export const registerActions = BridgeActions.registerActions;
