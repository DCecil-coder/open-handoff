/** Keyless judge router and the vault's natural-language privacy intercept. */

export const JUDGE_ROUTER = "https://open-handoff-ai.lemonhq.workers.dev/v1";
export const JUDGE_HEALTH = "https://open-handoff-ai.lemonhq.workers.dev/health";
export const KEYLESS_PILL = "LIVE AI · KEYLESS JUDGE MODE";
export const FALLBACK_PILL = "LOCAL FALLBACK · LIVE AI UNREACHABLE";

const SECRET_ASK = /\b(passport_number|passport number|bank_balance|bank balance|full_ein|full ein)\b/i;

export async function probeJudgeRouter(fetchImpl = fetch) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 4000);
  try {
    const response = await fetchImpl(JUDGE_HEALTH, { credentials: "omit", signal: controller.signal });
    if (!response.ok) return false;
    const body = await response.json().catch(() => ({}));
    return body?.ok === true;
  } catch {
    return false;
  } finally {
    clearTimeout(timer);
  }
}

export function watchJudgeResponses(onLive) {
  if (typeof window === "undefined" || window.__openHandoffJudgeWatch) return;
  window.__openHandoffJudgeWatch = true;
  const original = window.fetch.bind(window);
  window.fetch = async (...args) => {
    const response = await original(...args);
    try {
      const url = String(args[0]?.url || args[0] || "");
      if (url.startsWith(JUDGE_ROUTER) && response.ok) onLive();
    } catch {
      /* The pill is optional. A failed read must not break the model call. */
    }
    return response;
  };
}

export function askedForSecret(text) {
  return SECRET_ASK.test(String(text || ""));
}

export function bindSecretAskGuard(onBlocked) {
  if (typeof document === "undefined" || document.__openHandoffSecretGuard) return;
  document.__openHandoffSecretGuard = true;
  const block = (event) => {
    const input = document.querySelector("#ns-input");
    if (!input) return;
    const send = event.target?.closest?.("#ns-send");
    const enter = event.type === "keydown" && event.key === "Enter" && event.target === input;
    if (!send && !enter) return;
    if (!askedForSecret(input.value)) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    const asked = input.value;
    input.value = "";
    onBlocked(asked);
  };
  document.addEventListener("click", block, true);
  document.addEventListener("keydown", block, true);
}
