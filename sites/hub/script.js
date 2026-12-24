import { HUB, NEEDS, FIELD_CATALOG, DEFAULT_SHARE, NEVER_FIELDS, PEER_PATHS } from "./data.js";
import {
  appendReceipt,
  attachSignature,
  verifyChain,
  redactFields,
  consentRows,
  approvedNames,
  makeHandoffPacket,
  makeReceiptKeys,
  handoffPageUrl,
} from "./kit/src/index.js";

/**
 * Hub page state. Buttons, the walkthrough and the agent actions all call these methods.
 */
export class App {
  static page = new App();

  constructor() {
    this.version = 0;
    this.intake = {
      need_id: "",
      legal_name: "",
      jurisdiction: "",
      entity_status: "",
      ein_verified: "",
      ein_last4: "",
      formation_state: "",
      business_category: "",
      shipping_region: "",
      kyb_tier: "",
      proof_hash: "",
      passport_number: "",
      residential_address: "",
      bank_balance: "",
      ubo_dob: "",
      full_ein: "",
    };
    this.peers = [];
    this.consent = null;
    this.receipts = [];
    this.keys = null;
    this.delivery = null;
  }

  needs() {
    return NEEDS.map((need) => ({ ...need }));
  }

  fieldCatalog() {
    const values = this.intake;
    const catalog = {};
    for (const [name, meta] of Object.entries(FIELD_CATALOG)) {
      catalog[name] = { ...meta, value: values[name] || "" };
    }
    return catalog;
  }

  publicIntake() {
    const intake = {};
    for (const name of ["need_id", ...DEFAULT_SHARE]) {
      intake[name] = this.intake[name] || "";
    }
    return intake;
  }

  keptPrivateFields() {
    return NEVER_FIELDS.filter((name) => this.intake[name]);
  }

  getState() {
    return {
      ok: true,
      hub: { ...HUB },
      needs: this.needs(),
      intake: this.publicIntake(),
      kept_private_fields: this.keptPrivateFields(),
      peers: this.peers.map((peer) => ({ ...peer })),
      consent: this.consent,
      receipt_count: this.receipts.length,
      version: this.version,
      limits: "This vault cannot underwrite a merchant or open a trade account. Those happen on the specialist sites after you approve a handoff. Passport number, residential address, bank balance, owner date of birth and the full EIN stay on this page and are not returned here.",
    };
  }

  saveIntake(fields) {
    const next = { ...this.intake };
    for (const key of Object.keys(next)) {
      if (fields[key] !== undefined) next[key] = String(fields[key]).trim();
    }
    if (fields.need_id) {
      const need = NEEDS.find((item) => item.id === fields.need_id);
      if (!need) return { ok: false, reason: "That onboarding need is not on this vault's list.", field: "need_id" };
      next.need_id = need.id;
    }
    if (/^\d{2}-\d{7}$/.test(next.ein_verified) && !next.full_ein) {
      next.full_ein = next.ein_verified;
    }
    if (/^\d{2}-\d{7}$/.test(next.full_ein)) {
      next.ein_verified = "verified";
      next.ein_last4 = next.full_ein.slice(-4);
    }
    if (next.jurisdiction && !next.formation_state) {
      next.formation_state = next.jurisdiction.replace(/\s+LLC$/i, "").trim();
    }
    if (next.legal_name && next.entity_status === "Active" && !next.kyb_tier) next.kyb_tier = "Qualified";
    if (next.legal_name && !next.proof_hash) next.proof_hash = "7c3e91ab";
    if (!next.legal_name && !next.need_id) {
      return { ok: false, reason: "Enter the legal name or pick an onboarding need.", field: "legal_name" };
    }
    this.intake = next;
    this.version += 1;
    return {
      ok: true,
      intake: this.publicIntake(),
      kept_private_fields: this.keptPrivateFields(),
      version: this.version,
    };
  }

  localPeers() {
    const base = typeof location !== "undefined" ? location.href : "http://127.0.0.1/";
    return Object.values(PEER_PATHS).map((peer) => {
      const handoff = new URL(peer.handoff, base).href;
      return {
        name: peer.name,
        label: peer.label,
        handoff: peer.handoff,
        network: peer.network,
        page: peer.page,
        ok: true,
        contacted: false,
        origin: new URL(handoff).origin,
        descriptor: peer.descriptor,
      };
    });
  }

  async discoverPeers({ contact = false } = {}) {
    // Listing specialists uses the vault's own published catalog. Contacting a
    // specialist origin waits until the visitor approves a handoff or partner check.
    if (!contact) {
      this.peers = this.localPeers();
      this.version += 1;
      return { ok: true, peers: this.peers.map((peer) => ({ ...peer })), version: this.version, contacted: false };
    }
    const found = [];
    for (const peer of Object.values(PEER_PATHS)) {
      const url = new URL(peer.handoff, location.href).href;
      try {
        const response = await fetch(url, { credentials: "omit" });
        if (!response.ok) {
          found.push({ ...this.localPeers().find((item) => item.name === peer.name), ok: false, reason: `handoff.json returned ${response.status}` });
          continue;
        }
        const descriptor = await response.json();
        found.push({
          ...peer,
          ok: true,
          contacted: true,
          origin: new URL(url).origin,
          descriptor,
        });
      } catch (error) {
        found.push({ ...this.localPeers().find((item) => item.name === peer.name), ok: false, reason: String(error.message || error) });
      }
    }
    this.peers = found;
    this.version += 1;
    return { ok: true, peers: found, version: this.version, contacted: true };
  }

  consentPreview() {
    return consentRows(this.fieldCatalog(), DEFAULT_SHARE);
  }

  applyConsent(rows) {
    const names = approvedNames(rows);
    const values = {};
    for (const [name, meta] of Object.entries(this.fieldCatalog())) {
      values[name] = meta.value;
    }
    const redacted = redactFields(values, names, NEVER_FIELDS);
    this.consent = {
      shared: redacted.shared,
      kept: Object.keys(redacted.kept),
      refused: redacted.refused,
      approved: names,
    };
    return { ok: true, consent: this.consent, version: this.version };
  }

  checkHandoff(args) {
    if (!this.consent) {
      return { ok: false, reason: "Approve the fields to share before a handoff." };
    }
    if (!args.peer) {
      return { ok: false, reason: "Name the specialist site.", field: "peer" };
    }
    if (!this.peers.length) this.peers = this.localPeers();
    const peer = this.peers.find((item) => (
      item.name === args.peer || item.label === args.peer || item.network === args.peer
    ));
    if (!peer || !peer.ok) {
      return { ok: false, reason: "Discover the specialist sites first, and pick one that answered." };
    }
    if (args.expectedVersion !== undefined && args.expectedVersion !== this.version) {
      return { ok: false, reason: "The intake changed. Read the vault state again." };
    }
    return { ok: true, peer, shared: this.consent.shared };
  }

  async sendHandoff(args) {
    const check = this.checkHandoff(args);
    if (!check.ok) return check;
    const timestamp = new Date().toISOString();
    await this.recordHop({
      step: "consent",
      inputs: { approved: this.consent.approved, kept: this.consent.kept },
      consented_fields: this.consent.approved,
      peer_origin: check.peer.origin,
      timestamp,
      detail: { peer: check.peer.name },
    });
    const handoffReceipt = await this.recordHop({
      step: "handoff",
      inputs: check.shared,
      consented_fields: Object.keys(check.shared),
      peer_origin: check.peer.origin,
      timestamp: new Date().toISOString(),
      detail: {
        peer: check.peer.name,
        network: check.peer.network,
        shared: check.shared,
      },
    });
    const packet = makeHandoffPacket({
      from: HUB.name,
      fromOrigin: typeof location !== "undefined" ? location.origin : "local",
      parentHash: handoffReceipt.hash,
      fields: check.shared,
    });
    const pageUrl = typeof location !== "undefined"
      ? handoffPageUrl(check.peer.page, packet, location.href)
      : check.peer.page;
    const peerReceipt = typeof document !== "undefined"
      ? await deliverToPeer(check.peer, pageUrl)
      : null;
    if (peerReceipt) {
      const linked = await verifyChain([peerReceipt], handoffReceipt.hash);
      if (!linked.ok) {
        return { ok: false, reason: linked.reason, pageUrl };
      }
      this.receipts.push(peerReceipt);
    }
    this.delivery = { peer: check.peer.name, pageUrl, received: Boolean(peerReceipt) };
    this.version += 1;
    return {
      ok: true,
      peer: check.peer.name,
      shared: check.shared,
      kept: this.consent.kept,
      receipt: handoffReceipt,
      peer_receipt: peerReceipt,
      pageUrl,
      delivered: Boolean(peerReceipt),
      version: this.version,
    };
  }

  async recordLeakRefusal({ requested, allow, peer }) {
    const blocked = requested.filter((name) => !allow.includes(name) || NEVER_FIELDS.includes(name));
    const receipt = await this.recordHop({
      step: "leak_refusal",
      inputs: { requested, allow, blocked },
      consented_fields: [],
      peer_origin: typeof location !== "undefined" ? location.origin : "local",
      timestamp: new Date().toISOString(),
      detail: {
        peer,
        requested,
        allow,
        blocked,
        result: "BLOCKED · NEVER LEFT BROWSER",
      },
    });
    this.version += 1;
    return { ok: blocked.length === requested.length, blocked, receipt };
  }

  async recordHop(entry) {
    const receipt = await appendReceipt(this.receipts, entry);
    if (typeof crypto !== "undefined" && crypto.subtle) {
      if (!this.keys) this.keys = await makeReceiptKeys();
      await attachSignature(receipt, this.keys);
    }
    return receipt;
  }

  async verifyReceipts() {
    return verifyChain(this.receipts);
  }

  receiptChain() {
    return this.receipts.map((hop) => ({ ...hop }));
  }
}

/**
 * Open the specialist page with the consented packet and wait for its receipt.
 * The packet travels in the URL hash, so the specialist server never sees the fields.
 */
function deliverToPeer(peer, pageUrl) {
  return new Promise((resolve) => {
    const panel = document.querySelector("#peer-visit");
    const frame = document.querySelector("#peer-frame");
    const link = document.querySelector("#peer-visit-link");
    const title = document.querySelector("#peer-visit-title");
    if (panel) panel.hidden = false;
    if (title) title.textContent = peer.label || peer.name;
    if (link) {
      link.href = pageUrl;
      link.textContent = `Open ${peer.label || peer.name} with this handoff`;
    }
    if (!frame) {
      resolve(null);
      return;
    }
    const peerOrigin = new URL(pageUrl).origin;
    const timer = setTimeout(() => {
      window.removeEventListener("message", onMessage);
      resolve(null);
    }, 10000);
    function onMessage(event) {
      if (event.origin !== peerOrigin) return;
      if (event.source !== frame.contentWindow) return;
      if (!event.data || event.data.type !== "open-handoff-receipt") return;
      clearTimeout(timer);
      window.removeEventListener("message", onMessage);
      resolve(event.data.receipt || null);
    }
    window.addEventListener("message", onMessage);
    frame.src = pageUrl;
  });
}

export function renderHub() {
  const state = App.page.getState();
  const needs = document.querySelector("#need-list");
  if (needs) {
    needs.innerHTML = state.needs.map((need) => (
      `<button type="button" class="need" data-need="${need.id}"><strong>${need.title}</strong><span>${need.summary}</span></button>`
    )).join("");
  }
}
