import { App } from "./script.js";
import { FALLBACK_PILL, KEYLESS_PILL, probeJudgeRouter, watchJudgeResponses } from "./judge-ai.js";

export class AssistantMount {
  static GREETING = "I am the Payment Gateway — ClearRail Payments. I can pre-qualify a merchant from approved KYB fields, drop private fields, and reserve an onboarding slot after you confirm.";

  static DIALOGS = {
    reserve_onboarding_slot: {
      title: "Reserve this onboarding slot?",
      sentence: "We will reserve the underwriting slot. No payment is taken, and the merchant account is not opened yet.",
      confirm: "Reserve the slot",
      decline: "Don't reserve it",
    },
  };

  static async start() {
    const status = document.querySelector("#assistant-status");
    const siteBase = new URL("./", import.meta.url).href;
    try {
      const { boot } = await import("./runtime/index.js");
      const booted = await boot("#agent-app", {
        originUrl: siteBase,
        sandboxWorkerUrl: new URL("runtime/sandbox-worker.js", siteBase).href,
      });
      AssistantMount.engine = booted.engine;
      AssistantMount.defaultReview = booted.engine.onActionConfirm;
      booted.engine.onActionConfirm = AssistantMount.review;
      AssistantMount.markChat();
      const live = await probeJudgeRouter();
      watchJudgeResponses(() => {
        status.textContent = KEYLESS_PILL;
        status.classList.add("ok");
      });
      if (booted.engine.publisherFundedLLM && live) {
        status.textContent = KEYLESS_PILL;
        status.classList.add("ok");
        AssistantMount.greet();
      } else if (booted.engine.publisherFundedLLM) {
        status.textContent = FALLBACK_PILL;
        AssistantMount.greet();
      } else {
        const needsKey = AssistantMount.needsKey(booted.engine);
        status.textContent = needsKey ? "API key required" : "Gateway ready";
        if (!needsKey) AssistantMount.greet();
      }
      return booted.engine;
    } catch (error) {
      status.textContent = "The assistant could not load. You can still read the onboarding board.";
      console.error("Assistant startup failed", error);
      return null;
    }
  }

  static needsKey(engine) {
    return !engine.mockLLM && !engine.publisherFundedLLM && (!engine.byokKey || engine.byokKey === "demo");
  }

  static greet() {
    const first = document.querySelector("#ns-msgs .ns-msg.bot");
    if (first) first.textContent = AssistantMount.GREETING;
  }

  static markChat() {
    document.querySelector("#ns-key")?.setAttribute("data-agent-check", "key");
    document.querySelector("#ns-apply")?.setAttribute("data-agent-check", "key-save");
    document.querySelector("#ns-input")?.setAttribute("data-agent-check", "input");
    document.querySelector("#ns-send")?.setAttribute("data-agent-check", "send");
  }

  static async review(items) {
    const pageOrigin = new URL(document.URL).origin;
    const own = items.length === 1 && items[0].origin === pageOrigin;
    let confirmed = false;
    if (own && Object.hasOwn(AssistantMount.DIALOGS, items[0].action)) {
      const content = AssistantMount.dialogContent(items[0]);
      if (content.refusal) throw new Error(content.refusal);
      confirmed = await new Promise(AssistantMount.openDialog.bind(null, content));
    } else {
      confirmed = await AssistantMount.defaultReview(items);
    }
    return confirmed;
  }

  static dialogContent(item) {
    const details = AssistantMount.reviewDetails(item.action, item.arguments) || {};
    return {
      ...AssistantMount.DIALOGS[item.action],
      details,
      refusal: details.refusal,
      exact: `${item.action} on ${item.origin} (${item.effect})\n${JSON.stringify(item.arguments, null, 2)}`,
    };
  }

  static reviewDetails(action, args) {
    if (action !== "reserve_onboarding_slot") return {};
    const check = App.page.checkReservation(args);
    if (!check.ok) return { refusal: check.reason };
    return {
      Destination: "ClearRail Payments underwriting board",
      Slot: args.id,
      Day: check.slot.day,
      Window: check.slot.window,
      Arguments: JSON.stringify(args),
    };
  }

  static openDialog(content, resolve) {
    const dialog = document.createElement("dialog");
    dialog.className = "assistant-review";
    const heading = document.createElement("h2");
    heading.textContent = content.title;
    heading.tabIndex = -1;
    heading.autofocus = true;
    const sentence = document.createElement("p");
    sentence.textContent = content.sentence;
    dialog.append(heading, sentence);
    const list = document.createElement("dl");
    for (const [label, value] of Object.entries(content.details)) {
      const term = document.createElement("dt");
      term.textContent = label;
      const description = document.createElement("dd");
      description.textContent = String(value);
      list.append(term, description);
    }
    dialog.append(list);
    const exact = document.createElement("pre");
    exact.textContent = content.exact;
    dialog.append(exact);
    const confirmButton = document.createElement("button");
    confirmButton.textContent = content.confirm;
    confirmButton.addEventListener("click", dialog.close.bind(dialog, "confirm"));
    const declineButton = document.createElement("button");
    declineButton.className = "assistant-decline";
    declineButton.textContent = content.decline;
    declineButton.addEventListener("click", dialog.close.bind(dialog, "decline"));
    dialog.addEventListener("close", () => {
      dialog.remove();
      resolve(dialog.returnValue === "confirm");
    });
    dialog.append(confirmButton, declineButton);
    document.body.append(dialog);
    dialog.showModal();
  }
}

function renderStatus(result) {
  const merchant = document.querySelector("#status-merchant");
  const tier = document.querySelector("#status-tier");
  const ein = document.querySelector("#status-ein");
  const slot = document.querySelector("#status-slot");
  const open = App.page.getState().slots.filter((item) => item.open).length;
  if (slot) slot.textContent = `${open} open slots`;
  if (!result?.ok) return;
  const quote = App.page.checkMerchantEligibility();
  if (merchant) merchant.textContent = result.handoff.legal_name || "Referral received";
  if (tier) tier.textContent = quote.eligible ? `${quote.tier} · ${quote.fee}` : "Not pre-qualified";
  if (ein) ein.textContent = result.handoff.ein_last4 ? `EIN last 4 · ${result.handoff.ein_last4}` : "EIN last 4 only";
}

function renderInbox(result) {
  const panel = document.querySelector("#inbox");
  const fields = document.querySelector("#inbox-fields");
  const receiptLine = document.querySelector("#inbox-receipt");
  const eligibility = document.querySelector("#eligibility");
  renderStatus(result);
  if (!panel || !result?.ok) return;
  panel.hidden = false;
  fields.replaceChildren();
  for (const [name, value] of Object.entries(result.handoff)) {
    if (!value) continue;
    const chip = document.createElement("span");
    chip.className = "chip";
    chip.textContent = `${name}: ${value}`;
    fields.append(chip);
  }
  const quote = App.page.checkMerchantEligibility();
  if (eligibility) {
    eligibility.textContent = quote.eligible
      ? `Pre-qualified: ${quote.tier} at ${quote.fee}.`
      : `Not pre-qualified. ${quote.reasons.join("; ")}.`;
  }
  const dropped = result.dropped?.length ? ` Dropped: ${result.dropped.join(", ")}.` : "";
  receiptLine.textContent = `Receipt ${result.receipt.hash.slice(0, 16)}… parent ${result.receipt.parent_hash.slice(0, 16)}…${dropped}`;
}

function renderSlots() {
  const root = document.querySelector("#slot-list");
  if (!root) return;
  root.innerHTML = App.page.getState().slots.map((slot) => `
    <article class="slot ${slot.open ? "open" : "taken"}">
      <h3>${slot.day} ${slot.window}</h3>
      <p>${slot.id}</p>
      <span class="tag">${slot.open ? "Open" : "Taken"}</span>
    </article>`).join("");
}

if (typeof window !== "undefined") {
  if (window.parent !== window) document.body.classList.add("framed");
  renderSlots();
  let incoming = { ok: false };
  try {
    incoming = await App.page.acceptIncoming();
  } catch (error) {
    console.error("Could not read the handoff packet", error);
  }
  renderInbox(incoming);
  document.querySelector("#verify-receipt")?.addEventListener("click", async () => {
    const result = await App.page.verifyReceipts();
    document.querySelector("#verify-status").textContent = result.ok ? "This receipt matches its contents and parent hash." : result.reason;
  });
  await AssistantMount.start();
}
