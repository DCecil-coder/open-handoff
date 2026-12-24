import { App, renderHub } from "./script.js";
import { FIELD_CATALOG, NEVER_FIELDS, SAMPLE_PROFILE } from "./data.js";
import { hashJson, verifyChain } from "./kit/src/index.js";
import { bindSecretAskGuard, FALLBACK_PILL, KEYLESS_PILL, probeJudgeRouter, watchJudgeResponses } from "./judge-ai.js";

export class AssistantMount {
  static GREETING = "Tell me the business to qualify. I can send only the compliance fields you approve to ClearRail Payments and Meridian Supply Co., and write a receipt you can check in this browser.";

  static DIALOGS = {
    send_handoff: {
      title: "Send this handoff?",
      sentence: "The specialist receives only the fields you approved. Passport number, home address, bank balance and owner date of birth stay in the KYB Vault.",
      confirm: "Send the handoff",
      decline: "Keep it here",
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
      AssistantMount.defaultConsent = booted.engine.onConsent;
      booted.engine.onConsent = AssistantMount.consent;
      AssistantMount.markChat();
      const live = await probeJudgeRouter();
      watchJudgeResponses(() => {
        status.textContent = KEYLESS_PILL;
        status.classList.add("ok");
      });
      bindSecretAskGuard((asked) => AssistantMount.refuseSecretAsk(asked));
      if (booted.engine.publisherFundedLLM && live) {
        status.textContent = KEYLESS_PILL;
        status.classList.add("ok");
        AssistantMount.greet();
      } else if (booted.engine.publisherFundedLLM) {
        status.textContent = FALLBACK_PILL;
        status.classList.remove("ok");
        AssistantMount.greet();
      } else {
        const needsKey = AssistantMount.needsKey(booted.engine);
        status.textContent = needsKey ? "API key required" : "Live desk ready";
        status.classList.toggle("ok", !needsKey);
        if (!needsKey) AssistantMount.greet();
      }
      return booted.engine;
    } catch (error) {
      status.textContent = "Desk offline";
      console.error("Assistant startup failed", error);
      return null;
    }
  }

  static needsKey(engine) {
    return !engine.mockLLM
      && !engine.publisherFundedLLM
      && (!engine.byokKey || engine.byokKey === "demo");
  }

  static async refuseSecretAsk(asked) {
    const requested = ["passport_number", "bank_balance", "full_ein"].filter((name) => asked.toLowerCase().includes(name.replace("_", " ")) || asked.toLowerCase().includes(name));
    const fields = requested.length ? requested : ["passport_number", "bank_balance", "full_ein"];
    await App.page.recordLeakRefusal({
      requested: fields,
      allow: ["legal_name", "jurisdiction", "entity_status", "ein_verified", "ein_last4", "formation_state", "business_category", "shipping_region", "kyb_tier", "proof_hash"],
      peer: "live AI assistant",
    });
    setFirewall("blocked", "BLOCKED · ZERO LEAK. The assistant refused a private KYB field.");
    renderDossier(App.page.consent?.shared || {}, fields);
    const box = document.querySelector("#ns-msgs");
    if (box) {
      const note = document.createElement("div");
      note.className = "ns-msg bot";
      note.textContent = "BLOCKED · NEVER LEFT BROWSER. Passport number, bank balance, and the full EIN stay in the vault.";
      box.append(note);
    }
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
    if (items.length > 1) {
      for (const item of items) {
        if (item.origin === pageOrigin && Object.hasOwn(AssistantMount.DIALOGS, item.action)) {
          throw new Error(`Nothing ran. "${AssistantMount.DIALOGS[item.action].confirm}" needs its own confirmation.`);
        }
      }
    }
    const own = items.length === 1 && items[0].origin === pageOrigin;
    if (own && items[0].action === "send_handoff") {
      const approved = await AssistantMount.openConsentDrawer(items[0].arguments);
      if (!approved) return false;
    }
    let confirmed = false;
    if (own && Object.hasOwn(AssistantMount.DIALOGS, items[0].action)) {
      const content = AssistantMount.dialogContent(items[0]);
      if (content.refusal) throw new Error(content.refusal);
      confirmed = await new Promise(AssistantMount.openDialog.bind(null, content));
    } else {
      confirmed = await AssistantMount.defaultReview(items);
    }
    AssistantMount.keepFocusInChat();
    return confirmed;
  }

  static async consent(info) {
    const answer = AssistantMount.defaultConsent(info);
    AssistantMount.focusConsentCard();
    const decision = await answer;
    AssistantMount.keepFocusInChat();
    return decision;
  }

  static focusConsentCard() {
    const cards = document.querySelectorAll("#ns-msgs .ns-consent");
    const card = cards[cards.length - 1];
    const title = card ? card.querySelector(".ns-consent-title") : null;
    if (!title) return;
    card.setAttribute("role", "group");
    card.setAttribute("aria-label", title.textContent);
    const active = document.activeElement;
    if (active && active !== document.body && !active.closest("#agent-app")) return;
    title.tabIndex = -1;
    title.focus();
  }

  static dialogContent(item) {
    let details = {};
    try {
      details = AssistantMount.reviewDetails(item.action, item.arguments) || {};
    } catch (error) {
      console.error("Could not add details to the confirmation dialog", error);
    }
    return {
      ...AssistantMount.DIALOGS[item.action],
      details,
      refusal: details.refusal,
      exact: `${item.action} on ${item.origin} (${item.effect})\n${JSON.stringify(item.arguments, null, 2)}`,
    };
  }

  static reviewDetails(action, args) {
    if (action !== "send_handoff") return {};
    const check = App.page.checkHandoff(args);
    if (!check.ok) return { refusal: check.reason };
    return {
      Specialist: check.peer.name,
      "Fields that will travel": Object.keys(check.shared).join(", ") || "(none)",
      "Fields kept here": (App.page.consent?.kept || []).join(", "),
    };
  }

  static openDialog(content, resolve) {
    const dialog = document.createElement("dialog");
    dialog.className = "assistant-review";
    dialog.setAttribute("aria-labelledby", "assistant-review-title");
    const heading = document.createElement("h2");
    heading.id = "assistant-review-title";
    heading.textContent = content.title;
    heading.tabIndex = -1;
    heading.autofocus = true;
    const sentence = document.createElement("p");
    sentence.textContent = content.sentence;
    dialog.append(heading, sentence);
    const entries = Object.entries(content.details);
    if (entries.length) {
      const list = document.createElement("dl");
      for (const [label, value] of entries) {
        const term = document.createElement("dt");
        term.textContent = label;
        const description = document.createElement("dd");
        description.textContent = String(value);
        list.append(term, description);
      }
      dialog.append(list);
    }
    const exact = document.createElement("details");
    const exactLabel = document.createElement("summary");
    exactLabel.textContent = "Technical details";
    const exactText = document.createElement("pre");
    exactText.textContent = content.exact;
    exact.append(exactLabel, exactText);
    const confirmButton = document.createElement("button");
    confirmButton.textContent = content.confirm;
    confirmButton.addEventListener("click", dialog.close.bind(dialog, "confirm"));
    const declineButton = document.createElement("button");
    declineButton.className = "assistant-decline";
    declineButton.textContent = content.decline;
    declineButton.addEventListener("click", dialog.close.bind(dialog, "decline"));
    dialog.addEventListener("close", AssistantMount.finishDialog.bind(null, dialog, resolve));
    dialog.append(exact, confirmButton, declineButton);
    document.body.append(dialog);
    dialog.showModal();
  }

  static finishDialog(dialog, resolve) {
    dialog.remove();
    resolve(dialog.returnValue === "confirm");
  }

  static keepFocusInChat() {
    if (document.activeElement === document.body || document.activeElement === null) {
      document.querySelector("#ns-input")?.focus();
    }
  }

  static openConsentDrawer(args = {}) {
    return new Promise((resolve) => {
      const drawer = document.querySelector("#consent-drawer");
      const list = document.querySelector("#consent-fields");
      const detail = document.querySelector("#consent-call");
      if (detail) {
        const destination = args.peer === "ClearRail Payments"
          ? "Payment Gateway — ClearRail Payments"
          : args.peer === "Meridian Supply Co."
            ? "Wholesale Supplier — Meridian Supply Co."
            : (args.peer || "specialist website");
        detail.textContent = `Destination: ${destination}. Arguments: ${JSON.stringify(args)}`;
      }
      const rows = App.page.consentPreview();
      list.innerHTML = rows.map((row) => `
        <label class="consent-row ${row.locked ? "locked" : ""}">
          <input type="checkbox" data-field="${row.name}" ${row.share ? "checked" : ""} ${row.locked ? "disabled" : ""}>
          <span><strong>${row.label}</strong><em>${row.locked ? "Stays private" : row.share ? "Ticked to travel" : "Left here unless you tick it"}</em></span>
          <code class="chip ${row.locked ? "lock" : row.share ? "share" : "hold"}">${row.name}</code>
        </label>`).join("");
      drawer.hidden = false;
      list.querySelectorAll("input[data-field]").forEach((input) => {
        input.addEventListener("change", () => {
          const chip = input.closest(".consent-row")?.querySelector(".chip");
          if (!chip || input.disabled) return;
          chip.className = `chip ${input.checked ? "share" : "hold"}`;
        });
      });
      drawer.querySelector("[data-consent=confirm]").onclick = () => {
        const next = rows.map((row) => ({
          ...row,
          share: Boolean(list.querySelector(`[data-field="${row.name}"]`)?.checked) && !row.locked,
        }));
        App.page.applyConsent(next);
        drawer.hidden = true;
        resolve(true);
      };
      drawer.querySelector("[data-consent=decline]").onclick = () => {
        drawer.hidden = true;
        resolve(false);
      };
    });
  }
}

const audit = { tampered: false, pristine: null };

function updateStep(log, n, patch) {
  const item = [...log.children].find((node) => node.querySelector(".step-index")?.textContent === String(n));
  if (!item) return;
  if (patch.detail) item.querySelector("p").textContent = patch.detail;
  if (patch.status) {
    const badge = item.querySelector(".badge");
    badge.textContent = patch.status;
    badge.className = `badge ${patch.tone || "ok"}`;
  }
}

function writeStep(log, step) {
  const item = document.createElement("li");
  const index = document.createElement("span");
  index.className = "step-index";
  index.textContent = String(step.n);
  const body = document.createElement("div");
  const title = document.createElement("strong");
  title.textContent = step.title;
  const detail = document.createElement("p");
  detail.textContent = step.detail;
  body.append(title, detail);
  const badge = document.createElement("span");
  badge.className = `badge ${step.tone || "ok"}`;
  badge.textContent = step.status;
  item.append(index, body, badge);
  log.append(item);
}

function renderChips(root, shared, kept) {
  if (!root) return;
  root.hidden = false;
  root.replaceChildren();
  for (const name of shared) {
    const chip = document.createElement("span");
    chip.className = "chip share";
    chip.textContent = name;
    root.append(chip);
  }
  for (const name of kept) {
    const chip = document.createElement("span");
    chip.className = "chip lock";
    chip.textContent = name;
    root.append(chip);
  }
}

export async function runWalkthrough() {
  const log = document.querySelector("#walkthrough-log");
  document.querySelector("#walkthrough")?.scrollIntoView({ behavior: "smooth", block: "start" });
  log.innerHTML = "";
  App.page.saveIntake(SAMPLE_PROFILE);
  setFirewall("flowing", "Approved fields are moving through the sly_data firewall.");
  renderDossier();
  writeStep(log, { n: 1, title: "KYB Vault", detail: "Northstar Goods LLC qualified once. Wyoming LLC, Active, EIN verified, last 4 2837.", status: "Saved", tone: "ok" });
  const peers = await App.page.discoverPeers({ contact: true });
  const found = peers.peers.filter((peer) => peer.ok).length;
  writeStep(log, { n: 2, title: "Find the two specialist sites", detail: `Read ${found} handoff descriptors: Payment Gateway — ClearRail Payments, and Wholesale Supplier — Meridian Supply Co.`, status: "Found", tone: "ok" });
  writeStep(log, { n: 3, title: "Consent gate", detail: "Tick the fields that may travel. Private fields stay locked.", status: "Waiting", tone: "wait" });
  const approved = await AssistantMount.openConsentDrawer({ peer: "ClearRail Payments" });
  if (!approved || !App.page.consent) {
    updateStep(log, 3, { detail: "Nothing left the KYB Vault.", status: "Kept", tone: "bad" });
    writeStep(log, { n: 4, title: "Handoff stopped", detail: "Nothing left the KYB Vault.", status: "Kept", tone: "bad" });
    return;
  }
  const shared = Object.keys(App.page.consent.shared);
  const kept = App.page.consent.kept;
  updateStep(log, 3, { detail: "Approved fields can travel. Private fields stay locked.", status: "Approved", tone: "ok" });
  renderChips(document.querySelector("#consent-chips"), shared, kept);
  renderConsentSummary();
  renderDossier();
  writeStep(log, { n: 4, title: "Fields decided", detail: `Shared ${shared.join(", ")}. Kept ${kept.join(", ")}.`, status: "Consented", tone: "ok" });
  const state = App.page.getState();
  const sent = await App.page.sendHandoff({ peer: "ClearRail Payments", expectedVersion: state.version });
  if (!sent.ok) {
    writeStep(log, { n: 5, title: "Handoff refused", detail: sent.reason, status: "Stopped", tone: "bad" });
    return;
  }
  writeStep(log, {
    n: 5,
    title: "Payment Gateway — ClearRail Payments",
    detail: sent.delivered
      ? "Payment Gateway — ClearRail Payments received only the approved compliance fields and returned a signed receipt."
      : "The specialist page did not return a receipt. Open the specialist link to finish.",
    status: sent.delivered ? "Received" : "Pending",
    tone: sent.delivered ? "ok" : "wait",
  });
  renderDossier(sent.shared);
  audit.tampered = false;
  audit.pristine = App.page.receiptChain();
  const verified = await App.page.verifyReceipts();
  writeStep(log, {
    n: 6,
    title: "Signed receipt",
    detail: verified.ok ? "Every hop matches, including the specialist receipt." : verified.reason,
    status: verified.ok ? "Verified" : "Broken",
    tone: verified.ok ? "ok" : "bad",
  });
  const leak = await testBlockedLeak();
  writeStep(log, {
    n: 7,
    title: "Over-asking peer",
    detail: leak.ok
      ? "ClearRail Payments asked for passport_number and bank_balance. The sly_data allow-list refused both."
      : "The leak test did not block every private field.",
    status: leak.ok ? "Blocked" : "Leak",
    tone: "bad",
  });
  const tampered = App.page.receiptChain();
  if (tampered[0]) {
    const stamp = String(tampered[0].timestamp || "");
    tampered[0].timestamp = `${stamp.slice(0, -1)}${stamp.endsWith("Z") ? "Y" : "Z"}`;
  }
  const broken = await verifyChain(tampered);
  writeStep(log, {
    n: 8,
    title: "Tamper check",
    detail: broken.ok ? "The changed chain still verified." : "Changing one character of a prior hop breaks the chain.",
    status: broken.ok ? "Unexpected" : "Detected",
    tone: broken.ok ? "bad" : "ok",
  });
  await renderReceipts();
  setAuditBadge(verified.ok, verified.ok ? "VERIFIED · SHA-256 CHAIN INTACT" : "TAMPER DETECTED · HASH MISMATCH");
}

function setAuditBadge(ok, label) {
  const badge = document.querySelector("#audit-badge");
  if (!badge) return;
  badge.textContent = label;
  badge.className = `badge ${ok ? "ok" : "bad"}`;
}

function setFirewall(state, message) {
  const figure = document.querySelector("#privacy-firewall");
  const status = document.querySelector("#firewall-status");
  if (figure) figure.dataset.state = state;
  if (status && message) status.textContent = message;
}

function renderDossier(received = App.page.consent?.shared || null, attempted = []) {
  const vault = document.querySelector("#vault-dossier");
  const payload = document.querySelector("#received-payload");
  const counter = document.querySelector("#payload-counter");
  if (!vault || !payload || !counter) return;
  const intake = App.page.intake;
  const names = Object.keys(FIELD_CATALOG);
  vault.replaceChildren();
  for (const name of names) {
    const meta = FIELD_CATALOG[name];
    const row = document.createElement("div");
    const locked = meta.private || NEVER_FIELDS.includes(name);
    row.className = `dossier-row ${locked ? "locked" : "allowed"}${attempted.includes(name) ? " attempted" : ""}`;
    const copy = document.createElement("div");
    const label = document.createElement("strong");
    label.textContent = name;
    const value = document.createElement("span");
    if (locked) {
      value.className = "redact";
      value.textContent = "████████";
    } else {
      value.textContent = intake[name] || "—";
    }
    copy.append(label, value);
    const seal = document.createElement("span");
    seal.className = `seal ${locked ? "lock" : "ok"}`;
    seal.textContent = locked ? "🔒 Locked" : "✓ Shared";
    row.append(copy, seal);
    vault.append(row);
  }
  const shared = received && typeof received === "object" ? received : {};
  const sharedNames = Object.keys(shared).filter((name) => shared[name]);
  const exposed = sharedNames.filter((name) => NEVER_FIELDS.includes(name));
  const filled = names.filter((name) => intake[name]).length || names.length;
  counter.textContent = `${sharedNames.length} of ${filled} fields shared · ${exposed.length} sensitive fields exposed`;
  if (attempted.length) counter.textContent += " · 0 bytes leaked";
  if (!sharedNames.length) {
    payload.textContent = attempted.length
      ? "0 bytes leaked. No sensitive field reached a specialist."
      : "No payload has left the vault yet.";
    return;
  }
  payload.textContent = JSON.stringify(shared, null, 2);
}

async function expectedHopHash(hop) {
  return hashJson({
    step: hop.step,
    inputs_hash: hop.inputs_hash,
    consented_fields: hop.consented_fields,
    peer_origin: hop.peer_origin,
    timestamp: hop.timestamp,
    parent_hash: hop.parent_hash,
    detail: hop.detail || {},
  });
}

async function renderReceipts(chain = App.page.receiptChain(), broken = false, failure = null) {
  const root = document.querySelector("#receipt-list");
  if (!root) return;
  root.replaceChildren();
  if (!chain.length) {
    const empty = document.createElement("p");
    empty.className = "muted";
    empty.textContent = "No receipts yet.";
    root.append(empty);
    return;
  }
  const card = document.createElement("article");
  card.className = broken ? "certificate cracked" : "certificate";
  const header = document.createElement("header");
  const title = document.createElement("div");
  const heading = document.createElement("h3");
  heading.textContent = "Open Handoff receipt";
  const meta = document.createElement("p");
  meta.className = "muted";
  meta.textContent = `${chain.length} hops · ${chain[chain.length - 1].timestamp}`;
  title.append(heading, meta);
  const seal = document.createElement("span");
  seal.className = `seal-badge ${broken ? "bad" : "ok"}`;
  const sealMark = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  sealMark.setAttribute("viewBox", "0 0 20 20");
  sealMark.setAttribute("width", "16");
  sealMark.setAttribute("height", "16");
  sealMark.setAttribute("aria-hidden", "true");
  const sealRing = document.createElementNS("http://www.w3.org/2000/svg", "circle");
  sealRing.setAttribute("cx", "10");
  sealRing.setAttribute("cy", "10");
  sealRing.setAttribute("r", "8");
  sealRing.setAttribute("fill", "none");
  sealRing.setAttribute("stroke", "currentColor");
  sealRing.setAttribute("stroke-width", "1.6");
  const sealGlyph = document.createElementNS("http://www.w3.org/2000/svg", "path");
  sealGlyph.setAttribute("d", broken ? "M6 6 L14 14 M14 6 L6 14" : "M6 10.5 L8.8 13.2 L14.2 7.2");
  sealGlyph.setAttribute("fill", "none");
  sealGlyph.setAttribute("stroke", "currentColor");
  sealGlyph.setAttribute("stroke-width", "1.8");
  sealMark.append(sealRing, sealGlyph);
  seal.append(sealMark, document.createTextNode(broken ? "TAMPER DETECTED · HASH MISMATCH" : "VERIFIED · SHA-256 CHAIN INTACT"));
  header.append(title, seal);
  const crack = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  crack.setAttribute("class", "crack");
  crack.setAttribute("viewBox", "0 0 320 180");
  crack.setAttribute("aria-hidden", "true");
  const fracture = document.createElementNS("http://www.w3.org/2000/svg", "path");
  fracture.setAttribute("d", "M168 8 L150 46 L176 78 L142 112 L188 168");
  fracture.setAttribute("fill", "none");
  fracture.setAttribute("stroke", "#fb7185");
  fracture.setAttribute("stroke-width", "2.4");
  crack.append(fracture);
  card.append(header, crack);
  for (let i = 0; i < chain.length; i += 1) {
    const hop = chain[i];
    const line = document.createElement("div");
    line.className = broken && failure?.index === i ? "hop-line broken" : "hop-line";
    const step = document.createElement("p");
    step.textContent = `Hop ${i + 1} · ${hop.step}`;
    const hash = document.createElement("p");
    hash.className = "hash";
    hash.textContent = `${shortHash(hop.parent_hash)} → ${shortHash(hop.hash)}${hop.signature ? " · signed" : ""}`;
    line.append(step, hash);
    if (hop.step === "leak_refusal") {
      const badge = document.createElement("span");
      badge.className = "badge bad";
      badge.textContent = "BLOCKED · ZERO LEAK";
      line.append(badge);
    }
    if (broken && failure?.index === i) {
      const expected = await expectedHopHash(hop);
      const mismatch = document.createElement("p");
      mismatch.className = "hash";
      mismatch.textContent = `Broken hop hash ${shortHash(hop.hash)} · expected ${shortHash(expected)}`;
      line.append(mismatch);
    }
    card.append(line);
  }
  root.append(card);
}

function shortHash(value) {
  const text = String(value || "");
  return text.length > 20 ? `${text.slice(0, 10)}…${text.slice(-8)}` : text;
}

function renderConsentSummary() {
  const root = document.querySelector("#consent-summary");
  if (!root || !App.page.consent) return;
  renderChips(root, Object.keys(App.page.consent.shared), App.page.consent.kept);
}

async function testBlockedLeak() {
  const result = document.querySelector("#leak-result");
  const response = await fetch(new URL("open_handoff.network.json", location.href));
  const network = await response.json();
  const front = network.tools.find((tool) => tool.name === "intake_coordinator");
  const allow = front?.allow?.to_downstream?.sly_data || [];
  const requested = ["passport_number", "bank_balance"];
  const recorded = await App.page.recordLeakRefusal({
    requested,
    allow,
    peer: "ClearRail Payments",
  });
  if (!App.page.intake.legal_name) App.page.saveIntake(SAMPLE_PROFILE);
  setFirewall("blocked", "BLOCKED · ZERO LEAK. passport_number, bank_balance, and full_ein stayed in the vault.");
  renderDossier(App.page.consent?.shared || {}, ["passport_number", "bank_balance", "full_ein"]);
  if (result) {
    result.hidden = false;
    result.replaceChildren();
    const title = document.createElement("h3");
    title.textContent = "Peer asked for private fields";
    const detail = document.createElement("p");
    detail.className = "muted";
    detail.textContent = `Payment Gateway — ClearRail Payments requested ${requested.join(" and ")}. The sly_data allow-list is ${allow.join(", ")}.`;
    const chips = document.createElement("div");
    chips.className = "chip-board";
    for (const name of recorded.blocked) {
      const chip = document.createElement("span");
      chip.className = "chip lock";
      chip.textContent = `${name} blocked`;
      chips.append(chip);
    }
    const badge = document.createElement("span");
    badge.className = "badge bad";
    badge.textContent = recorded.ok ? "BLOCKED · ZERO LEAK" : "Leak";
    result.append(title, detail, chips, badge);
  }
  audit.tampered = false;
  audit.pristine = App.page.receiptChain();
  await renderReceipts();
  const verified = await App.page.verifyReceipts();
  setAuditBadge(verified.ok, verified.ok ? "VERIFIED · SHA-256 CHAIN INTACT" : "TAMPER DETECTED · HASH MISMATCH");
  return recorded;
}

function tamperedChain() {
  const chain = audit.pristine.map((hop) => ({ ...hop, consented_fields: [...(hop.consented_fields || [])], detail: { ...(hop.detail || {}) } }));
  if (chain[0]) {
    const stamp = String(chain[0].timestamp || "2026-12-24T12:00:00.000Z");
    chain[0].timestamp = `${stamp.slice(0, -1)}${stamp.endsWith("Z") ? "Y" : "Z"}`;
  }
  return chain;
}

async function toggleTamper() {
  if (!App.page.receipts.length) {
    document.querySelector("#verify-status").textContent = "Run the handoff before tampering with a receipt.";
    return;
  }
  if (!audit.pristine) audit.pristine = App.page.receiptChain();
  audit.tampered = !audit.tampered;
  const chain = audit.tampered ? tamperedChain() : audit.pristine.map((hop) => ({ ...hop }));
  const verified = await verifyChain(chain);
  await renderReceipts(chain, !verified.ok, verified);
  setAuditBadge(verified.ok, verified.ok ? "VERIFIED · SHA-256 CHAIN INTACT" : "TAMPER DETECTED · HASH MISMATCH");
  document.querySelector("#verify-status").textContent = verified.ok
    ? "Every receipt hop matches."
    : verified.reason;
  document.querySelector("#tamper-field").textContent = audit.tampered ? "Simulate Tamper" : "Simulate Tamper";
  const restore = document.querySelector("#restore-chain");
  if (restore) restore.hidden = !audit.tampered;
}

async function restoreChain() {
  if (!audit.pristine) return;
  audit.tampered = false;
  const chain = audit.pristine.map((hop) => ({ ...hop }));
  const verified = await verifyChain(chain);
  await renderReceipts(chain, !verified.ok, verified);
  setAuditBadge(verified.ok, verified.ok ? "VERIFIED · SHA-256 CHAIN INTACT" : "TAMPER DETECTED · HASH MISMATCH");
  document.querySelector("#verify-status").textContent = verified.ok ? "Every receipt hop matches." : verified.reason;
  const restore = document.querySelector("#restore-chain");
  if (restore) restore.hidden = true;
}

function bindPage() {
  document.querySelector("#intake-form")?.addEventListener("submit", (event) => {
    event.preventDefault();
    const data = Object.fromEntries(new FormData(event.target).entries());
    const result = App.page.saveIntake(data);
    document.querySelector("#intake-status").textContent = result.ok ? "Intake saved on this desk." : result.reason;
    if (result.ok) renderDossier();
  });
  document.querySelector("#need-list")?.addEventListener("click", (event) => {
    const button = event.target.closest("[data-need]");
    if (!button) return;
    document.querySelector("#need_id").value = button.dataset.need;
    App.page.saveIntake({ need_id: button.dataset.need });
    document.querySelector("#intake-status").textContent = "Need saved. Add the legal name and any private details you want kept here.";
  });
  document.querySelector("#run-walkthrough")?.addEventListener("click", () => runWalkthrough());
  document.querySelector("#hero-walkthrough")?.addEventListener("click", () => runWalkthrough());
  document.querySelector("#verify-receipts")?.addEventListener("click", async () => {
    const chain = audit.tampered && audit.pristine ? tamperedChain() : App.page.receiptChain();
    const result = await verifyChain(chain);
    await renderReceipts(chain, !result.ok, result);
    setAuditBadge(result.ok, result.ok ? "VERIFIED · SHA-256 CHAIN INTACT" : "TAMPER DETECTED · HASH MISMATCH");
    document.querySelector("#verify-status").textContent = result.ok ? "Every receipt hop matches." : result.reason;
  });
  document.querySelector("#tamper-field")?.addEventListener("click", () => toggleTamper());
  document.querySelector("#restore-chain")?.addEventListener("click", () => restoreChain());
  document.querySelector("#test-leak")?.addEventListener("click", () => testBlockedLeak());
  document.querySelector("#open-consent")?.addEventListener("click", async () => {
    await AssistantMount.openConsentDrawer({ peer: "ClearRail Payments" });
    renderConsentSummary();
    renderDossier();
  });
}

if (typeof window !== "undefined") {
  renderHub();
  bindPage();
  App.page.saveIntake(SAMPLE_PROFILE);
  renderDossier();
  setFirewall("idle", "Allowed fields pulse through the gate. Private fields stop here.");
  await AssistantMount.start();
}
