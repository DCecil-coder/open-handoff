import { canonicalJson } from "./canonical.js";
import { GENESIS, hashJson, sha256Hex } from "./hash.js";

/**
 * One hop in a hash-chained handoff receipt.
 *
 * The hash covers every field except `hash` and `signature`. `parent_hash` is the
 * previous hop's hash, or 64 zeroes for the first hop.
 */

/**
 * @typedef {object} ReceiptBody
 * @property {string} step
 * @property {string} inputs_hash
 * @property {string[]} consented_fields
 * @property {string} peer_origin
 * @property {string} timestamp
 * @property {string} parent_hash
 * @property {Record<string, unknown>} [detail]
 */

/**
 * Append a hop to a chain.
 *
 * @param {Array<ReceiptBody & { hash: string, signature?: string }>} chain
 * @param {Omit<ReceiptBody, "parent_hash" | "inputs_hash"> & { inputs: unknown }} entry
 * @returns {Promise<ReceiptBody & { hash: string }>}
 */
export async function appendReceipt(chain, entry) {
  const parent_hash = chain.length
    ? chain[chain.length - 1].hash
    : (entry.parent_hash || GENESIS);
  const inputs_hash = await hashJson(entry.inputs ?? null);
  const body = {
    step: entry.step,
    inputs_hash,
    consented_fields: [...(entry.consented_fields || [])].sort(),
    peer_origin: entry.peer_origin,
    timestamp: entry.timestamp,
    parent_hash,
    detail: entry.detail || {},
  };
  const hash = await hashJson(body);
  const receipt = { ...body, hash };
  chain.push(receipt);
  return receipt;
}

/**
 * Recompute every hash and parent link. Returns the first failure, or ok.
 *
 * @param {Array<ReceiptBody & { hash: string }>} chain
 * @returns {Promise<{ ok: boolean, index?: number, reason?: string }>}
 */
export async function verifyChain(chain, expectedParent = GENESIS) {
  if (!Array.isArray(chain) || chain.length === 0) {
    return { ok: false, reason: "The chain is empty." };
  }
  let parent = expectedParent;
  for (let i = 0; i < chain.length; i += 1) {
    const hop = chain[i];
    if (hop.parent_hash !== parent) {
      return { ok: false, index: i, reason: `Hop ${i + 1} parent_hash does not match the previous hash.` };
    }
    const body = {
      step: hop.step,
      inputs_hash: hop.inputs_hash,
      consented_fields: hop.consented_fields,
      peer_origin: hop.peer_origin,
      timestamp: hop.timestamp,
      parent_hash: hop.parent_hash,
      detail: hop.detail || {},
    };
    const expected = await hashJson(body);
    if (expected !== hop.hash) {
      return { ok: false, index: i, reason: `Hop ${i + 1} hash does not match its contents.` };
    }
    if (hop.signature && hop.public_key) {
      const key = await crypto.subtle.importKey(
        "jwk",
        hop.public_key,
        { name: "ECDSA", namedCurve: "P-256" },
        true,
        ["verify"],
      );
      const signed = await verifySignature(key, hop.hash, hop.signature);
      if (!signed) {
        return { ok: false, index: i, reason: `Hop ${i + 1} signature does not match its hash.` };
      }
    }
    parent = hop.hash;
  }
  return { ok: true };
}

/**
 * Sign a receipt hash with an ECDSA P-256 key. Optional: a site may publish
 * signature: "none" and rely on the hash chain alone.
 *
 * @param {CryptoKey} privateKey
 * @param {string} hashHex
 * @returns {Promise<string>} base64 signature
 */
export async function signHash(privateKey, hashHex) {
  const bytes = hexToBytes(hashHex);
  const sig = await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, privateKey, bytes);
  return bytesToBase64(new Uint8Array(sig));
}

/**
 * @param {CryptoKey} publicKey
 * @param {string} hashHex
 * @param {string} signatureB64
 * @returns {Promise<boolean>}
 */
export async function verifySignature(publicKey, hashHex, signatureB64) {
  const bytes = hexToBytes(hashHex);
  const sig = base64ToBytes(signatureB64);
  return crypto.subtle.verify({ name: "ECDSA", hash: "SHA-256" }, publicKey, sig, bytes);
}

/**
 * Make a session key pair. The private key stays in the page.
 *
 * @returns {Promise<CryptoKeyPair>}
 */
export async function makeReceiptKeys() {
  return crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"]);
}

/**
 * Sign a receipt in place. The signature covers the hash, which already covers
 * the receipt body. The private key stays in the page that made the receipt.
 *
 * @param {ReceiptBody & { hash: string }} receipt
 * @param {CryptoKeyPair} keys
 */
export async function attachSignature(receipt, keys) {
  receipt.signature = await signHash(keys.privateKey, receipt.hash);
  receipt.public_key = await crypto.subtle.exportKey("jwk", keys.publicKey);
  return receipt;
}

function hexToBytes(hex) {
  const out = new Uint8Array(hex.length / 2);
  for (let i = 0; i < out.length; i += 1) {
    out[i] = Number.parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

function bytesToBase64(bytes) {
  let text = "";
  for (const b of bytes) text += String.fromCharCode(b);
  return btoa(text);
}

function base64ToBytes(text) {
  const raw = atob(text);
  const out = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i += 1) out[i] = raw.charCodeAt(i);
  return out;
}

export { canonicalJson, sha256Hex, GENESIS };
