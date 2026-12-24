#!/usr/bin/env node
/**
 * Serve the assembled app with CORS on every public agent file, including subpath sites.
 *
 *   node scripts/serve.mjs [--port 8080]
 */
import { createReadStream } from "node:fs";
import { stat } from "node:fs/promises";
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "app");
const port = Number(process.argv.includes("--port") ? process.argv[process.argv.indexOf("--port") + 1] : 8080);

const TYPES = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".svg": "image/svg+xml",
  ".txt": "text/plain; charset=utf-8",
  ".md": "text/markdown; charset=utf-8",
};

function publicAgentFile(urlPath) {
  return /(?:^|\/)(agent-manifest\.json|links\.json|agent-mcp\.json|.+\.network\.json)$/.test(urlPath)
    || urlPath.includes("/.well-known/");
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url || "/", "http://127.0.0.1");
  let rel = decodeURIComponent(url.pathname);
  if (rel.endsWith("/")) rel += "index.html";
  const file = path.normalize(path.join(root, rel));
  if (!file.startsWith(root)) {
    res.writeHead(403);
    res.end("Forbidden");
    return;
  }
  try {
    const info = await stat(file);
    if (!info.isFile()) throw new Error("not a file");
    const headers = {
      "Content-Type": TYPES[path.extname(file)] || "application/octet-stream",
      "Cache-Control": "no-store",
    };
    if (publicAgentFile(rel) || rel.endsWith(".json")) {
      headers["Access-Control-Allow-Origin"] = "*";
    }
    if (rel.endsWith("sandbox-worker.js")) {
      headers["Content-Security-Policy"] = "default-src 'none'; script-src blob:; connect-src 'none'; worker-src 'none'";
    }
    res.writeHead(200, headers);
    createReadStream(file).pipe(res);
  } catch {
    res.writeHead(404, { "Access-Control-Allow-Origin": "*" });
    res.end("Not found");
  }
});

server.listen(port, "127.0.0.1", () => {
  console.log(`KYB Vault at http://127.0.0.1:${port}/`);
  console.log(`ClearRail Payments at http://127.0.0.1:${port}/gateway/`);
  console.log(`Meridian Supply Co. at http://127.0.0.1:${port}/supplier/`);
});
