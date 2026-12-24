const MODEL = "@cf/meta/llama-3.1-8b-instruct-fast";
const MAX_MESSAGES = 24;
const MAX_BODY_BYTES = 32 * 1024;
const RATE_LIMIT = 20;
const RATE_WINDOW_MS = 60_000;
const hits = new Map();

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization",
};

export default {
  async fetch(request, env) {
    return handleRequest(request, env);
  },
};

export async function handleRequest(request, env, now = Date.now()) {
  if (request.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: CORS });
  }

  const url = new URL(request.url);
  if ((request.method === "GET" || request.method === "HEAD") && url.pathname === "/health") {
    const body = { ok: true, model: MODEL, mode: "keyless-judge" };
    if (request.method === "HEAD") {
      return new Response(null, {
        status: 200,
        headers: { ...CORS, "Content-Type": "application/json; charset=utf-8" },
      });
    }
    return json(body);
  }
  if (request.method === "GET" && url.pathname === "/") {
    return json({ ok: true, model: MODEL, mode: "keyless-judge" });
  }
  if (request.method === "GET" && url.pathname === "/v1/models") {
    return json({ object: "list", data: [{ id: MODEL, object: "model" }] });
  }
  if (request.method !== "POST" || url.pathname !== "/v1/chat/completions") {
    return json({ error: { message: "Not found" } }, 404);
  }

  const ip = request.headers.get("CF-Connecting-IP") || request.headers.get("X-Forwarded-For") || "local";
  if (!allow(ip, now)) {
    return json({ error: { message: "Rate limit exceeded. Try again in a minute." } }, 429);
  }

  const raw = await request.arrayBuffer();
  if (raw.byteLength > MAX_BODY_BYTES) {
    return json({ error: { message: "Request body is too large." } }, 413);
  }

  let body;
  try {
    body = JSON.parse(new TextDecoder().decode(raw) || "{}");
  } catch {
    return json({ error: { message: "Request body must be JSON." } }, 400);
  }

  const messages = Array.isArray(body.messages) ? body.messages : [];
  if (!messages.length) {
    return json({ error: { message: "messages is required." } }, 400);
  }
  if (messages.length > MAX_MESSAGES) {
    return json({ error: { message: `At most ${MAX_MESSAGES} messages are allowed.` } }, 400);
  }

  const safeMessages = messages.map((message) => ({
    role: ["system", "user", "assistant", "tool"].includes(message?.role) ? message.role : "user",
    content: contentText(message?.content),
  }));

  const input = {
    messages: safeMessages,
    max_tokens: 512,
    temperature: 0.2,
  };
  if (Array.isArray(body.tools) && body.tools.length) {
    input.tools = body.tools.slice(0, 16);
  }

  let result;
  try {
    result = await env.AI.run(MODEL, input);
  } catch (error) {
    return json({ error: { message: "The judge model is unavailable." } }, 502);
  }

  const toolCalls = normalizeToolCalls(result);
  const content = toolCalls.length ? "" : modelContent(result);
  const completion = {
    id: `chatcmpl-${crypto.randomUUID()}`,
    object: "chat.completion",
    model: typeof body.model === "string" && body.model ? body.model : MODEL,
    choices: [{
      index: 0,
      message: {
        role: "assistant",
        content,
        ...(toolCalls.length ? { tool_calls: toolCalls } : {}),
      },
      finish_reason: toolCalls.length ? "tool_calls" : "stop",
    }],
  };

  if (body.stream === true) {
    return sse(completion);
  }
  return json(completion);
}

function modelContent(result) {
  const direct = result?.response;
  if (typeof direct === "string" && direct) return direct;
  const choice = result?.choices?.[0]?.message?.content;
  if (typeof choice === "string" && choice) return choice;
  if (typeof direct === "string") return direct;
  if (typeof choice === "string") return choice;
  return "";
}

function contentText(content) {
  if (typeof content === "string") return content.slice(0, 4000);
  if (Array.isArray(content)) {
    return content.map((part) => (typeof part === "string" ? part : part?.text || "")).join("\n").slice(0, 4000);
  }
  if (content == null) return "";
  return JSON.stringify(content).slice(0, 4000);
}

function normalizeToolCalls(result) {
  const raw = result?.tool_calls || result?.choices?.[0]?.message?.tool_calls || [];
  if (!Array.isArray(raw)) return [];
  return raw.slice(0, 4).map((call, index) => ({
    id: call.id || `call_${index}`,
    type: "function",
    function: {
      name: call.name || call.function?.name || "",
      arguments: typeof call.arguments === "string"
        ? call.arguments
        : JSON.stringify(call.arguments || call.function?.arguments || {}),
    },
  })).filter((call) => call.function.name);
}

function allow(ip, now) {
  const recent = (hits.get(ip) || []).filter((stamp) => now - stamp < RATE_WINDOW_MS);
  if (recent.length >= RATE_LIMIT) {
    hits.set(ip, recent);
    return false;
  }
  recent.push(now);
  hits.set(ip, recent);
  return true;
}

function json(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS, "Content-Type": "application/json; charset=utf-8" },
  });
}

function sse(completion) {
  const choice = completion.choices[0];
  const delta = {
    role: "assistant",
    content: choice.message.content || "",
  };
  if (choice.message.tool_calls) delta.tool_calls = choice.message.tool_calls.map((call, index) => ({ ...call, index }));
  const chunk = {
    id: completion.id,
    object: "chat.completion.chunk",
    model: completion.model,
    choices: [{ index: 0, delta, finish_reason: choice.finish_reason }],
  };
  const payload = `data: ${JSON.stringify(chunk)}\n\ndata: [DONE]\n\n`;
  return new Response(payload, {
    status: 200,
    headers: { ...CORS, "Content-Type": "text/event-stream; charset=utf-8" },
  });
}
