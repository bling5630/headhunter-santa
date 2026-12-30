// The free pretend AI for a private computer and for tests. It follows a few
// fixed rules and calls nobody. The page labels every answer as pretend.
// It cannot read its own work again, so its answers carry no self-check.
import { setTimeout as sleep } from "node:timers/promises";

const BUZZWORDS = /\b(rock ?star|ninja|guru|wizard|unicorn|like a family|fast-paced|competitive salary|competitive pay)\b/i;
const PAY = /(?:\p{Sc}|\b(?:USD|EUR|GBP|HUF|CHF)\b)\s?\d|\d[\d.,\s]*k?\s?(?:\p{Sc}|\b(?:USD|EUR|GBP|HUF|CHF|Ft)\b)/iu;

export function createPretendBrain({ delayMs = 1500 } = {}) {
  return {
    mode: "pretend",
    async ask({ ad, last }, signal) {
      await sleep(delayMs, undefined, { signal });
      const buzz = BUZZWORDS.exec(ad);
      const hasPay = PAY.test(ad);
      const reasons = [];
      if (buzz) { reasons.push({ quote: buzz[0], comment: "Pretend Santa has a list of tired words. This is on it." }); }
      if (!hasPay) { reasons.push({ quote: "", comment: "Pretend Santa found no salary." }); }
      const score = 8 - (buzz ? 2 : 0) - (hasPay ? 0 : 4);
      const nice = score >= 6;

      const [first, ...rest] = ad.split("\n");
      const oneBlock = first.length > 80 || !rest.join("").trim();
      const rewrite = [oneBlock ? "[job title?]" : first.trim(), "", (oneBlock ? ad : rest.join("\n")).trim(), ...(/^Pay:/m.test(ad) ? [] : ["", "Pay: [monthly salary range?]"])]
        .join("\n").slice(0, 3900);

      return JSON.stringify({
        title_fits: true, // the pretend AI cannot tell
        score,
        verdict: nice ? "nice" : "naughty",
        roast: `This is a pretend answer from a few simple rules. ${last && score > last.score
          ? "But look, better than last time." : "The real Santa will be ruder."}`,
        note: "Pretend answer.",
        reasons,
        rewrite: nice ? "" : rewrite
      });
    }
  };
}
