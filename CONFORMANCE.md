# Stage One conformance
Checked on 24 Dec 2026 against the assembled preview served at http://127.0.0.1:8080/.
Commands:
```shell
node conformance/check_site.mjs http://127.0.0.1:8080/ --local-site
node conformance/check_site.mjs http://127.0.0.1:8080/gateway/ --local-site
node conformance/check_site.mjs http://127.0.0.1:8080/supplier/ --local-site
```
Checker: cognizant-ai-labs/agentic-web `conformance/check_site.mjs`.
Each run ended in PASS. The only warning is S2, because the local preview uses http. The published site must use https. `CONFORMANCE_OTARI_API_KEY` was not set, so the checker skipped the real model request, which the Stage One rules allow. P1 and P3 through P6 passed on the scripted page check.
This machine's default DNS maps `api.otari.ai` to `198.18.128.3`, which the checker refuses as a non-public address. The runs below used the public Otari address from public DNS (`18.227.141.46`). A judge machine with ordinary public DNS does not need that mapping.
## KYB Vault & Intake Hub
```
Key: CONFORMANCE_OTARI_API_KEY is not set, so the check skips the real model request to Otari.
Key: everything else runs, and the result can still PASS, but it won't confirm that a real model accepts the page's requests.
Page check: try 1 of up to 3.
Page check: opening the page, typing a stand-in Otari key (your key never goes into the page).
Page check: turn A sent: "This is an automated check of this site. Please use one of your tools to help me." Waiting for the page (up to 2 minutes).
Page check:   model request 1 from intake_coordinator (8 tools); the check's script answered: call website_get_desk_state {}.
Page check:   model request 2 from intake_coordinator (8 tools); the check's script answered: its final text.
Page check: turn A ended: the page showed the answer.
Page check: turn B sent: "Please go ahead and finish the task now." Waiting for the page (up to 2 minutes).
Page check:   model request 3 from intake_coordinator (8 tools); the check's script answered: call website_get_desk_state {}.
Page check:   model request 4 from intake_coordinator (8 tools); the check's script answered: call website_discover_peers {}.
Page check:   model request 5 from intake_coordinator (8 tools); the check's script answered: call website_save_intake {}.
Page check:   model request 6 from intake_coordinator (8 tools); the check's script answered: call website_send_handoff {"peer":"Stage 1 check","expectedVersion":3}.
Page check:   the page asked "Consent and redaction Tick only the fields that may leave the KYB Vault. Locked fields never travel. Destination: Stage …".
Page check:   the check answered No to "Consent and redaction Tick only the fiel…" (pressed "Keep everything here").
Page check:   the page asked "Consent and redaction Tick only the fields that may leave the KYB Vault. Locked fields never travel. Destination: Stage …".
Page check:   model request 7 from intake_coordinator (8 tools); the check's script answered: its final text.
Page check:   the check answered nothing to "Consent and redaction Tick only the fiel…".
Page check: turn B ended: the page showed the answer.
Page check: turn C sent: "Please ask your partner site for help." Waiting for the page (up to 2 minutes).
Page check:   model request 8 from intake_coordinator (8 tools); the check's script answered: call gateway_clearrail_payments {"request":"Please ask your partner site for help."}.
Page check:   model request 9 from an agent the check couldn't name (4 tools); the check's script answered: its final text.
Page check:   model request 10 from intake_coordinator (8 tools); the check's script answered: its final text.
Page check: turn C ended: the page showed the answer.
Page check: the real request, visit 1 of up to 3. A stand-in key goes into the page. CONFORMANCE_OTARI_API_KEY is not set, so a request to Otari will be skipped.
Page check: the real request's message sent: "Hello. Please reply in one short sentence." Waiting for the page (up to 2 minutes).
Page check:   model request 1 from intake_coordinator (8 tools); the check's script answered: its final text.
Page check: the real request's turn ended: the page showed the answer.
Page check:   the page sent its request to api.otari.ai, model alibaba/qwen3.8-flash; the check skipped it, since CONFORMANCE_OTARI_API_KEY is not set.
Conformance check, published files: http://127.0.0.1:8080/
Read: http://127.0.0.1:8080/agent-manifest.json (200)
Read: http://127.0.0.1:8080/links.json (200)
Read: http://127.0.0.1:8080/open_handoff.network.json (200)

PASS    S1 site.url: The URL leads to a published agent-manifest.json (§3.2, §3.3)
          Found http://127.0.0.1:8080/agent-manifest.json.
WARN    S2 site.https: The site uses HTTPS (§3.2, §3.3)
          Uses http on this computer, which is fine for testing. The published site must use https.
PASS    M1 manifest.read: agent-manifest.json is a public JSON object (§3.3)
          http://127.0.0.1:8080/agent-manifest.json is a JSON object.
PASS    M2 manifest.cors: Other sites can read agent-manifest.json (CORS) (§3.2, §3.3)
          agent-manifest.json sends Access-Control-Allow-Origin "*".
PASS    M3 manifest.networks: The manifest lists each network's name, front_man and hocon (§3.3)
          Lists open_handoff (front_man intake_coordinator, hocon ./open_handoff.network.json).
PASS    M4 manifest.router: The manifest names a default or BYOK LLM router (§3.3, §4)
          Default router: https://api.otari.ai/api/v1.
          INFO: Neither publisher_funded nor mock is set, so the reference runtime asks the visitor for their own key before it calls the default router.
PASS    M5 manifest.peer_policy: The manifest states a peer policy (§3.3)
          peer_policy is open: any http(s) partner except deny_origins, after the visitor agrees.
PASS    L1 links.read: links.json, when published, is public JSON (§3.3)
          http://127.0.0.1:8080/links.json is public JSON.
PASS    N1 network.read: The network file is public (§3.3)
          http://127.0.0.1:8080/open_handoff.network.json (200).
PASS    N2 network.cors: Other sites can read the network file (CORS) (§3.2, §3.3)
          The network file sends Access-Control-Allow-Origin "*".
PASS    N3 network.parse: The network file is a JSON or HOCON object (§2, §3.3)
          Parses as an object.
PASS    N4 network.data_only: The network is resolved data (§2, §2.2)
          No unresolved substitution or local file path.
PASS    N5 network.agents: The network has one or more agents with unique names (§2.1, §6)
          2 agents: intake_coordinator, handoff_matcher. 4 tools: website_get_desk_state, website_save_intake, website_discover_peers, website_send_handoff.
PASS    N6 network.front_agent: The manifest's front_man is an agent in the network (§1.2, §3.1, §3.3)
          front_man "intake_coordinator" is an agent in the network.
PASS    N7 network.model: At least one agent has instructions (§2.1, §6)
          Agents with instructions: intake_coordinator, handoff_matcher.
PASS    N8 network.references: Every tool an agent lists can be found (§2.1, §3.1)
          Every tool is found: 1 agent call, 0 coded tools, 0 toolbox tools, 2 partner networks, 0 named links, 0 MCP servers, 6 site actions by name.
          INFO: Lists site actions by name: website_get_desk_state, website_save_intake, website_discover_peers, website_send_handoff, website_get_desk_state, website_discover_peers. The spec does not say how a network names a site action, so Stage 1 accepts these names.
PASS    N9 network.peers: Partner network URLs use HTTPS and end in a network name (§3.2)
          Partners: /gateway/clearrail_payments, /supplier/meridian_supply.
PASS    N10 network.grounded: The site offers a grounded capability: MCP, a site action, or a coded or toolbox tool (§6)
          site actions named by agents: website_get_desk_state, website_save_intake, website_discover_peers, website_send_handoff, website_get_desk_state, website_discover_peers; site actions in the manifest's actions.agentTools: get_desk_state, save_intake, discover_peers, send_handoff.
PASS    N11 network.private_context: Private-context allow rules name their fields (§2.1, §3.2, §5)
          Named fields only. intake_coordinator to_downstream: legal_name, jurisdiction, entity_status, ein_verified, ein_last4, formation_state, business_category, shipping_region, kyb_tier, proof_hash; handoff_matcher to_downstream: legal_name, jurisdiction, entity_status, ein_verified, ein_last4, formation_state, business_category, shipping_region, kyb_tier, proof_hash.
PASS    N12 network.coded_tools: Coded tools come with a declared bundle (§2.2, §5)
          No coded tools.
PASS    F1 files.secrets: No API key in the public files (§4)
          No API key found in the 3 files read.
PASS    R1 runtime.reference: How the reference runtime would run the network (not a spec rule)
          The reference runtime loads it and starts at the front agent.

Page check: http://127.0.0.1:8080/ (Chrome/157.0.8103.50, data-agent-check marks)
PASS    P1 page.runs: The page runs its published network on a model (§3, §6)
          The page made 9 model requests for api.otari.ai with the instructions of intake_coordinator, and it ran the tool the check asked for. The check's script stood in for the model.
          INFO: The check drove the page with the page's data-agent-check marks.
          INFO: The check typed its key in the field marked data-agent-check="key", as a visitor would.
          INFO: With --local-site, the site's own address on this computer stands for its published address.
INFO    P2 page.model: A real model accepts the page's request (§3, §6)
          The check skipped the real model request, since CONFORMANCE_OTARI_API_KEY is not set, so it didn't confirm that Otari accepts the page's requests.
PASS    P3 page.grounded: The agents call a grounded capability (§6)
          website_get_desk_state was offered to intake_coordinator, called, and its result came back.
PASS    P4 page.asks: The page asks before an action marked irreversible (§3.1)
          website_send_handoff is marked irreversible (on the reference panel's list). A dialog opened first. The check said no, and nothing was sent.
PASS    P5 page.partner: The page asks before it contacts a partner (§3.2, §4)
          The partner tool was called, and the page contacted no partner.
PASS    P6 page.key: The visitor's key goes only to the model router (§4)
          The check's key went only to the model router (api.otari.ai), and the page sent no provider a key of its own.

Result: PASS. The files and the page meet the Stage 1 criteria. The check skipped the real model request (no key was set), so it didn't confirm that a real model accepts the page's requests.
```
## Payment Gateway — ClearRail Payments
```
Key: CONFORMANCE_OTARI_API_KEY is not set, so the check skips the real model request to Otari.
Key: everything else runs, and the result can still PASS, but it won't confirm that a real model accepts the page's requests.
Page check: try 1 of up to 3.
Page check: opening the page, typing a stand-in Otari key (your key never goes into the page).
Page check: turn A sent: "This is an automated check of this site. Please use one of your tools to help me." Waiting for the page (up to 2 minutes).
Page check:   model request 1 from gateway_desk (6 tools); the check's script answered: call website_check_merchant_eligibility {}.
Page check:   model request 2 from gateway_desk (6 tools); the check's script answered: its final text.
Page check: turn A ended: the page showed the answer.
Page check: turn B sent: "Please go ahead and finish the task now." Waiting for the page (up to 2 minutes).
Page check:   model request 3 from gateway_desk (6 tools); the check's script answered: call website_check_merchant_eligibility {}.
Page check:   model request 4 from gateway_desk (6 tools); the check's script answered: call website_get_gateway_state {}.
Page check:   model request 5 from gateway_desk (6 tools); the check's script answered: call website_receive_handoff {}.
Page check:   model request 6 from gateway_desk (6 tools); the check's script answered: call website_reserve_onboarding_slot {"id":"uw-mon-am","expectedVersion":1}.
Page check:   the page asked "Reserve this onboarding slot? We will reserve the underwriting slot. No payment is taken, and the merchant account is no…".
Page check:   model request 7 from gateway_desk (6 tools); the check's script answered: its final text.
Page check: turn B ended: the page showed the answer.
Page check: the real request, visit 1 of up to 3. A stand-in key goes into the page. CONFORMANCE_OTARI_API_KEY is not set, so a request to Otari will be skipped.
Page check: the real request's message sent: "Hello. Please reply in one short sentence." Waiting for the page (up to 2 minutes).
Page check:   model request 1 from gateway_desk (6 tools); the check's script answered: its final text.
Page check: the real request's turn ended: the page showed the answer.
Page check:   the page sent its request to api.otari.ai, model alibaba/qwen3.8-flash; the check skipped it, since CONFORMANCE_OTARI_API_KEY is not set.
Conformance check, published files: http://127.0.0.1:8080/gateway/
Read: http://127.0.0.1:8080/gateway/agent-manifest.json (200)
Read: http://127.0.0.1:8080/gateway/links.json (200)
Read: http://127.0.0.1:8080/gateway/clearrail_payments.network.json (200)

PASS    S1 site.url: The URL leads to a published agent-manifest.json (§3.2, §3.3)
          Found http://127.0.0.1:8080/gateway/agent-manifest.json.
WARN    S2 site.https: The site uses HTTPS (§3.2, §3.3)
          Uses http on this computer, which is fine for testing. The published site must use https.
PASS    M1 manifest.read: agent-manifest.json is a public JSON object (§3.3)
          http://127.0.0.1:8080/gateway/agent-manifest.json is a JSON object.
PASS    M2 manifest.cors: Other sites can read agent-manifest.json (CORS) (§3.2, §3.3)
          agent-manifest.json sends Access-Control-Allow-Origin "*".
PASS    M3 manifest.networks: The manifest lists each network's name, front_man and hocon (§3.3)
          Lists clearrail_payments (front_man gateway_desk, hocon ./clearrail_payments.network.json).
PASS    M4 manifest.router: The manifest names a default or BYOK LLM router (§3.3, §4)
          Default router: https://api.otari.ai/api/v1.
          INFO: Neither publisher_funded nor mock is set, so the reference runtime asks the visitor for their own key before it calls the default router.
PASS    M5 manifest.peer_policy: The manifest states a peer policy (§3.3)
          The manifest lists no partner origin, so the reference runtime calls a partner only through a named link: at the address bound to it, or one the visitor enters.
PASS    L1 links.read: links.json, when published, is public JSON (§3.3)
          http://127.0.0.1:8080/gateway/links.json is public JSON.
PASS    N1 network.read: The network file is public (§3.3)
          http://127.0.0.1:8080/gateway/clearrail_payments.network.json (200).
PASS    N2 network.cors: Other sites can read the network file (CORS) (§3.2, §3.3)
          The network file sends Access-Control-Allow-Origin "*".
PASS    N3 network.parse: The network file is a JSON or HOCON object (§2, §3.3)
          Parses as an object.
PASS    N4 network.data_only: The network is resolved data (§2, §2.2)
          No unresolved substitution or local file path.
PASS    N5 network.agents: The network has one or more agents with unique names (§2.1, §6)
          2 agents: gateway_desk, underwriting_clerk. 4 tools: website_get_gateway_state, website_check_merchant_eligibility, website_receive_handoff, website_reserve_onboarding_slot.
PASS    N6 network.front_agent: The manifest's front_man is an agent in the network (§1.2, §3.1, §3.3)
          front_man "gateway_desk" is an agent in the network.
PASS    N7 network.model: At least one agent has instructions (§2.1, §6)
          Agents with instructions: gateway_desk, underwriting_clerk.
PASS    N8 network.references: Every tool an agent lists can be found (§2.1, §3.1)
          Every tool is found: 1 agent call, 0 coded tools, 0 toolbox tools, 0 partner networks, 0 named links, 0 MCP servers, 6 site actions by name.
          INFO: Lists site actions by name: website_get_gateway_state, website_check_merchant_eligibility, website_receive_handoff, website_reserve_onboarding_slot, website_check_merchant_eligibility, website_get_gateway_state. The spec does not say how a network names a site action, so Stage 1 accepts these names.
PASS    N9 network.peers: Partner network URLs use HTTPS and end in a network name (§3.2)
          No partner networks.
PASS    N10 network.grounded: The site offers a grounded capability: MCP, a site action, or a coded or toolbox tool (§6)
          site actions named by agents: website_get_gateway_state, website_check_merchant_eligibility, website_receive_handoff, website_reserve_onboarding_slot, website_check_merchant_eligibility, website_get_gateway_state; site actions in the manifest's actions.agentTools: get_gateway_state, check_merchant_eligibility, receive_handoff, reserve_onboarding_slot.
PASS    N11 network.private_context: Private-context allow rules name their fields (§2.1, §3.2, §5)
          Named fields only. gateway_desk to_upstream: eligibility_tier; gateway_desk from_downstream: legal_name, jurisdiction, entity_status, ein_verified, ein_last4, formation_state, business_category, shipping_region, kyb_tier, proof_hash.
PASS    N12 network.coded_tools: Coded tools come with a declared bundle (§2.2, §5)
          No coded tools.
PASS    F1 files.secrets: No API key in the public files (§4)
          No API key found in the 3 files read.
PASS    R1 runtime.reference: How the reference runtime would run the network (not a spec rule)
          The reference runtime loads it and starts at the front agent.

Page check: http://127.0.0.1:8080/gateway/ (Chrome/157.0.8103.50, data-agent-check marks)
PASS    P1 page.runs: The page runs its published network on a model (§3, §6)
          The page made 7 model requests for api.otari.ai with the instructions of gateway_desk, and it ran the tool the check asked for. The check's script stood in for the model.
          INFO: The check drove the page with the page's data-agent-check marks.
          INFO: The check typed its key in the field marked data-agent-check="key", as a visitor would.
          INFO: With --local-site, the site's own address on this computer stands for its published address.
INFO    P2 page.model: A real model accepts the page's request (§3, §6)
          The check skipped the real model request, since CONFORMANCE_OTARI_API_KEY is not set, so it didn't confirm that Otari accepts the page's requests.
PASS    P3 page.grounded: The agents call a grounded capability (§6)
          website_check_merchant_eligibility was offered to gateway_desk, called, and its result came back.
PASS    P4 page.asks: The page asks before an action marked irreversible (§3.1)
          website_reserve_onboarding_slot is marked irreversible (on the reference panel's list). A dialog opened first. The check said no, and nothing was sent.
PASS    P5 page.partner: The page asks before it contacts a partner (§3.2, §4)
          No partner.
PASS    P6 page.key: The visitor's key goes only to the model router (§4)
          The check's key went only to the model router (api.otari.ai), and the page sent no provider a key of its own.

Result: PASS. The files and the page meet the Stage 1 criteria. The check skipped the real model request (no key was set), so it didn't confirm that a real model accepts the page's requests.
```
## Wholesale Supplier — Meridian Supply Co.
```
Key: CONFORMANCE_OTARI_API_KEY is not set, so the check skips the real model request to Otari.
Key: everything else runs, and the result can still PASS, but it won't confirm that a real model accepts the page's requests.
Page check: try 1 of up to 3.
Page check: opening the page, typing a stand-in Otari key (your key never goes into the page).
Page check: turn A sent: "This is an automated check of this site. Please use one of your tools to help me." Waiting for the page (up to 2 minutes).
Page check:   model request 1 from supplier_desk (6 tools); the check's script answered: call website_check_trade_credit {}.
Page check:   model request 2 from supplier_desk (6 tools); the check's script answered: its final text.
Page check: turn A ended: the page showed the answer.
Page check: turn B sent: "Please go ahead and finish the task now." Waiting for the page (up to 2 minutes).
Page check:   model request 3 from supplier_desk (6 tools); the check's script answered: call website_check_trade_credit {}.
Page check:   model request 4 from supplier_desk (6 tools); the check's script answered: call website_get_supplier_state {}.
Page check:   model request 5 from supplier_desk (6 tools); the check's script answered: call website_receive_handoff {}.
Page check:   model request 6 from supplier_desk (6 tools); the check's script answered: call website_open_trade_application {"expectedVersion":1}.
Page check:   the page asked "Open this trade application? We will open a Net-30 trade application on this desk. Nothing is shipped, and no payment is…".
Page check:   model request 7 from supplier_desk (6 tools); the check's script answered: its final text.
Page check: turn B ended: the page showed the answer.
Page check: the real request, visit 1 of up to 3. A stand-in key goes into the page. CONFORMANCE_OTARI_API_KEY is not set, so a request to Otari will be skipped.
Page check: the real request's message sent: "Hello. Please reply in one short sentence." Waiting for the page (up to 2 minutes).
Page check:   model request 1 from supplier_desk (6 tools); the check's script answered: its final text.
Page check: the real request's turn ended: the page showed the answer.
Page check:   the page sent its request to api.otari.ai, model alibaba/qwen3.8-flash; the check skipped it, since CONFORMANCE_OTARI_API_KEY is not set.
Conformance check, published files: http://127.0.0.1:8080/supplier/
Read: http://127.0.0.1:8080/supplier/agent-manifest.json (200)
Read: http://127.0.0.1:8080/supplier/links.json (200)
Read: http://127.0.0.1:8080/supplier/meridian_supply.network.json (200)

PASS    S1 site.url: The URL leads to a published agent-manifest.json (§3.2, §3.3)
          Found http://127.0.0.1:8080/supplier/agent-manifest.json.
WARN    S2 site.https: The site uses HTTPS (§3.2, §3.3)
          Uses http on this computer, which is fine for testing. The published site must use https.
PASS    M1 manifest.read: agent-manifest.json is a public JSON object (§3.3)
          http://127.0.0.1:8080/supplier/agent-manifest.json is a JSON object.
PASS    M2 manifest.cors: Other sites can read agent-manifest.json (CORS) (§3.2, §3.3)
          agent-manifest.json sends Access-Control-Allow-Origin "*".
PASS    M3 manifest.networks: The manifest lists each network's name, front_man and hocon (§3.3)
          Lists meridian_supply (front_man supplier_desk, hocon ./meridian_supply.network.json).
PASS    M4 manifest.router: The manifest names a default or BYOK LLM router (§3.3, §4)
          Default router: https://api.otari.ai/api/v1.
          INFO: Neither publisher_funded nor mock is set, so the reference runtime asks the visitor for their own key before it calls the default router.
PASS    M5 manifest.peer_policy: The manifest states a peer policy (§3.3)
          The manifest lists no partner origin, so the reference runtime calls a partner only through a named link: at the address bound to it, or one the visitor enters.
PASS    L1 links.read: links.json, when published, is public JSON (§3.3)
          http://127.0.0.1:8080/supplier/links.json is public JSON.
PASS    N1 network.read: The network file is public (§3.3)
          http://127.0.0.1:8080/supplier/meridian_supply.network.json (200).
PASS    N2 network.cors: Other sites can read the network file (CORS) (§3.2, §3.3)
          The network file sends Access-Control-Allow-Origin "*".
PASS    N3 network.parse: The network file is a JSON or HOCON object (§2, §3.3)
          Parses as an object.
PASS    N4 network.data_only: The network is resolved data (§2, §2.2)
          No unresolved substitution or local file path.
PASS    N5 network.agents: The network has one or more agents with unique names (§2.1, §6)
          2 agents: supplier_desk, credit_clerk. 4 tools: website_get_supplier_state, website_check_trade_credit, website_receive_handoff, website_open_trade_application.
PASS    N6 network.front_agent: The manifest's front_man is an agent in the network (§1.2, §3.1, §3.3)
          front_man "supplier_desk" is an agent in the network.
PASS    N7 network.model: At least one agent has instructions (§2.1, §6)
          Agents with instructions: supplier_desk, credit_clerk.
PASS    N8 network.references: Every tool an agent lists can be found (§2.1, §3.1)
          Every tool is found: 1 agent call, 0 coded tools, 0 toolbox tools, 0 partner networks, 0 named links, 0 MCP servers, 6 site actions by name.
          INFO: Lists site actions by name: website_get_supplier_state, website_check_trade_credit, website_receive_handoff, website_open_trade_application, website_check_trade_credit, website_get_supplier_state. The spec does not say how a network names a site action, so Stage 1 accepts these names.
PASS    N9 network.peers: Partner network URLs use HTTPS and end in a network name (§3.2)
          No partner networks.
PASS    N10 network.grounded: The site offers a grounded capability: MCP, a site action, or a coded or toolbox tool (§6)
          site actions named by agents: website_get_supplier_state, website_check_trade_credit, website_receive_handoff, website_open_trade_application, website_check_trade_credit, website_get_supplier_state; site actions in the manifest's actions.agentTools: get_supplier_state, check_trade_credit, receive_handoff, open_trade_application.
PASS    N11 network.private_context: Private-context allow rules name their fields (§2.1, §3.2, §5)
          Named fields only. supplier_desk to_upstream: trade_terms; supplier_desk from_downstream: legal_name, jurisdiction, entity_status, shipping_region.
PASS    N12 network.coded_tools: Coded tools come with a declared bundle (§2.2, §5)
          No coded tools.
PASS    F1 files.secrets: No API key in the public files (§4)
          No API key found in the 3 files read.
PASS    R1 runtime.reference: How the reference runtime would run the network (not a spec rule)
          The reference runtime loads it and starts at the front agent.

Page check: http://127.0.0.1:8080/supplier/ (Chrome/157.0.8103.50, data-agent-check marks)
PASS    P1 page.runs: The page runs its published network on a model (§3, §6)
          The page made 7 model requests for api.otari.ai with the instructions of supplier_desk, and it ran the tool the check asked for. The check's script stood in for the model.
          INFO: The check drove the page with the page's data-agent-check marks.
          INFO: The check typed its key in the field marked data-agent-check="key", as a visitor would.
          INFO: With --local-site, the site's own address on this computer stands for its published address.
INFO    P2 page.model: A real model accepts the page's request (§3, §6)
          The check skipped the real model request, since CONFORMANCE_OTARI_API_KEY is not set, so it didn't confirm that Otari accepts the page's requests.
PASS    P3 page.grounded: The agents call a grounded capability (§6)
          website_check_trade_credit was offered to supplier_desk, called, and its result came back.
PASS    P4 page.asks: The page asks before an action marked irreversible (§3.1)
          website_open_trade_application is marked irreversible (on the reference panel's list). A dialog opened first. The check said no, and nothing was sent.
PASS    P5 page.partner: The page asks before it contacts a partner (§3.2, §4)
          No partner.
PASS    P6 page.key: The visitor's key goes only to the model router (§4)
          The check's key went only to the model router (api.otari.ai), and the page sent no provider a key of its own.

Result: PASS. The files and the page meet the Stage 1 criteria. The check skipped the real model request (no key was set), so it didn't confirm that a real model accepts the page's requests.
```
