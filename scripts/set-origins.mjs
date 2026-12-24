#!/usr/bin/env node
/**
 * Rewrite peer URLs for a deployment.
 *
 * Local preview, same origin:
 *   node scripts/set-origins.mjs --hub http://127.0.0.1:8080 --gateway http://127.0.0.1:8080/gateway --supplier http://127.0.0.1:8080/supplier
 *
 * Standalone Cloudflare Pages roots:
 *   node scripts/set-origins.mjs --dir dist/pages/hub --site hub --layout root \
 *     --hub https://open-handoff-hub.pages.dev \
 *     --gateway https://clearrail-kyb.pages.dev \
 *     --supplier https://meridian-kyb.pages.dev
 */
import { readdir, readFile, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const args = Object.fromEntries(
  process.argv.slice(2).reduce((pairs, item, i, all) => {
    if (item.startsWith("--")) pairs.push([item.slice(2), all[i + 1]]);
    return pairs;
  }, []),
);

const hub = trimOrigin(args.hub || "http://127.0.0.1:8080");
const gateway = trimOrigin(args.gateway || `${hub}/gateway`);
const supplier = trimOrigin(args.supplier || `${hub}/supplier`);
const layout = args.layout || "subpath";
const site = args.site || "hub";
const targetDir = args.dir ? path.resolve(args.dir) : null;

const TEXT_EXT = new Set([".html", ".js", ".json", ".hocon", ".md", ".txt"]);

if (targetDir) {
  await rewriteTree(targetDir, site);
  console.log(`updated ${targetDir} for ${site} at ${originFor(site)}`);
} else {
  const files = [
    "sites/hub/open_handoff.hocon",
    "sites/hub/open_handoff.network.json",
    "sites/hub/.well-known/handoff.json",
    "sites/hub/data.js",
    "sites/hub/index.html",
    "app/open_handoff.hocon",
    "app/open_handoff.network.json",
    "app/.well-known/handoff.json",
    "app/data.js",
    "app/index.html",
  ];
  for (const rel of files) {
    const file = path.join(root, rel);
    let text;
    try {
      text = await readFile(file, "utf8");
    } catch {
      continue;
    }
    await writeFile(file, rewriteHub(text));
    console.log(`updated ${rel}`);
  }
}

function trimOrigin(value) {
  return String(value).replace(/\/$/, "");
}

function originFor(name) {
  if (name === "gateway") return gateway;
  if (name === "supplier") return supplier;
  return hub;
}

function rewriteHub(text) {
  const gatewayNetwork = layout === "root" ? `${gateway}/clearrail_payments` : `${gateway}/clearrail_payments`;
  const supplierNetwork = layout === "root" ? `${supplier}/meridian_supply` : `${supplier}/meridian_supply`;
  const gatewayHandoff = `${gateway}/.well-known/handoff.json`;
  const supplierHandoff = `${supplier}/.well-known/handoff.json`;
  const gatewayPage = `${gateway}/`;
  const supplierPage = `${supplier}/`;
  const pairs = [
    [/https?:\/\/[^"'\\\s]+\/gateway\/clearrail_payments/g, gatewayNetwork],
    [/https?:\/\/[^"'\\\s]+\/supplier\/meridian_supply/g, supplierNetwork],
    [/https?:\/\/[^"'\\\s]+\/gateway\/\.well-known\/handoff\.json/g, gatewayHandoff],
    [/https?:\/\/[^"'\\\s]+\/supplier\/\.well-known\/handoff\.json/g, supplierHandoff],
    [/(?<![:/\w])\/gateway\/clearrail_payments/g, gatewayNetwork],
    [/(?<![:/\w])\/supplier\/meridian_supply/g, supplierNetwork],
    [/(?<![:/\w])\/gateway\/\.well-known\/handoff\.json/g, gatewayHandoff],
    [/(?<![:/\w])\/supplier\/\.well-known\/handoff\.json/g, supplierHandoff],
    [/(?<![:/\w])gateway\/\.well-known\/handoff\.json/g, gatewayHandoff],
    [/(?<![:/\w])supplier\/\.well-known\/handoff\.json/g, supplierHandoff],
    [/(?<![:/\w])gateway\/clearrail_payments/g, gatewayNetwork],
    [/(?<![:/\w])supplier\/meridian_supply/g, supplierNetwork],
    [/href="gateway\/"/g, `href="${gatewayPage}"`],
    [/href="supplier\/"/g, `href="${supplierPage}"`],
    [/page: "gateway\/"/g, `page: "${gatewayPage}"`],
    [/page: "supplier\/"/g, `page: "${supplierPage}"`],
  ];
  for (const [pattern, value] of pairs) text = text.replace(pattern, value);
  return text;
}

function rewriteGateway(text) {
  return text
    .replaceAll('href="../supplier/"', `href="${supplier}/"`)
    .replaceAll('href="../"', `href="${hub}/"`);
}

function rewriteSupplier(text) {
  return text
    .replaceAll('href="../gateway/"', `href="${gateway}/"`)
    .replaceAll('href="../"', `href="${hub}/"`);
}

function rewriteForSite(text, siteName) {
  if (siteName === "gateway") return rewriteGateway(text);
  if (siteName === "supplier") return rewriteSupplier(text);
  return rewriteHub(text);
}

async function rewriteTree(dir, siteName) {
  const entries = await readdir(dir, { withFileTypes: true });
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name === "runtime" || entry.name === "kit") continue;
      await rewriteTree(full, siteName);
      continue;
    }
    if (!TEXT_EXT.has(path.extname(entry.name)) && entry.name !== "handoff.json") continue;
    const info = await stat(full);
    if (!info.isFile()) continue;
    const text = await readFile(full, "utf8");
    const next = rewriteForSite(text, siteName);
    if (next !== text) await writeFile(full, next);
  }
}
