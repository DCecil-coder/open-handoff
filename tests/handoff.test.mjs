import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { validateHandoffDescriptor } from "../handoff-kit/src/validate.js";
import { redactFields, consentRows, approvedNames } from "../handoff-kit/src/consent.js";
import { appendReceipt, attachSignature, makeReceiptKeys, verifyChain } from "../handoff-kit/src/receipts.js";
import { makeHandoffPacket, selectAcceptedFields } from "../handoff-kit/src/packet.js";
import { App as Hub } from "../sites/hub/script.js";
import { App as Gateway } from "../sites/gateway/script.js";
import { App as Supplier } from "../sites/supplier/script.js";
import { SAMPLE_PROFILE, NEVER_FIELDS } from "../sites/hub/data.js";

test("handoff descriptors validate", async () => {
  for (const path of [
    "sites/hub/.well-known/handoff.json",
    "sites/gateway/.well-known/handoff.json",
    "sites/supplier/.well-known/handoff.json",
  ]) {
    const doc = JSON.parse(await readFile(new URL(`../${path}`, import.meta.url), "utf8"));
    const result = validateHandoffDescriptor(doc);
    assert.equal(result.ok, true, result.errors.join("; "));
  }
});

test("star shareable fields fail validation", () => {
  const result = validateHandoffDescriptor({
    protocol: "open-handoff/v1",
    version: 1,
    site: { name: "X", role: "specialist", network: "x" },
    accepts: [{ need: "n", shareable_fields: ["*"] }],
    receipt: { algorithm: "SHA-256", chain: "parent_hash" },
  });
  assert.equal(result.ok, false);
});

test("consent redacts private KYB fields even if ticked", () => {
  const fields = {
    legal_name: "Northstar Goods LLC",
    passport_number: "X00000000",
    bank_balance: "12500",
  };
  const result = redactFields(fields, ["legal_name", "passport_number"], NEVER_FIELDS);
  assert.deepEqual(result.shared, { legal_name: "Northstar Goods LLC" });
  assert.equal(result.kept.passport_number, "X00000000");
  assert.deepEqual(result.refused, ["passport_number"]);
});

test("consent rows lock private KYB fields", () => {
  const rows = consentRows({
    legal_name: { label: "Legal name", value: "Northstar Goods LLC", private: false },
    passport_number: { label: "Passport number", value: "X00000000", private: true },
  }, ["legal_name", "passport_number"]);
  assert.equal(rows[0].share, true);
  assert.equal(rows[1].share, false);
  assert.equal(rows[1].locked, true);
  assert.deepEqual(approvedNames(rows), ["legal_name"]);
});

test("receipt chain verifies and detects tampering", async () => {
  const chain = [];
  await appendReceipt(chain, {
    step: "consent",
    inputs: { legal_name: "Northstar Goods LLC" },
    consented_fields: ["legal_name"],
    peer_origin: "https://gateway.example",
    timestamp: "2026-12-24T12:00:00.000Z",
  });
  await appendReceipt(chain, {
    step: "handoff",
    inputs: { legal_name: "Northstar Goods LLC", ein_verified: "99-0412837" },
    consented_fields: ["legal_name", "ein_verified"],
    peer_origin: "https://gateway.example",
    timestamp: "2026-12-24T12:00:01.000Z",
  });
  assert.equal((await verifyChain(chain)).ok, true);
  chain[1].consented_fields = ["passport_number"];
  const broken = await verifyChain(chain);
  assert.equal(broken.ok, false);
});

test("hub profile and specialist checks are grounded", () => {
  const hub = new Hub();
  const saved = hub.saveIntake(SAMPLE_PROFILE);
  assert.equal(saved.ok, true);
  assert.equal(hub.getState().intake.legal_name, "Northstar Goods LLC");
  assert.equal(hub.getState().intake.ein_verified, "verified");
  assert.equal(hub.getState().intake.ein_last4, "2837");
  assert.equal(hub.getState().intake.formation_state, "Wyoming");
  for (const field of NEVER_FIELDS) {
    assert.equal(Object.hasOwn(saved.intake, field), false);
    assert.equal(Object.hasOwn(hub.getState().intake, field), false);
    assert.equal(JSON.stringify(saved).includes(SAMPLE_PROFILE[field]), false);
    assert.equal(JSON.stringify(hub.getState()).includes(SAMPLE_PROFILE[field]), false);
  }
  assert.deepEqual(hub.getState().kept_private_fields, NEVER_FIELDS);
  assert.equal(hub.intake.passport_number, "X00000000");

  const gateway = new Gateway();
  const quote = gateway.checkMerchantEligibility({
    legal_name: "Northstar Goods LLC",
    jurisdiction: "Wyoming LLC",
    entity_status: "Active",
    ein_verified: "verified",
    ein_last4: "2837",
    business_category: "E-commerce Retail",
  });
  assert.equal(quote.eligible, true);
  assert.equal(quote.tier, "Preferred");
  assert.equal(quote.fee, "2.4% + $0.30");

  const supplier = new Supplier();
  const credit = supplier.checkTradeCredit({
    legal_name: "Northstar Goods LLC",
    jurisdiction: "Wyoming LLC",
    entity_status: "Active",
    shipping_region: "US & EU",
  });
  assert.equal(credit.eligible, true);
  assert.equal(credit.terms, "Net-30");
  assert.equal(credit.limit_usd, 25000);
  assert.equal(Object.hasOwn(credit.profile, "ein_verified"), false);
});

test("irreversible gateway and supplier writes refuse stale versions", async () => {
  const gateway = new Gateway();
  const stale = gateway.checkReservation({ id: "uw-mon-am", expectedVersion: 9 });
  assert.equal(stale.ok, false);
  const taken = gateway.checkReservation({ id: "uw-wed-am", expectedVersion: 0 });
  assert.equal(taken.ok, false);
  const reserved = await gateway.reserveOnboardingSlot({ id: "uw-mon-am", expectedVersion: 0 });
  assert.equal(reserved.ok, true);
  assert.match(reserved.reservation.code, /^CR-/);
  assert.equal((await gateway.verifyReceipts()).ok, true);

  const supplier = new Supplier();
  const opened = await supplier.openTradeApplication({ expectedVersion: 0 });
  assert.equal(opened.ok, true);
  assert.match(opened.application.code, /^MS-/);
  const again = supplier.checkApplication({ expectedVersion: opened.version });
  assert.equal(again.ok, false);
  assert.equal((await supplier.verifyReceipts()).ok, true);
});

test("specialist keeps only accepted fields and links the parent receipt", async () => {
  const picked = selectAcceptedFields(
    { legal_name: "Northstar Goods LLC", passport_number: "X00000000", bank_balance: "12500" },
    ["legal_name", "jurisdiction", "entity_status", "ein_verified", "business_category"],
    NEVER_FIELDS,
  );
  assert.deepEqual(picked.accepted, { legal_name: "Northstar Goods LLC" });
  assert.deepEqual(picked.dropped, ["passport_number", "bank_balance"]);

  const parent = "ab".repeat(32);
  const packet = makeHandoffPacket({
    from: "Open Handoff",
    fromOrigin: "https://hub.example",
    parentHash: parent,
    fields: {
      ...SAMPLE_PROFILE,
    },
  });
  const gateway = new Gateway();
  const result = await gateway.acceptIncoming(`#handoff=${encodeURIComponent(JSON.stringify(packet))}`);
  assert.equal(result.ok, true);
  assert.equal(result.handoff.legal_name, "Northstar Goods LLC");
  assert.equal(result.handoff.passport_number, undefined);
  assert.ok(result.dropped.includes("passport_number"));
  assert.ok(result.dropped.includes("bank_balance"));
  assert.ok(result.dropped.includes("full_ein"));
  assert.equal(result.handoff.ein_last4, "2837");
  assert.equal(result.handoff.full_ein, undefined);
  assert.equal(result.receipt.parent_hash, parent);
  assert.equal(typeof result.receipt.signature, "string");
  assert.equal((await gateway.verifyReceipts()).ok, true);

  const supplier = new Supplier();
  const supplierResult = await supplier.acceptIncoming(`#handoff=${encodeURIComponent(JSON.stringify(packet))}`);
  assert.equal(supplierResult.handoff.shipping_region, "US & EU");
  assert.equal(supplierResult.handoff.ein_verified, undefined);
  assert.ok(supplierResult.dropped.includes("ein_verified"));
  assert.ok(supplierResult.dropped.includes("ubo_dob"));
  assert.equal((await supplier.verifyReceipts()).ok, true);
});

test("over-asking peer leak is refused and logged on the hash chain", async () => {
  const hub = new Hub();
  hub.saveIntake(SAMPLE_PROFILE);
  const network = JSON.parse(await readFile(new URL("../sites/hub/open_handoff.network.json", import.meta.url), "utf8"));
  const front = network.tools.find((tool) => tool.name === "intake_coordinator");
  const allow = front.allow.to_downstream.sly_data;
  assert.deepEqual(allow, ["legal_name", "jurisdiction", "entity_status", "ein_verified", "ein_last4", "formation_state", "business_category", "shipping_region", "kyb_tier", "proof_hash"]);
  const leak = await hub.recordLeakRefusal({
    requested: ["passport_number", "bank_balance"],
    allow,
    peer: "ClearRail Payments",
  });
  assert.equal(leak.ok, true);
  assert.deepEqual(leak.blocked, ["passport_number", "bank_balance"]);
  assert.equal(leak.receipt.step, "leak_refusal");
  assert.equal(leak.receipt.detail.result, "BLOCKED · NEVER LEFT BROWSER");
  assert.equal((await hub.verifyReceipts()).ok, true);
  hub.receipts[0].consented_fields = ["passport_number"];
  assert.equal((await hub.verifyReceipts()).ok, false);
});

test("tamper detection fails when one character of a prior hop payload changes", async () => {
  const chain = [];
  await appendReceipt(chain, {
    step: "consent",
    inputs: { legal_name: "Northstar Goods LLC" },
    consented_fields: ["legal_name"],
    peer_origin: "https://gateway.example",
    timestamp: "2026-12-24T12:00:00.000Z",
  });
  await appendReceipt(chain, {
    step: "handoff",
    inputs: { legal_name: "Northstar Goods LLC", ein_last4: "2837" },
    consented_fields: ["legal_name", "ein_last4"],
    peer_origin: "https://gateway.example",
    timestamp: "2026-12-24T12:00:01.000Z",
  });
  assert.equal((await verifyChain(chain)).ok, true);
  const tampered = chain.map((hop) => ({ ...hop, consented_fields: [...hop.consented_fields] }));
  tampered[0].timestamp = "2026-12-24T12:00:00.000Y";
  const broken = await verifyChain(tampered);
  assert.equal(broken.ok, false);
  assert.equal(broken.index, 0);
  assert.equal((await verifyChain(chain)).ok, true);
});

test("discover peers lists specialists without contacting them", async () => {
  const original = globalThis.fetch;
  let calls = 0;
  globalThis.fetch = async () => {
    calls += 1;
    throw new Error("discoverPeers must not contact a specialist");
  };
  try {
    const result = await Hub.page.discoverPeers();
    assert.equal(calls, 0);
    assert.equal(result.contacted, false);
    assert.equal(result.peers.length, 2);
    assert.equal(result.peers.every((peer) => peer.ok && peer.contacted === false), true);
  } finally {
    globalThis.fetch = original;
  }
});

test("signed receipt fails verification after the hash is reused on changed fields", async () => {
  const chain = [];
  const receipt = await appendReceipt(chain, {
    step: "handoff",
    inputs: { legal_name: "Northstar Goods LLC" },
    consented_fields: ["legal_name"],
    peer_origin: "https://gateway.example",
    timestamp: "2026-12-24T12:00:00.000Z",
  });
  const keys = await makeReceiptKeys();
  await attachSignature(receipt, keys);
  assert.equal((await verifyChain(chain)).ok, true);
  receipt.consented_fields = ["passport_number"];
  assert.equal((await verifyChain(chain)).ok, false);
});
