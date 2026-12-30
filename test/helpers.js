import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { readSettings } from "../lib/settings.js";
import { createServer } from "../server.js";

export const AD = "Junior Office Manager\n\nRock star wanted! 10 years of experience.\nCompetitive salary. Free fruit on Tuesdays.";

export const GOOD = {
  score: 2,
  verdict: "naughty",
  roast: "Ten years for a junior job? Ho ho no.",
  note: "No salary, one rock star.",
  reasons: [{ quote: "Rock star", comment: "It is an office." }, { quote: "", comment: "Where is the salary?" }],
  rewrite: "Office Manager\n\nYou have 10 years of experience.\nPay: [monthly salary range?]\nAlso: free fruit on Tuesdays."
};

// What the AI sends has one more field than what the page gets: title_fits.
export const answer = (changes = {}) => JSON.stringify({ title_fits: true, ...GOOD, ...changes });

export function temporaryDir(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "santa-test-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  return dir;
}

// Starts a server on a free port. `ask` plays the AI. With `review` and `fix`
// it can also read its better version again; `steps` lists every AI call.
export async function startServer(t, { ask = async () => answer(), review, fix, changes = {}, now, dataDir } = {}) {
  const calls = [];
  const steps = [];
  const logs = [];
  const settings = { ...readSettings({}), dataDir: dataDir || temporaryDir(t), ...changes };
  const brain = { mode: "pretend", ask(input, signal) { calls.push(input); steps.push(["ask", input]); return ask(input, signal); } };
  if (review) { brain.review = (input, signal) => { steps.push(["review", input]); return review(input, signal); }; }
  if (fix) { brain.fix = (input, signal) => { steps.push(["fix", input]); return fix(input, signal); }; }
  const server = createServer({ settings, brain, now, log: (line) => logs.push(line) });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  t.after(() => { server.closeAllConnections(); server.close(); });
  const { port } = server.address();
  const origin = `http://127.0.0.1:${port}`;
  settings.origins.push(origin);

  // Raw requests, so that odd paths and headers are sent exactly as written.
  function request(method, url, { headers = {}, body } = {}) {
    return new Promise((resolve, reject) => {
      const outgoing = http.request({ host: "127.0.0.1", port, method, path: url, headers, agent: false }, (response) => {
        const chunks = [];
        response.on("data", (chunk) => chunks.push(chunk));
        response.on("end", () => {
          const text = Buffer.concat(chunks).toString();
          let json = null;
          try { json = JSON.parse(text); } catch { /* not JSON */ }
          resolve({ status: response.statusCode, headers: response.headers, text, json });
        });
        response.on("error", reject);
      });
      outgoing.on("error", reject);
      outgoing.end(body);
    });
  }

  const post = (data, headers = {}) => request("POST", "/api/judge", {
    headers: { Origin: origin, "Content-Type": "application/json", ...headers },
    body: typeof data === "string" || Buffer.isBuffer(data) ? data : JSON.stringify(data)
  });
  return { server, settings, origin, port, request, post, calls, steps, logs };
}
