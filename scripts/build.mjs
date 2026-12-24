#!/usr/bin/env node
import { cp, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import { spawnSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const vendoredBuild = path.join(root, "vendor/agentify-scripts/build_network.mjs");
const skillBuild = existsSync(vendoredBuild)
  ? vendoredBuild
  : "/tmp/agentic-web/skills/agentify-website/scripts/build_network.mjs";

const sites = [
  { dir: "sites/hub", hocon: "open_handoff.hocon" },
  { dir: "sites/gateway", hocon: "clearrail_payments.hocon" },
  { dir: "sites/supplier", hocon: "meridian_supply.hocon" },
];

for (const site of sites) {
  const folder = path.join(root, site.dir);
  await rm(path.join(folder, "kit"), { recursive: true, force: true });
  await cp(path.join(root, "handoff-kit"), path.join(folder, "kit"), { recursive: true });
  const result = spawnSync(process.execPath, [
    skillBuild,
    path.join(folder, site.hocon),
    "--manifest",
    path.join(folder, "agent-manifest.json"),
  ], { stdio: "inherit" });
  if (result.status !== 0) process.exit(result.status || 1);
}

const app = path.join(root, "app");
await rm(app, { recursive: true, force: true });
await mkdir(app, { recursive: true });
await cp(path.join(root, "sites/hub"), app, { recursive: true });
await cp(path.join(root, "sites/gateway"), path.join(app, "gateway"), { recursive: true });
await cp(path.join(root, "sites/supplier"), path.join(app, "supplier"), { recursive: true });
await cp(path.join(root, "handoff-kit"), path.join(app, "handoff-kit"), { recursive: true });
await cp(path.join(root, "sites/hub/_headers"), path.join(app, "_headers"));
await rewriteAppPartners(app);
console.log("Built sites and assembled app/");

/**
 * The skill build needs full partner URLs. The assembled preview is one origin, so
 * the hub names the specialist networks by same-site path. A later multi-origin
 * deploy can rewrite those paths with scripts/set-origins.mjs.
 */
async function rewriteAppPartners(appDir) {
  const files = [
    "open_handoff.hocon",
    "open_handoff.network.json",
    ".well-known/handoff.json",
  ];
  for (const rel of files) {
    const file = path.join(appDir, rel);
    let text = await readFile(file, "utf8");
    text = text.replaceAll("http://127.0.0.1:8080/gateway/clearrail_payments", "/gateway/clearrail_payments");
    text = text.replaceAll("http://127.0.0.1:8080/supplier/meridian_supply", "/supplier/meridian_supply");
    await writeFile(file, text);
  }
}
