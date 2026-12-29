// The real AI, reached through the Sprite's connector gateway. The gateway adds
// the key itself, so this code never sees one. The address exists only inside a
// Sprite: anywhere else this fails without calling or paying anybody.
import { ANSWER_SCHEMA, FIX_PROMPT, FIX_SCHEMA, REVIEW_PROMPT, REVIEW_SCHEMA, SYSTEM_PROMPT, userMessage } from "./santa_prompt.js";
import { Problem } from "./problem.js";

const LIST = "http://sprite.internal/v1/gateway/list?provider=openrouter";
const GATEWAY = /^http:\/\/sprite\.internal\/v1\/gateway\/openrouter\/[A-Za-z0-9_-]+\/?$/;
const MAX_REPLY_BYTES = 200 * 1024;

async function readJson(response) {
  let size = 0;
  const chunks = [];
  for await (const chunk of response.body || []) {
    size += chunk.length;
    if (size > MAX_REPLY_BYTES) { throw new Problem("ai_failed"); }
    chunks.push(chunk);
  }
  try {
    return JSON.parse(Buffer.concat(chunks).toString("utf8"));
  } catch {
    return null;
  }
}

function problemFor(status, body) {
  const source = String(body?.error?.metadata?.limit_source || "");
  // 402: no credit left. 403 with this source: the key reached its own limit.
  if (source === "openrouter_in_flight_budget") { return new Problem("busy", 10); }
  if (status === 402 || (status === 403 && source === "openrouter_key_limit")) { return new Problem("no_credit"); }
  if (status === 408 || status === 504) { return new Problem("too_slow"); }
  if (status === 429) { return new Problem("busy", 30); }
  return new Problem("ai_failed");
}

export function createOpenRouterBrain({ model, fetch = globalThis.fetch }) {
  let gateway = "";

  async function findGateway(signal) {
    const response = await fetch(LIST, { signal, redirect: "error" });
    const body = await readJson(response);
    const found = (Array.isArray(body?.connections) ? body.connections : [])
      .map((connection) => connection?.gateway_base_url)
      .filter((url) => typeof url === "string" && GATEWAY.test(url));
    if (!response.ok || found.length !== 1) { throw new Problem("ai_failed"); }
    return found[0].replace(/\/$/, "");
  }

  // One call and no retry, so no step can ever be paid for twice.
  async function call(system, user, name, schema, signal) {
    try {
      gateway ||= await findGateway(signal);
      const response = await fetch(`${gateway}/v1/chat/completions`, {
        method: "POST",
        signal,
        redirect: "error",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          model,
          max_tokens: 2000,
          reasoning: { effort: "none" },
          messages: [
            { role: "system", content: system },
            { role: "user", content: user }
          ],
          response_format: {
            type: "json_schema",
            json_schema: { name, strict: true, schema }
          },
          // One named company, no copies to others, no use for training.
          provider: { only: ["anthropic"], allow_fallbacks: false, require_parameters: true, data_collection: "deny" }
        })
      });
      const body = await readJson(response);
      if (!response.ok || body?.error) {
        throw problemFor(response.ok ? Number(body.error.code) : response.status, body);
      }
      const choice = body?.choices?.[0];
      if (choice?.error) { throw problemFor(Number(choice.error.code), choice); }
      if (choice?.finish_reason !== "stop") { throw new Problem("bad_answer"); }
      return choice.message?.content;
    } catch (error) {
      if (error instanceof Problem || signal.aborted) { throw error; }
      gateway = ""; // look it up again next time
      throw new Problem("ai_failed");
    }
  }

  // Three kinds of question. Each one is a single call; lib/santa_agent.js decides which to ask.
  return {
    mode: "openrouter",
    // Santa judges the ad.
    ask: (request, signal) => call(SYSTEM_PROMPT, userMessage(request), "santa_answer", ANSWER_SCHEMA, signal),
    // Santa lists what his better version made up.
    review: ({ ad, rewrite }, signal) =>
      call(REVIEW_PROMPT, JSON.stringify({ ad, rewrite }), "santa_review", REVIEW_SCHEMA, signal),
    // Santa writes the better version again without those parts.
    fix: ({ rewrite, madeUp }, signal) =>
      call(FIX_PROMPT, JSON.stringify({ rewrite, made_up: madeUp }), "santa_fix", FIX_SCHEMA, signal)
  };
}
