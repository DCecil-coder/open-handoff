#!/usr/bin/env node
/**
 * Build three standalone Cloudflare Pages directories, each hosted at its own origin root.
 *
 *   npm run build
 *   npm run build:pages
 */
import { cp, mkdir, rm, writeFile } from "node:fs/promises";
import { spawnSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const out = path.join(root, "dist/pages");

export const LIVE_ORIGINS = {
  hub: "https://open-handoff-hub.pages.dev",
  gateway: "https://clearrail-kyb.pages.dev",
  supplier: "https://meridian-kyb.pages.dev",
};

const sites = [
  { name: "hub", source: "sites/hub" },
  { name: "gateway", source: "sites/gateway" },
  { name: "supplier", source: "sites/supplier" },
];

const headers = `/*
  Access-Control-Allow-Origin: *
  Access-Control-Allow-Methods: GET, POST, OPTIONS
  Access-Control-Allow-Headers: Content-Type

/runtime/sandbox-worker.js
  Content-Security-Policy: default-src 'none'; script-src blob:; connect-src 'none'; worker-src 'none'
`;

await rm(out, { recursive: true, force: true });
await mkdir(out, { recursive: true });

for (const site of sites) {
  const dest = path.join(out, site.name);
  await cp(path.join(root, site.source), dest, { recursive: true });
  await writeFile(path.join(dest, "_headers"), headers);
  const result = spawnSync(process.execPath, [
    path.join(root, "scripts/set-origins.mjs"),
    "--dir", dest,
    "--site", site.name,
    "--layout", "root",
    "--hub", LIVE_ORIGINS.hub,
    "--gateway", LIVE_ORIGINS.gateway,
    "--supplier", LIVE_ORIGINS.supplier,
  ], { stdio: "inherit" });
  if (result.status !== 0) process.exit(result.status || 1);
  console.log(`Built ${site.name} for ${LIVE_ORIGINS[site.name]}`);
}
