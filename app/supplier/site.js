import { App } from "./script.js";
import { RULES } from "./data.js";
import { FALLBACK_PILL, KEYLESS_PILL, probeJudgeRouter, watchJudgeResponses } from "./judge-ai.js";

export class AssistantMount {
  static GREETING = "I am the Wholesale Supplier — Meridian Supply Co. I can check Net-30 eligibility from approved trade fields, without an EIN, and open a trade application after you confirm.";

  static DIALOGS = {
    open_trade_application: {
      title: "Open this trade application?",
      sentence: "We will open a Net-30 trade application on this desk. Nothing is shipped, and no payment is taken.",
      confirm: "Open the application",
      decline: "Don't open it",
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
        status.textContent = needsKey ? "API key required" : "Supplier ready";
        if (!needsKey) AssistantMount.greet();
      }
      return booted.engine;
    } catch (error) {
      status.textContent = "The assistant could not load. You can still read the trade book.";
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
    if (action !== "open_trade_application") return {};
    const check = App.page.checkApplication(args);
    if (!check.ok) return { refusal: check.reason };
    return {
      Destination: "Meridian Supply Co. trade desk",
      Terms: check.credit.terms,
      Limit: `$${check.credit.limit_usd}`,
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
  const account = document.querySelector("#status-account");
  const terms = document.querySelector("#status-terms");
  const limit = document.querySelector("#status-limit");
  if (!result?.ok) return;
  const quote = App.page.checkTradeCredit();
  if (account) account.textContent = result.handoff.legal_name || "Referral received";
  if (terms) terms.textContent = quote.terms || "Net-30";
  if (limit) limit.textContent = quote.limit_usd ? `$${quote.limit_usd.toLocaleString("en-US")}` : "$25,000";
}

function renderInbox(result) {
  const panel = document.querySelector("#inbox");
  const fields = document.querySelector("#inbox-fields");
  const receiptLine = document.querySelector("#inbox-receipt");
  const credit = document.querySelector("#credit");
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
  const quote = App.page.checkTradeCredit();
  if (credit) credit.textContent = quote.note;
  const dropped = result.dropped?.length ? ` Dropped: ${result.dropped.join(", ")}.` : "";
  receiptLine.textContent = `Receipt ${result.receipt.hash.slice(0, 16)}… parent ${result.receipt.parent_hash.slice(0, 16)}…${dropped}`;
}

function renderRules() {
  const root = document.querySelector("#rule-list");
  if (!root) return;
  root.innerHTML = Object.entries(RULES.regions).map(([region, rule]) => `
    <article class="slot open">
      <h3>${region}</h3>
      <p>${rule.terms} · up to $${rule.limit_usd}</p>
      <span class="tag">Eligible</span>
    </article>`).join("");
}

if (typeof window !== "undefined") {
  if (window.parent !== window) document.body.classList.add("framed");
  renderRules();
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
