# Add Open Handoff to an agentic site in five minutes

Open Handoff is a small protocol on top of the Open Agentic Web MVP profile. A site publishes what referrals it accepts, asks the visitor which fields may travel, and writes a hash-chained receipt the next site can check.

## 1. Publish a capability descriptor

Copy `schema/handoff.schema.json` and write `/.well-known/handoff.json`:

```json
{
  "protocol": "open-handoff/v1",
  "version": 1,
  "site": {
    "name": "Your Site",
    "role": "specialist",
    "network": "your_network",
    "summary": "What referrals you accept."
  },
  "accepts": [
    {
      "need": "merchant-underwriting",
      "shareable_fields": ["legal_name", "jurisdiction", "entity_status", "ein_verified", "ein_last4", "formation_state", "business_category"],
      "never_fields": ["passport_number", "residential_address", "bank_balance", "ubo_dob", "full_ein"]
    }
  ],
  "receipt": { "algorithm": "SHA-256", "chain": "parent_hash", "signature": "ECDSA-P-256" }
}
```

Serve that file with `Access-Control-Allow-Origin: *`, the same way you serve `agent-manifest.json`.

## 2. Name the private-context fields

In your network, every `sly_data` allow rule must name fields. Never use `true` or `"*"`.

```json
"allow": {
  "to_downstream": { "sly_data": ["legal_name", "jurisdiction", "entity_status", "ein_verified", "ein_last4", "formation_state", "business_category", "shipping_region", "kyb_tier", "proof_hash"] }
}
```

## 3. Ask before a handoff

Import the browser library:

```js
import { consentRows, approvedNames, redactFields, appendReceipt, verifyChain } from "./handoff-kit/src/index.js";
```

Show every field. Let the visitor untick any of them. Send only `redactFields(...).shared`.

## 4. Write a receipt

```js
const chain = [];
await appendReceipt(chain, {
  step: "handoff",
  inputs: shared,
  consented_fields: Object.keys(shared),
  peer_origin: peerOrigin,
  timestamp: new Date().toISOString(),
  detail: { need: "merchant-underwriting" },
});
```

The visitor, or the next site, runs `verifyChain(chain)` in the browser.

## 4b. Receive a handoff on a static page

The coordinator puts the consented packet in the specialist URL hash:

```js
import { handoffPageUrl, makeHandoffPacket, readHandoffHash, selectAcceptedFields } from "./handoff-kit/src/index.js";

const packet = makeHandoffPacket({
  from: "Your coordinator",
  fromOrigin: location.origin,
  parentHash: receipt.hash,
  fields: shared,
});
const next = handoffPageUrl("https://specialist.example/", packet, location.href);
```

The specialist reads `location.hash`, keeps only its `shareable_fields`, and writes a receipt whose `parent_hash` is the coordinator receipt.

## 5. Check the files

```shell
node handoff-kit/bin/validate.mjs .well-known/handoff.json
node conformance/check_site.mjs https://your-site.example/
```

Receipts prove what this runtime recorded: which fields the visitor approved, which origin was named, and that later hops still match. They do not prove what a peer did inside its own systems.
