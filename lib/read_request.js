// Reads and checks what the page sends. Everything in it is untrusted.
import { Problem } from "./problem.js";

const HIDDEN = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f-\u009f\u200b\u2060\u202a-\u202e\u2066-\u2069\ufeff]/g;

export function readBody(request, maxBytes) {
  return new Promise((resolve, reject) => {
    if (Number(request.headers["content-length"] || 0) > maxBytes) {
      reject(new Problem("too_long"));
      return;
    }
    const chunks = [];
    let size = 0;
    request.on("data", (chunk) => {
      size += chunk.length;
      if (size > maxBytes) { reject(new Problem("too_long")); return; }
      chunks.push(chunk);
    });
    request.on("end", () => resolve(Buffer.concat(chunks)));
    request.on("error", () => reject(new Problem("bad_request")));
    request.on("aborted", () => reject(new Problem("bad_request")));
  });
}

const isPlainObject = (value) => value !== null && typeof value === "object" && !Array.isArray(value);
const onlyKeys = (value, allowed) => Object.keys(value).every((key) => allowed.includes(key));

export function parseJudgeRequest(bytes, maxAdChars) {
  let data;
  try {
    data = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes));
  } catch {
    throw new Problem("bad_request"); // the original error could quote the ad
  }
  if (!isPlainObject(data) || !onlyKeys(data, ["ad", "last"]) || typeof data.ad !== "string") {
    throw new Problem("bad_request");
  }
  if (data.ad.length > maxAdChars) { throw new Problem("too_long"); }
  const ad = data.ad.replace(/\r\n?/g, "\n").replace(HIDDEN, "").toWellFormed().trim();
  if (!ad) { throw new Problem("empty_ad"); }

  let last = null;
  if (data.last !== undefined && data.last !== null) {
    const { title, score } = isPlainObject(data.last) && onlyKeys(data.last, ["title", "score"]) ? data.last : {};
    if (typeof title !== "string" || title.length > 80 || !Number.isInteger(score) || score < 0 || score > 10) {
      throw new Problem("bad_request");
    }
    last = { title: title.replace(HIDDEN, "").replace(/\s+/g, " ").toWellFormed().trim(), score };
  }
  return { ad, last };
}
