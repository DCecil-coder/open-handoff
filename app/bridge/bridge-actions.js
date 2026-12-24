import { HUB, NEEDS } from "../data.js";

class BridgeActions {
  static EVERY_SITE = ["*"];

  static registerActions(actions) {
    actions.register({
      name: "get_desk_state",
      description: "Read the vault's public onboarding needs and desk facts. Changes nothing.",
      effect: "read",
      availability: "bridge",
      callerOrigins: BridgeActions.EVERY_SITE,
      inputSchema: { type: "object", properties: {}, additionalProperties: false },
      execute: () => ({ ok: true, hub: { ...HUB }, needs: NEEDS.map((need) => ({ ...need })) }),
    });
  }
}

export const registerActions = BridgeActions.registerActions;
