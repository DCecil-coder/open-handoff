/**
 * Handoff packets that travel in a URL hash, so a static specialist page can
 * receive only the fields the visitor approved.
 */

export const PROTOCOL = "open-handoff/v1";

/**
 * Keep only fields a specialist said it may receive.
 *
 * @param {Record<string, unknown>} fields
 * @param {string[]} shareable
 * @param {string[]} neverFields
 * @returns {{ accepted: Record<string, string>, dropped: string[] }}
 */
export function selectAcceptedFields(fields, shareable, neverFields = []) {
  const allow = new Set(shareable || []);
  const never = new Set(neverFields || []);
  const accepted = {};
  const dropped = [];
  for (const [name, value] of Object.entries(fields || {})) {
    if (never.has(name) || !allow.has(name) || value === undefined || value === null || value === "") {
      if (value !== undefined && value !== null && value !== "") dropped.push(name);
      continue;
    }
    accepted[name] = String(value);
  }
  return { accepted, dropped };
}

/**
 * Build the packet a coordinator puts in the specialist URL.
 *
 * @param {{ from: string, fromOrigin: string, parentHash: string, fields: Record<string, unknown> }} input
 */
export function makeHandoffPacket(input) {
  return {
    protocol: PROTOCOL,
    from: input.from,
    from_origin: input.fromOrigin,
    parent_hash: input.parentHash,
    fields: { ...(input.fields || {}) },
  };
}

/**
 * Read a packet from a location hash such as `#handoff=...`.
 *
 * @param {string} hash
 * @returns {object | null}
 */
export function readHandoffHash(hash) {
  const params = new URLSearchParams(String(hash || "").replace(/^#/, ""));
  const raw = params.get("handoff");
  if (!raw) return null;
  const packet = JSON.parse(raw);
  if (!packet || packet.protocol !== PROTOCOL || typeof packet.fields !== "object") {
    throw new Error("That handoff packet is not an open-handoff/v1 message.");
  }
  if (typeof packet.parent_hash !== "string" || !/^[0-9a-f]{64}$/.test(packet.parent_hash)) {
    throw new Error("That handoff packet is missing the parent receipt hash.");
  }
  return packet;
}

/**
 * Put a packet on a specialist page URL. The hash is not sent to the server.
 *
 * @param {string} pageUrl
 * @param {object} packet
 * @returns {string}
 */
export function handoffPageUrl(pageUrl, packet, baseHref = "https://handoff.invalid/") {
  const url = new URL(pageUrl, baseHref);
  url.hash = `handoff=${encodeURIComponent(JSON.stringify(packet))}`;
  return url.href;
}
