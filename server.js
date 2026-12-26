// Headhunter Santa's server. Node only, no packages.
import http from "node:http";
import { pathToFileURL } from "node:url";
import { createOpenRouterBrain } from "./lib/brain_openrouter.js";
import { createPretendBrain } from "./lib/brain_pretend.js";
import { checkAnswer } from "./lib/check_answer.js";
import { createLimits } from "./lib/limits.js";
import { Problem } from "./lib/problem.js";
import { parseJudgeRequest, readBody } from "./lib/read_request.js";
import { readSettings } from "./lib/settings.js";
import { loadStaticFiles } from "./lib/static_files.js";

const SECURITY_HEADERS = {
  "Content-Security-Policy": "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self'; " +
    "font-src 'self'; connect-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
  "X-Content-Type-Options": "nosniff",
  "X-Frame-Options": "DENY",
  "Referrer-Policy": "same-origin",
  "Cross-Origin-Opener-Policy": "same-origin",
  "Cross-Origin-Resource-Policy": "same-origin",
  "Permissions-Policy": "camera=(), geolocation=(), microphone=(), payment=(), usb=()"
};

// Waits for the AI, but never longer than allowed, even if it ignores the signal.
function askInTime(brain, input, signal) {
  return new Promise((resolve, reject) => {
    const stop = () => reject(new Problem("too_slow"));
    if (signal.aborted) { stop(); return; }
    signal.addEventListener("abort", stop, { once: true });
    Promise.resolve().then(() => brain.ask(input, signal)).then(resolve, reject);
  });
}

export function createServer({ settings, brain, now, log = console.log }) {
  const files = loadStaticFiles(settings.publicDir);
  const limits = createLimits(settings, now);
  const headers = { ...SECURITY_HEADERS };
  if (settings.origins.every((origin) => origin.startsWith("https:"))) {
    headers["Strict-Transport-Security"] = "max-age=31536000";
  }

  function send(request, response, status, extra, body) {
    response.writeHead(status, { ...headers, "Content-Length": Buffer.byteLength(body), ...extra });
    response.end(request.method === "HEAD" ? undefined : body);
  }

  function sendJson(request, response, status, value, extra = {}) {
    send(request, response, status, {
      "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", ...extra
    }, JSON.stringify(value));
  }

  function visitorOf(request) {
    const header = settings.visitorHeader && request.headers[settings.visitorHeader];
    return String(header || request.socket.remoteAddress);
  }

  async function judge(request, response) {
    const site = request.headers["sec-fetch-site"];
    if (!settings.origins.includes(request.headers.origin) || (site && site !== "same-origin")) {
      throw new Problem("wrong_origin");
    }
    if (!/^application\/json(?:\s*;\s*charset=utf-8)?$/i.test(request.headers["content-type"] || "") ||
        request.headers["content-encoding"]) {
      throw new Problem("wrong_type");
    }
    const input = parseJudgeRequest(await readBody(request, settings.maxBodyBytes), settings.maxAdChars);

    if (response.destroyed) { throw new Problem("bad_request"); } // already gone: do not pay for an answer

    const leave = limits.enter(visitorOf(request));
    const gone = new AbortController();
    const onClose = () => gone.abort();
    response.on("close", onClose);
    try {
      const signal = AbortSignal.any([gone.signal, AbortSignal.timeout(settings.timeoutMs)]);
      const raw = await askInTime(brain, input, signal);
      sendJson(request, response, 200, { mode: brain.mode, answer: checkAnswer(raw, input.ad) });
    } finally {
      response.off("close", onClose);
      leave();
    }
  }

  function serveFile(request, response, address) {
    const file = files.get(address);
    if (!file) { sendJson(request, response, 404, { error: "not_found" }); return; }
    const extra = { "Cache-Control": "no-cache", ETag: file.etag };
    if (request.headers["if-none-match"] === file.etag) {
      response.writeHead(304, { ...headers, ...extra });
      response.end();
      return;
    }
    send(request, response, 200, { ...extra, "Content-Type": file.type }, file.body);
  }

  async function handle(request, response) {
    const address = request.url.split("?", 1)[0];
    const reading = request.method === "GET" || request.method === "HEAD";
    if (address === "/api/judge") {
      if (request.method !== "POST") { sendJson(request, response, 405, { error: "wrong_method" }, { Allow: "POST" }); return; }
      await judge(request, response);
    } else if (!reading) {
      sendJson(request, response, 405, { error: "wrong_method" }, { Allow: "GET, HEAD" });
    } else if (address === "/api/status") {
      sendJson(request, response, 200, { mode: brain.mode });
    } else {
      serveFile(request, response, address);
    }
  }

  const server = http.createServer((request, response) => {
    const started = performance.now();
    // Only the status and the time: no address, visitor, ad, answer or error text.
    response.on("close", () => log(`${response.headersSent ? response.statusCode : 499} ${Math.round(performance.now() - started)}ms`));
    handle(request, response).catch((error) => {
      if (response.headersSent || response.destroyed) { response.destroy(); return; }
      const problem = error instanceof Problem ? error : new Problem("server_error");
      const extra = problem.retryAfterSeconds ? { "Retry-After": String(problem.retryAfterSeconds) } : {};
      if (!request.complete) { extra.Connection = "close"; } // do not read the rest of a refused body
      sendJson(request, response, problem.status, { error: problem.code }, extra);
    });
  });
  server.headersTimeout = 10 * 1000;
  server.requestTimeout = 15 * 1000;
  server.maxConnections = 200;
  return server;
}

export function createBrain(settings) {
  return settings.brain === "openrouter" ? createOpenRouterBrain(settings) : createPretendBrain();
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const settings = readSettings();
  const brain = createBrain(settings);
  const server = createServer({ settings, brain });
  server.listen(settings.port, settings.host, () => {
    console.log(`Santa is listening on http://${settings.host}:${settings.port}/ (${brain.mode} AI, process ${process.pid})`);
  });
  for (const name of ["SIGINT", "SIGTERM"]) {
    process.once(name, () => { server.close(() => process.exit(0)); server.closeIdleConnections(); setTimeout(() => process.exit(0), 3000).unref(); });
  }
}
