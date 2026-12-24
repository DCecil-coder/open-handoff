#!/usr/bin/env node
/**
 * Validate one or more .well-known/handoff.json files, and optionally a receipt chain.
 *
 *   node handoff-kit/bin/validate.mjs sites/hub/.well-known/handoff.json
 *   node handoff-kit/bin/validate.mjs --receipts receipts.json
 */
import { readFile } from "node:fs/promises";
import { validateHandoffDescriptor } from "../src/validate.js";
import { verifyChain } from "../src/receipts.js";

const args = process.argv.slice(2);
if (args.length === 0 || args.includes("--help")) {
  console.log("Usage: node handoff-kit/bin/validate.mjs <handoff.json> [...]\n       node handoff-kit/bin/validate.mjs --receipts <chain.json>");
  process.exit(args.length === 0 ? 2 : 0);
}

let failed = false;
if (args[0] === "--receipts") {
  const path = args[1];
  if (!path) {
    console.error("Give a receipt chain JSON file.");
    process.exit(2);
  }
  const chain = JSON.parse(await readFile(path, "utf8"));
  const result = await verifyChain(chain);
  if (!result.ok) {
    console.error(`FAIL ${path}: ${result.reason}`);
    process.exit(1);
  }
  console.log(`OK ${path}: ${chain.length} hop(s) verified.`);
  process.exit(0);
}

for (const path of args) {
  const doc = JSON.parse(await readFile(path, "utf8"));
  const result = validateHandoffDescriptor(doc);
  if (!result.ok) {
    failed = true;
    console.error(`FAIL ${path}`);
    for (const error of result.errors) console.error(`  - ${error}`);
  } else {
    console.log(`OK ${path}`);
  }
}
process.exit(failed ? 1 : 0);
