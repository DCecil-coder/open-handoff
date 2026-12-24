import { ACCEPTS, GATEWAY, RULES, SLOTS } from "./data.js";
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
    this.reservations = [];
    this.receipts = [];
    this.handoff = null;
    this.chainStart = null;
    this.keys = null;
    this.dropped = [];
  }

  slotIds() {
    return SLOTS.map((slot) => slot.id);
  }

  getState() {
    return {
      ok: true,
      gateway: { ...GATEWAY },
      rules: { ...RULES },
      slots: SLOTS.map((slot) => ({ ...slot })),
      reservations: this.reservations.map((item) => ({ ...item })),
      handoff: this.handoff,
      version: this.version,
      limits: "ClearRail Payments cannot collect passport numbers, home addresses, bank balances, or owner dates of birth, and it cannot open a wholesale trade account.",
    };
  }

  profileFrom(query = {}) {
    const source = { ...(this.handoff || {}), ...query };
    return {
      legal_name: String(source.legal_name || "").trim(),
      jurisdiction: String(source.jurisdiction || "").trim(),
      entity_status: String(source.entity_status || "").trim(),
      ein_verified: String(source.ein_verified || "").trim(),
      ein_last4: String(source.ein_last4 || "").trim(),
      business_category: String(source.business_category || "").trim(),
    };
  }

  checkMerchantEligibility(query = {}) {
    const profile = this.profileFrom(query);
    const reasons = [];
    if (!profile.legal_name) reasons.push("legal_name is required");
    if (profile.entity_status !== RULES.allowed_status) reasons.push("entity_status must be Active");
    if (!RULES.allowed_jurisdictions.includes(profile.jurisdiction)) reasons.push("jurisdiction is outside the underwriting list");
    const verifiedEin = profile.ein_verified === "verified" && /^\d{4}$/.test(profile.ein_last4);
    const legacyEin = /^\d{2}-\d{7}$/.test(profile.ein_verified);
    if (!verifiedEin && !legacyEin) reasons.push("ein_verified must be a verified EIN");
    if (!RULES.allowed_categories.includes(profile.business_category)) reasons.push("business_category is outside underwriting");
    const preferred = reasons.length === 0
      && profile.jurisdiction.includes("Wyoming")
      && profile.business_category === "E-commerce Retail";
    const outcome = reasons.length ? RULES.tiers.declined : preferred ? RULES.tiers.preferred : RULES.tiers.standard;
    return {
      ok: true,
      eligible: reasons.length === 0,
      profile,
      tier: outcome.tier,
      fee: outcome.fee,
      note: outcome.note,
      reasons,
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
      ein_verified: picked.accepted.ein_verified || "",
      ein_last4: picked.accepted.ein_last4 || "",
      formation_state: picked.accepted.formation_state || "",
      business_category: picked.accepted.business_category || "",
      shipping_region: picked.accepted.shipping_region || "",
      kyb_tier: picked.accepted.kyb_tier || "",
      proof_hash: picked.accepted.proof_hash || "",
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

  checkReservation(args) {
    const slot = SLOTS.find((item) => item.id === args.id);
    if (!slot) return { ok: false, reason: "That onboarding slot is not on this board.", field: "id" };
    if (!slot.open) return { ok: false, reason: `${slot.day} ${slot.window} is already taken.`, field: "id" };
    if (this.reservations.some((item) => item.id === slot.id)) {
      return { ok: false, reason: "That slot was reserved in this visit.", field: "id" };
    }
    if (args.expectedVersion !== undefined && args.expectedVersion !== this.version) {
      return { ok: false, reason: "The underwriting board changed. Read the gateway state again." };
    }
    return { ok: true, slot };
  }

  async reserveOnboardingSlot(args) {
    const check = this.checkReservation(args);
    if (!check.ok) return check;
    const reservation = {
      code: `CR-${String(this.reservations.length + 1).padStart(4, "0")}`,
      id: check.slot.id,
      day: check.slot.day,
      window: check.slot.window,
    };
    this.reservations.push(reservation);
    this.version += 1;
    const receipt = await appendReceipt(this.receipts, {
      step: "reserve",
      inputs: { id: reservation.id, code: reservation.code },
      consented_fields: ["legal_name", "ein_verified"],
      peer_origin: typeof location !== "undefined" ? location.origin : "local",
      timestamp: new Date().toISOString(),
      detail: reservation,
    });
    if (!this.keys) this.keys = await makeReceiptKeys();
    await attachSignature(receipt, this.keys);
    return { ok: true, reservation, version: this.version, receipt };
  }

  async verifyReceipts() {
    return verifyChain(this.receipts, this.chainStart || undefined);
  }
}
