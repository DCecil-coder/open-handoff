import { canonicalJson } from "./canonical.js";

const GENESIS = "0".repeat(64);

/**
 * SHA-256 hex digest of a UTF-8 string, using Web Crypto.
 *
 * @param {string} text
 * @returns {Promise<string>}
 */
export async function sha256Hex(text) {
  const bytes = new TextEncoder().encode(text);
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

/**
 * Hash a JSON value in canonical form.
 *
 * @param {unknown} value
 * @returns {Promise<string>}
 */
export async function hashJson(value) {
  return sha256Hex(canonicalJson(value));
}

export { GENESIS };
