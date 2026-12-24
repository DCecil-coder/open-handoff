import { ACCEPTS, RULES, SUPPLIER } from "./data.js";
import {
  appendReceipt,
  attachSignature,
  makeReceiptKeys,
  verifyChain,
  readHandoffHash,
  selectAcceptedFields,
} from "./kit/src/index.js";

export class App {
  static page = new App();

  constructor() {
    this.version = 0;
    this.applications = [];
    this.receipts = [];
    this.handoff = null;
    this.chainStart = null;
    this.keys = null;
    this.dropped = [];
  }

  getState() {
    return {
      ok: true,
      supplier: { ...SUPPLIER },
      rules: { ...RULES },
      applications: this.applications.map((item) => ({ ...item })),
      handoff: this.handoff,
      version: this.version,
      limits: "Meridian Supply Co. cannot underwrite card payments, and it does not need or keep an EIN, passport number, home address, bank balance, or owner date of birth.",
    };
  }

  profileFrom(query = {}) {
    const source = { ...(this.handoff || {}), ...query };
    return {
      legal_name: String(source.legal_name || "").trim(),
      jurisdiction: String(source.jurisdiction || "").trim(),
      entity_status: String(source.entity_status || "").trim(),
      shipping_region: String(source.shipping_region || "").trim(),
    };
  }

  checkTradeCredit(query = {}) {
    const profile = this.profileFrom(query);
    const reasons = [];
    if (!profile.legal_name) reasons.push("legal_name is required");
    if (!profile.jurisdiction) reasons.push("jurisdiction is required");
    if (profile.entity_status !== RULES.allowed_status) reasons.push("entity_status must be Active");
    const region = RULES.regions[profile.shipping_region];
    if (!region) reasons.push("shipping_region is outside the trade book");
    const eligible = reasons.length === 0 && Boolean(region?.eligible);
    return {
      ok: true,
      eligible,
      profile,
      terms: eligible ? region.terms : "none",
      limit_usd: eligible ? region.limit_usd : 0,
      reasons,
      note: eligible
        ? `${profile.legal_name} pre-qualifies for a ${region.terms} trade account up to $${region.limit_usd}.`
        : "This entity does not pre-qualify for Net-30 trade credit.",
      version: this.version,
    };
  }

  receiveHandoff(packet) {
    const shared = packet && typeof packet === "object" ? packet : {};
    const picked = selectAcceptedFields(shared, ACCEPTS.shareable, ACCEPTS.never);
    this.handoff = {
      legal_name: picked.accepted.legal_name || "",
      jurisdiction: picked.accepted.jurisdiction || "",
      entity_status: picked.accepted.entity_status || "",
      business_category: picked.accepted.business_category || "",
      shipping_region: picked.accepted.shipping_region || "",
    };
    this.dropped = picked.dropped;
    this.version += 1;
    return { ok: true, handoff: { ...this.handoff }, dropped: [...this.dropped], version: this.version };
  }

  async acceptIncoming(hash = typeof location !== "undefined" ? location.hash : "") {
    const packet = readHandoffHash(hash);
    if (!packet) return { ok: false, reason: "No handoff packet on this page." };
    const recorded = this.receiveHandoff(packet.fields);
    this.chainStart = packet.parent_hash;
    const receipt = await appendReceipt(this.receipts, {
      step: "receive",
      parent_hash: packet.parent_hash,
      inputs: recorded.handoff,
      consented_fields: Object.keys(recorded.handoff).filter((name) => recorded.handoff[name]),
      peer_origin: packet.from_origin || "unknown",
      timestamp: new Date().toISOString(),
      detail: { from: packet.from || "", dropped: recorded.dropped },
    });
    if (!this.keys) this.keys = await makeReceiptKeys();
    await attachSignature(receipt, this.keys);
    const message = { type: "open-handoff-receipt", receipt };
    const target = packet.from_origin && /^https?:/.test(packet.from_origin) ? packet.from_origin : "*";
    if (typeof window !== "undefined" && window.parent !== window) window.parent.postMessage(message, target);
    if (typeof window !== "undefined" && window.opener) window.opener.postMessage(message, target);
    return { ok: true, handoff: recorded.handoff, dropped: recorded.dropped, receipt };
  }

  checkApplication(args) {
    if (this.applications.length) {
      return { ok: false, reason: "A trade application is already open in this visit." };
    }
    if (args.expectedVersion !== undefined && args.expectedVersion !== this.version) {
      return { ok: false, reason: "The trade desk changed. Read the supplier state again." };
    }
    return { ok: true, credit: this.checkTradeCredit() };
  }

  async openTradeApplication(args) {
    const check = this.checkApplication(args);
    if (!check.ok) return check;
    const application = {
      code: `MS-${String(this.applications.length + 1).padStart(4, "0")}`,
      legal_name: check.credit.profile.legal_name || "Pending compliance fields",
      terms: check.credit.terms,
      limit_usd: check.credit.limit_usd,
      eligible: check.credit.eligible,
    };
    this.applications.push(application);
    this.version += 1;
    const receipt = await appendReceipt(this.receipts, {
      step: "trade_application",
      inputs: { code: application.code, terms: application.terms },
      consented_fields: ["legal_name", "shipping_region"],
      peer_origin: typeof location !== "undefined" ? location.origin : "local",
      timestamp: new Date().toISOString(),
      detail: application,
    });
    if (!this.keys) this.keys = await makeReceiptKeys();
    await attachSignature(receipt, this.keys);
    return { ok: true, application, version: this.version, receipt };
  }

  async verifyReceipts() {
    return verifyChain(this.receipts, this.chainStart || undefined);
  }
}
