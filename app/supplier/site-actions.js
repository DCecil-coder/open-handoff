import { App } from "./script.js";

class SiteActions {
  static registerActions(actions) {
    actions.register(SiteActions.readStateAction());
    actions.register(SiteActions.checkCreditAction());
    actions.register(SiteActions.receiveHandoffAction());
    actions.register(SiteActions.openApplicationAction());
  }

  static readStateAction() {
    return {
      name: "get_supplier_state",
      description: "Read Meridian Supply Co. hours, trade-credit rules, applications in this visit, any received handoff, and the version. Call it before answering about Net-30 eligibility.",
      effect: "read",
      inputSchema: { type: "object", properties: {}, additionalProperties: false },
      execute: () => App.page.getState(),
    };
  }

  static checkCreditAction() {
    return {
      name: "check_trade_credit",
      description: "Evaluate legal_name, jurisdiction, entity_status and shipping_region for Net-30 trade-account eligibility. Does not use or require an EIN. Uses the received handoff when a field is omitted.",
      effect: "read",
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
    };
  }

  static receiveHandoffAction() {
    return {
      name: "receive_handoff",
      description: "Record the consented trade fields from a referral. Drops passport_number, residential_address, bank_balance, ubo_dob and any EIN. Does not open an application.",
      effect: "write",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        properties: {
          legal_name: { type: "string" },
          jurisdiction: { type: "string" },
          entity_status: { type: "string" },
          business_category: { type: "string" },
          shipping_region: { type: "string" },
        },
      },
      execute: (args) => App.page.receiveHandoff(args),
    };
  }

  static openApplicationAction() {
    return {
      name: "open_trade_application",
      description: "Open one Net-30 trade application. First call website_get_supplier_state in this turn and pass its version. The browser asks the visitor to confirm. Returns an application code or ok false.",
      effect: "irreversible",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["expectedVersion"],
        properties: {
          expectedVersion: { type: "integer", minimum: 0 },
        },
      },
      execute: (args) => App.page.openTradeApplication(args),
    };
  }
}

export const registerActions = SiteActions.registerActions;
