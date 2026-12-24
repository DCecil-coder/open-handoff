/**
 * Field-level consent and redaction for a handoff package.
 * Only names the visitor ticks may leave the calling site.
 */

/**
 * Split a field map into shared and kept sets.
 *
 * @param {Record<string, unknown>} fields
 * @param {string[]} allowedNames Fields the visitor approved.
 * @param {string[]} [neverFields] Fields that must stay private even if ticked.
 * @returns {{ shared: Record<string, unknown>, kept: Record<string, unknown>, refused: string[] }}
 */
export function redactFields(fields, allowedNames, neverFields = []) {
  const allow = new Set(allowedNames);
  const never = new Set(neverFields);
  const shared = {};
  const kept = {};
  const refused = [];
  for (const [name, value] of Object.entries(fields || {})) {
    if (never.has(name)) {
      kept[name] = value;
      if (allow.has(name)) refused.push(name);
      continue;
    }
    if (allow.has(name)) {
      shared[name] = value;
    } else {
      kept[name] = value;
    }
  }
  return { shared, kept, refused };
}

/**
 * Build the consent rows a drawer shows.
 *
 * @param {Record<string, { label: string, value: unknown, private?: boolean }>} catalog
 * @param {string[]} defaultShare
 * @returns {Array<{ name: string, label: string, value: unknown, share: boolean, locked: boolean }>}
 */
export function consentRows(catalog, defaultShare) {
  const defaults = new Set(defaultShare);
  return Object.entries(catalog).map(([name, meta]) => ({
    name,
    label: meta.label,
    value: meta.value,
    share: Boolean(defaults.has(name) && !meta.private),
    locked: Boolean(meta.private),
  }));
}

/**
 * Names the visitor left ticked and unlocked.
 *
 * @param {Array<{ name: string, share: boolean, locked: boolean }>} rows
 * @returns {string[]}
 */
export function approvedNames(rows) {
  return rows.filter((row) => row.share && !row.locked).map((row) => row.name);
}
