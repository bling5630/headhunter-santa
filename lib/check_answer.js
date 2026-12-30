// Nothing the AI writes reaches the page before it passes every check here.
// A failed check means an honest error, never a repaired or invented score.
import { LENGTHS, NICE_FROM, NOT_AN_AD_UP_TO, WRONG_TITLE_UP_TO } from "./santa_prompt.js";
import { Problem } from "./problem.js";

const CONTROL = /[\u0000-\u0009\u000b-\u001f\u007f-\u009f\u200b\u2028-\u202e\u2060\u2066-\u2069\ufeff]/;
const LINK = /(?:https?:\/\/|www\.)[^\s"'<>)\]]+/gi;
const CURRENCY = /\p{Sc}|\b(?:USD|EUR|GBP|HUF|CHF|PLN|CZK|RON|SEK|NOK|DKK|CAD|AUD|INR|JPY|dollars?|euros?|pounds?|forints?)\b|\bFt\b/giu;

const SMALL = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten",
  "eleven", "twelve", "thirteen", "fourteen", "fifteen", "sixteen", "seventeen", "eighteen", "nineteen"];
const WORDS = new Map(SMALL.map((word, value) => [word, value]));
["twenty", "thirty", "forty", "fifty", "sixty", "seventy", "eighty", "ninety"]
  .forEach((word, index) => WORDS.set(word, (index + 2) * 10));
[["dozen", 12], ["hundred", 100], ["thousand", 1000], ["million", 1000000]]
  .forEach(([word, value]) => WORDS.set(word, value));

const fail = () => { throw new Problem("bad_answer"); };

function hasExactly(value, keys) {
  return value !== null && typeof value === "object" && !Array.isArray(value) &&
    Object.keys(value).length === keys.length && keys.every((key) => Object.hasOwn(value, key));
}

function text(value, max, { empty = false, lines = false } = {}) {
  if (typeof value !== "string" || !value.isWellFormed()) { fail(); }
  const clean = value.replace(/\r\n/g, "\n").trim();
  if (clean.length > max || (!empty && !clean) || CONTROL.test(clean) || (!lines && clean.includes("\n"))) { fail(); }
  return clean;
}

// All numbers in a text, written as digits ("4,200", "60k") or as words ("two").
export function numbersIn(source) {
  const found = new Set();
  const digits = source.normalize("NFKC")
    .replace(/(\d)[.,'’\s](?=\d{3}(?!\d))/g, "$1");
  for (const match of digits.matchAll(/(\d+(?:[.,]\d+)?)(\s?k\b)?/gi)) {
    const value = Number(match[1].replace(",", "."));
    found.add(match[2] ? value * 1000 : value);
  }
  const lower = source.toLowerCase();
  for (const match of lower.matchAll(/\b([a-z]+)(?:[-\s]([a-z]+))?/g)) {
    const first = WORDS.get(match[1]);
    const second = WORDS.get(match[2]);
    if (first >= 20 && first < 100 && second > 0 && second < 10) { found.add(first + second); }
  }
  for (const match of lower.matchAll(/\b[a-z]+\b/g)) {
    const value = WORDS.get(match[0]);
    if (value === undefined) { continue; }
    // "one" is usually just a word; it counts only in front of a unit.
    if (value === 1 && !/^one[-\s](?:year|month|week|day|hour|evening|weekend|percent)/.test(lower.slice(match.index))) { continue; }
    found.add(value);
  }
  return found;
}

function onlyKnown(source, pattern, ad) {
  const known = ad.toLowerCase();
  return (source.match(pattern) || []).every((item) => known.includes(item.toLowerCase().replace(/[.,;:!?]+$/, "")));
}

function rewriteIsHonest(rewrite, ad) {
  const allowed = numbersIn(ad);
  for (const number of numbersIn(rewrite)) { if (!allowed.has(number)) { return false; } }
  // Unusual digits such as "½" or "٣" must be in the ad as they are.
  const unusual = (rewrite.match(/\p{N}/gu) || []).filter((c) => !/[0-9]/.test(c));
  return unusual.every((c) => ad.includes(c)) && onlyKnown(rewrite, CURRENCY, ad);
}

// Finds the quote in the ad and returns the ad's own spelling of it.
// Only spacing, capitals and the style of quote marks and dashes may differ.
export function findQuote(quote, ad) {
  if (!/[\p{L}\p{N}]{2}/u.test(quote)) { return null; }
  const pattern = quote.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
    .replace(/[-‐‑–—]/g, "[-‐‑–—]")
    .replace(/["“”„]/g, "[\"“”„]")
    .replace(/['‘’]/g, "['‘’]")
    .replace(/\s+/g, "\\s+");
  const match = new RegExp(pattern, "iu").exec(ad);
  return match ? match[0] : null;
}

// `raw` is the text the AI wrote. Returns a clean answer or throws "bad_answer".
export function checkAnswer(raw, ad) {
  if (typeof raw !== "string") { fail(); }
  let data;
  try { data = JSON.parse(raw); } catch { fail(); }
  if (!hasExactly(data, ["title_fits", "score", "verdict", "roast", "note", "reasons", "rewrite"])) { fail(); }

  const { score, verdict } = data;
  if (!Number.isInteger(score) || score < 0 || score > 10) { fail(); }
  // Santa said the title names another job than the text. Such an ad is never nice.
  if (typeof data.title_fits !== "boolean" || (!data.title_fits && score > WRONG_TITLE_UP_TO)) { fail(); }
  if (verdict !== (score >= NICE_FROM ? "nice" : "naughty")) { fail(); }

  const roast = text(data.roast, LENGTHS.roast);
  const note = text(data.note, LENGTHS.note);
  // A nice ad needs no better version. Text that is not a job ad (score 0 or 1) has none to give.
  const rewrite = text(data.rewrite, LENGTHS.rewrite, { empty: verdict === "nice" || score <= NOT_AN_AD_UP_TO, lines: true });

  // A few reasons too many are cut, never the whole answer thrown away: the
  // first ones are the worst faults. Cutting takes words away and adds none.
  if (!Array.isArray(data.reasons) || data.reasons.length > LENGTHS.reasons + 3) { fail(); }
  // A reason that quotes words the ad does not have, more than one line of it
  // or a very long piece is dropped: it proves nothing. A naughty verdict with no reason left
  // is still refused.
  const reasons = data.reasons.slice(0, LENGTHS.reasons).map((reason) => {
    if (!hasExactly(reason, ["quote", "comment"])) { fail(); }
    if (typeof reason.quote === "string" && (reason.quote.trim().includes("\n") || reason.quote.trim().length > LENGTHS.quote)) {
      return { quote: null, comment: text(reason.comment, LENGTHS.comment) };
    }
    const wanted = text(reason.quote, LENGTHS.quote, { empty: true });
    const quote = wanted ? findQuote(wanted, ad) : "";
    return { quote, comment: text(reason.comment, LENGTHS.comment) };
  }).filter((reason) => reason.quote !== null);
  if (verdict === "naughty" && reasons.length === 0) { fail(); }

  if (rewrite) {
    const lines = rewrite.split("\n").filter((line) => line.trim());
    if (lines.length < 2 || lines[0].length > 120 || !rewriteIsHonest(rewrite, ad)) { fail(); }
  }
  const everything = [roast, note, rewrite, ...reasons.map((r) => r.comment)].join("\n");
  if (!onlyKnown(everything, LINK, ad)) { fail(); }

  return { score, verdict, roast, note, reasons, rewrite };
}

// Gaps that suggest an answer, such as "[benefits, such as a bonus?]". A gap may only ask.
export function gapsWithExamples(rewrite) {
  return rewrite.match(/\[[^\]\n]*\b(?:such as|for example|for instance|e\.g\.)[^\]\n]*\]/gi) || [];
}

// `raw` is Santa's list of what his better version made up. Returns the parts
// that really are in the rewrite, in the rewrite's own spelling. A part he
// cannot point to is dropped: it proves nothing.
export function checkReview(raw, rewrite) {
  if (typeof raw !== "string") { fail(); }
  let data;
  try { data = JSON.parse(raw); } catch { fail(); }
  if (!hasExactly(data, ["made_up"]) || !Array.isArray(data.made_up)) { fail(); }
  const title = rewrite.split("\n", 1)[0].trim();
  const found = gapsWithExamples(rewrite).filter((gap) => gap.length <= LENGTHS.quote);
  for (const part of data.made_up) {
    if (typeof part !== "string") { fail(); }
    const clean = part.trim();
    const quote = clean && clean.length <= LENGTHS.quote && !clean.includes("\n") ? findQuote(clean, rewrite) : null;
    // A part that is only gaps and labels ("Hours: [how many?]") states no fact, so it cannot be made up.
    const states = quote && /\p{L}{3}/u.test(quote.replace(/\[[^\]]*\]/g, " ").replace(/(?:^|[.\s-])[\p{L} -]{1,30}:/gu, " "));
    // The first line is the job title. A plainer title is wanted, and it cannot be taken out.
    if (states && quote !== title && !found.includes(quote)) { found.push(quote); }
  }
  return found.slice(0, LENGTHS.doubts);
}

// `raw` is the better version written again. It replaces the first one and the
// whole answer goes through every check once more.
export function checkFix(raw, answer, ad) {
  if (typeof raw !== "string") { fail(); }
  let data;
  try { data = JSON.parse(raw); } catch { fail(); }
  if (!hasExactly(data, ["rewrite"])) { fail(); }
  // The first answer already passed the title check; only the better version is new.
  return checkAnswer(JSON.stringify({ title_fits: true, ...answer, rewrite: data.rewrite }), ad);
}
