// Every setting in one place. The defaults are for a private computer:
// only this machine can connect, and answers come from the free pretend AI.
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));

export function readSettings(env = process.env) {
  const host = env.SANTA_HOST || "127.0.0.1";
  const port = Number(env.SANTA_PORT || 8765);
  const brain = env.SANTA_BRAIN || "pretend";
  const local = host === "127.0.0.1";

  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error("SANTA_PORT must be a port number.");
  }
  if (brain !== "pretend" && brain !== "openrouter") {
    throw new Error("SANTA_BRAIN must be pretend or openrouter.");
  }

  // The addresses the page itself is opened from. Other websites are refused.
  let origins;
  if (env.SANTA_ORIGIN) {
    const url = new URL(env.SANTA_ORIGIN);
    if (url.protocol !== "https:" && !local) { throw new Error("SANTA_ORIGIN must start with https://"); }
    origins = [url.origin];
  } else if (local) {
    origins = [`http://127.0.0.1:${port}`, `http://localhost:${port}`];
  } else {
    throw new Error("Set SANTA_ORIGIN to the public https address of the page.");
  }

  return {
    host,
    port,
    brain,
    origins,
    model: env.SANTA_MODEL || "anthropic/claude-haiku-5.5",
    publicDir: path.join(ROOT, "public"),
    dataDir: env.SANTA_DATA_DIR || path.join(ROOT, "data"),
    // Name of a proxy header with the visitor's address. Empty means: do not
    // trust any header. Set it only after proving visitors cannot fake it.
    visitorHeader: (env.SANTA_VISITOR_HEADER || "").toLowerCase(),
    maxAdChars: 10000,
    maxBodyBytes: 32 * 1024,
    adsPerVisitor: 5,
    visitorWindowMs: 10 * 60 * 1000,
    adsPerDay: 300,
    adsAtOnce: 3,
    timeoutMs: 25 * 1000,
    // Santa checks his own better version only while this much of the time is left.
    stepRoomMs: 9 * 1000
  };
}
