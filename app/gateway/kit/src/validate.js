/**
 * Validate a .well-known/handoff.json document against the Open Handoff rules.
 * No dependency on a JSON Schema library: the checks match schema/handoff.schema.json.
 *
 * @param {unknown} doc
 * @returns {{ ok: boolean, errors: string[] }}
 */
export function validateHandoffDescriptor(doc) {
  const errors = [];
  if (!doc || typeof doc !== "object" || Array.isArray(doc)) {
    return { ok: false, errors: ["The descriptor must be a JSON object."] };
  }
  const d = /** @type {Record<string, unknown>} */ (doc);
  if (d.protocol !== "open-handoff/v1") errors.push('protocol must be "open-handoff/v1".');
  if (d.version !== 1) errors.push("version must be 1.");
  const site = d.site;
  if (!site || typeof site !== "object") {
    errors.push("site is required.");
  } else {
    const s = /** @type {Record<string, unknown>} */ (site);
    if (typeof s.name !== "string" || !s.name) errors.push("site.name is required.");
    if (s.role !== "coordinator" && s.role !== "specialist") {
      errors.push('site.role must be "coordinator" or "specialist".');
    }
    if (typeof s.network !== "string" || !s.network) errors.push("site.network is required.");
  }
  if (!Array.isArray(d.accepts) || d.accepts.length === 0) {
    errors.push("accepts must list at least one need.");
  } else {
    d.accepts.forEach((item, i) => {
      if (!item || typeof item !== "object") {
        errors.push(`accepts[${i}] must be an object.`);
        return;
      }
      const row = /** @type {Record<string, unknown>} */ (item);
      if (typeof row.need !== "string" || !row.need) errors.push(`accepts[${i}].need is required.`);
      if (!Array.isArray(row.shareable_fields) || row.shareable_fields.length === 0) {
        errors.push(`accepts[${i}].shareable_fields must name at least one field.`);
      } else if (row.shareable_fields.some((f) => typeof f !== "string" || !f)) {
        errors.push(`accepts[${i}].shareable_fields must be non-empty strings.`);
      }
      if (row.shareable_fields && (row.shareable_fields.includes("*") || row.shareable_fields.includes(true))) {
        errors.push(`accepts[${i}].shareable_fields must name fields; "*" is not allowed.`);
      }
    });
  }
  const receipt = d.receipt;
  if (!receipt || typeof receipt !== "object") {
    errors.push("receipt is required.");
  } else {
    const r = /** @type {Record<string, unknown>} */ (receipt);
    if (r.algorithm !== "SHA-256") errors.push('receipt.algorithm must be "SHA-256".');
    if (r.chain !== "parent_hash") errors.push('receipt.chain must be "parent_hash".');
  }
  return { ok: errors.length === 0, errors };
}
