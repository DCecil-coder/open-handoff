import test from "node:test";
import assert from "node:assert/strict";
import { handleRequest } from "../worker/src/index.js";

function request(path, { method = "GET", body, headers } = {}) {
  return new Request(`https://open-handoff-ai.lemonhq.workers.dev${path}`, {
    method,
    headers: { "Content-Type": "application/json", ...(headers || {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

const env = {
  AI: {
    async run(model, input) {
      assert.equal(model, "@cf/meta/llama-3.1-8b-instruct-fast");
      assert.equal(input.max_tokens, 512);
      assert.equal(input.temperature, 0.2);
      return { response: "Northstar Goods LLC can be qualified from the public KYB fields." };
    },
  },
};

test("worker health and CORS preflight", async () => {
  const health = await handleRequest(request("/health"), env);
  assert.equal(health.status, 200);
  assert.equal(health.headers.get("Access-Control-Allow-Origin"), "*");
  const healthBody = await health.json();
  assert.equal(healthBody.ok, true);
  assert.equal(healthBody.model, "@cf/meta/llama-3.1-8b-instruct-fast");

  const head = await handleRequest(request("/health", { method: "HEAD" }), env);
  assert.equal(head.status, 200);
  assert.equal(head.headers.get("Access-Control-Allow-Origin"), "*");
  assert.equal(await head.text(), "");

  const preflight = await handleRequest(request("/v1/chat/completions", { method: "OPTIONS" }), env);
  assert.equal(preflight.status, 204);
  assert.equal(preflight.headers.get("Access-Control-Allow-Methods"), "GET, POST, OPTIONS");
  assert.match(preflight.headers.get("Access-Control-Allow-Headers"), /Authorization/);
});

test("worker returns an OpenAI chat completion", async () => {
  const response = await handleRequest(request("/v1/chat/completions", {
    method: "POST",
    body: {
      model: "alibaba/qwen3.8-flash",
      messages: [{ role: "user", content: "Qualify Northstar Goods LLC." }],
    },
  }), env);
  assert.equal(response.status, 200);
  assert.equal(response.headers.get("Access-Control-Allow-Origin"), "*");
  const body = await response.json();
  assert.equal(body.object, "chat.completion");
  assert.equal(body.choices[0].message.role, "assistant");
  assert.equal(body.choices[0].finish_reason, "stop");
  assert.match(body.choices[0].message.content, /Northstar/);
});

test("worker reads chat content from choices when response is absent", async () => {
  const choiceEnv = {
    AI: {
      async run(model) {
        assert.equal(model, "@cf/meta/llama-3.1-8b-instruct-fast");
        return { choices: [{ message: { role: "assistant", content: "Qualified from choices content." } }] };
      },
    },
  };
  const response = await handleRequest(request("/v1/chat/completions", {
    method: "POST",
    body: { messages: [{ role: "user", content: "Qualify Northstar Goods LLC." }] },
  }), choiceEnv);
  const body = await response.json();
  assert.equal(body.choices[0].message.content, "Qualified from choices content.");
});

test("worker rejects an oversized chat body", async () => {
  const response = await handleRequest(request("/v1/chat/completions", {
    method: "POST",
    body: { messages: [{ role: "user", content: "x".repeat(40_000) }] },
  }), env);
  assert.equal(response.status, 413);
});
