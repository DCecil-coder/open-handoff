# Open Handoff

A founder should be able to qualify a US LLC once and open accounts on independent sites without re-uploading a passport, home address, bank balance, or full EIN. Open Handoff is the Zero-Leak KYB entry for the Open Agentic Web Challenge: three peer websites, a field-level consent gate, a `sly_data` Privacy Firewall, and a hash-chained receipt the visitor can recompute in the browser.

All profile data is synthetic. The sample company is **Northstar Goods LLC**, an active Wyoming LLC in e-commerce retail that ships to the US and EU.

## Live origins

Each site is its own HTTPS origin and its own Cloudflare Pages project. Host each deploy bundle at the project root.

| Site | Live origin | Role |
| --- | --- | --- |
| KYB Vault Hub | https://open-handoff-hub.pages.dev | Qualifies the business once and asks which compliance fields may travel |
| ClearRail Payments | https://clearrail-kyb.pages.dev | Independent payment gateway that pre-qualifies a merchant tier and fee |
| Meridian Supply Co. | https://meridian-kyb.pages.dev | Independent wholesale supplier that pre-qualifies a Net-30 trade account |

The production bundles point every manifest, agent card, peer link, and handoff target at those three origins. A specialist hosted at its own root does not depend on `/gateway/` or `/supplier/` subpaths.

## Zero-Leak KYB

The vault keeps the sensitive record: passport number, residential address, bank balance, owner date of birth, and the full EIN. A specialist receives only the fields the visitor approved, such as legal name, formation state, EIN verification, last four, KYB tier, and proof hash.

The `sly_data` Privacy Firewall is the named allow-list in each published network. Allowed fields may cross to a peer. Private fields stay in the browser. **Test Blocked Leak** asks for `passport_number` and `bank_balance`; the firewall refuses both with `BLOCKED · ZERO LEAK` and writes a signed refusal hop.

## Tamper-evident receipts

Each hop hashes the step, inputs, consented fields, peer origin, timestamp, parent hash, and detail with SHA-256. The first parent is 64 zeroes. Optional ECDSA P-256 signatures cover the hop hash. **Simulate Tamper** changes one character of a prior hop; the certificate seal flips to `TAMPER DETECTED · HASH MISMATCH` until **Restore Valid Chain**.

## Judge path

1. Open the KYB Vault Hub.
2. Press **Try 60-Second Handoff**. The walkthrough saves Northstar Goods LLC, reads each specialist descriptor, and opens the consent drawer. Confirm the ticked fields. ClearRail Payments receives only those fields and returns a signed receipt. The leak test and the tamper check then run on the same chain.
3. Open the live vault and type a KYB question. The default router is the keyless judge Worker at `https://open-handoff-ai.lemonhq.workers.dev/v1/chat/completions`. The status pill reads `LIVE AI · KEYLESS JUDGE MODE` when that Worker answers. **AI model settings** still accepts a visitor key. If the Worker is unreachable, the page stays usable and the pill reads `LOCAL FALLBACK · LIVE AI UNREACHABLE`.

## Run locally

```shell
npm run build
npm test
npm run serve
```

Then open http://127.0.0.1:8080/. The local preview keeps the three sites on one origin at `/`, `/gateway/`, and `/supplier/`. The server sends `Access-Control-Allow-Origin: *` on the public agent files.

## Conformance and listing

The official checker `node conformance/check_site.mjs` from [cognizant-ai-labs/agentic-web](https://github.com/cognizant-ai-labs/agentic-web), run on 24 Dec 2026 against the three live HTTPS origins, gave **28/28 PASS (0 warnings, 0 failures)** on each origin. That includes the live-model check P2, where the keyless Worker answered the page's request with 200, and the partner check P5, where the hub asked before contacting ClearRail Payments.

```shell
node conformance/check_site.mjs https://open-handoff-hub.pages.dev/
node conformance/check_site.mjs https://clearrail-kyb.pages.dev/
node conformance/check_site.mjs https://meridian-kyb.pages.dev/
```

All three origins are listed in the official agentic websites list through [Cognizant PR #381](https://github.com/cognizant-ai-labs/agentic-web/pull/381) (merged).

The earlier local Stage One output, recorded before the keyless Worker was the default router, is in [CONFORMANCE.md](CONFORMANCE.md). That run used the local preview and skipped the real model request. Check the local preview with:

```shell
node /path/to/agentic-web/conformance/check_site.mjs http://127.0.0.1:8080/ --local-site
node /path/to/agentic-web/conformance/check_site.mjs http://127.0.0.1:8080/gateway/ --local-site
node /path/to/agentic-web/conformance/check_site.mjs http://127.0.0.1:8080/supplier/ --local-site
```

`npm test` runs the handoff-kit, consent, receipt, leak-refusal, and tamper tests.

## Cloudflare Pages bundles

```shell
npm run build
npm run build:pages
```

That writes three standalone directories:

- `dist/pages/hub` for https://open-handoff-hub.pages.dev
- `dist/pages/gateway` for https://clearrail-kyb.pages.dev
- `dist/pages/supplier` for https://meridian-kyb.pages.dev

Each directory has its own root `index.html`, `.well-known/`, public agent files, and a `_headers` file that sets `Access-Control-Allow-Origin: *`. Deploy each directory as the root of its Pages project. `scripts/set-origins.mjs` rewrites partner URLs when the origins change.

## Keyless judge Worker

```shell
cd worker
npx wrangler deploy
```

The live Worker is at https://open-handoff-ai.lemonhq.workers.dev (health: https://open-handoff-ai.lemonhq.workers.dev/health). It serves `POST /v1/chat/completions`, `OPTIONS`, and `GET /health`. It calls Workers AI `@cf/meta/llama-3.1-8b-instruct-fast` and returns an OpenAI-style chat completion, so the browser never holds a provider key. It sends `Access-Control-Allow-Origin: *`, caps the request body at 32 KB and 24 messages, and limits each IP to 20 requests per minute.

## Community kit

See [handoff-kit/INTEGRATION.md](handoff-kit/INTEGRATION.md). Validate a descriptor with:

```shell
node handoff-kit/bin/validate.mjs sites/hub/.well-known/handoff.json
```

## Limits

- Receipts prove what this runtime recorded: consented fields, named origin, and an unbroken hash chain. They do not prove what a peer did inside its own systems.
- The sample sites use fixed underwriting and trade-credit rules. All profile data is synthetic.
- Live model calls do not need a visitor key. The default router on all three sites is the keyless proxy at `https://open-handoff-ai.lemonhq.workers.dev`, a Cloudflare Worker that calls Workers AI `@cf/meta/llama-3.1-8b-instruct-fast`. A visitor can optionally add their own key under **AI model settings**. No publisher key is stored in this repository.
- With the small keyless model, some open-ended chat prompts can loop on tool calls until the agent reaches its step limit. **Try 60-Second Handoff** and the page buttons run the same consent, redaction, leak-refusal, and receipt code, so the full handoff can always be shown.
- The reference browser runtime is copied unchanged from the Open Agentic Web agentify-website skill. `vendor/agentify-scripts/build_network.mjs` is that skill's network builder, kept so `npm run build` works without a separate clone.

## License

Apache-2.0. See [LICENSE](LICENSE).
