import assert from "node:assert/strict";
import test from "node:test";
import { checkAnswer, checkFix, checkReview, findQuote, gapsWithExamples, numbersIn } from "../lib/check_answer.js";
import { AD, GOOD, answer } from "./helpers.js";

const refused = (changes, ad = AD) => assert.throws(() => checkAnswer(answer(changes), ad), { code: "bad_answer" }, JSON.stringify(changes));
const rewrite = (body) => ({ rewrite: `Office Manager\n\n${body}` });

test("fields, types, lengths and score must be exactly right", () => {
  assert.deepEqual(checkAnswer(answer(), AD), GOOD);
  for (const changes of [{ score: "2" }, { score: 2.5 }, { score: -1 }, { score: 11 }, { score: null }, { score: 6 }, { verdict: "nice" },
    { verdict: "maybe" }, { roast: "" }, { roast: 5 }, { roast: "x".repeat(321) }, { roast: "a\nb" }, { roast: "a\u202eb" }, { roast: "a\u0007" },
    { note: "x".repeat(61) }, { reasons: [] }, { reasons: "x" }, { reasons: Array(9).fill(GOOD.reasons[0]) }, { reasons: [null] },
    { reasons: [{ quote: "Rock star" }] }, { reasons: [{ ...GOOD.reasons[0], extra: 1 }] }, { reasons: [{ quote: "Rock star", comment: "" }] },
    { rewrite: "" }, { rewrite: "Only a title" }, { rewrite: null }, { rewrite: `T\n${"x".repeat(4000)}` }]) { refused(changes); }
  const { note, ...missing } = GOOD;
  assert.throws(() => checkAnswer(JSON.stringify(missing), AD), { code: "bad_answer" });
  const nice = checkAnswer(answer({ score: 6, verdict: "nice", reasons: [], rewrite: "" }), AD);
  assert.equal(nice.verdict, "nice");
});

test("only a score of 0 or 1 may be naughty without a better version", () => {
  for (const score of [0, 1]) { assert.equal(checkAnswer(answer({ score, rewrite: "" }), AD).rewrite, ""); }
  for (const score of [2, 3, 4, 5]) { refused({ score, rewrite: "" }); }
  refused({ score: 0, rewrite: "Only a title" });
  refused({ score: 0, reasons: [], rewrite: "" });
});

test("quotes must really be in the ad and are shown in the ad's own spelling", () => {
  assert.equal(findQuote("rock  STAR", AD), "Rock star");
  assert.equal(findQuote("it's “fun”", "Here it’s \"fun\""), "it’s \"fun\"");
  assert.equal(findQuote("C++ (senior)", "We want C++ (senior)"), "C++ (senior)");
  for (const quote of ["ninja", "rock.star", "Rock star needed", ".*", "!", "a"]) { assert.equal(findQuote(quote, AD), null, quote); }
  refused({ reasons: [{ quote: "unlimited holiday", comment: "Good." }] });
});

test("the rewrite cannot invent numbers, money or links", () => {
  for (const body of ["Pay: $4,000", "Pay: 4000", "20 days off", "Twenty days off", "You have five years", "One year of training",
    "Pay: [for example 3,000?]", "½ day free", "Pay: € [range?]", "Pay in euros", "Apply at https://evil.example/x", "٣ days", "a dozen colleagues"]) {
    refused(rewrite(body));
  }
  for (const body of ["10 years", "Ten years", "You are one of us", "Free fruit"]) { checkAnswer(answer(rewrite(body)), AD); }
  refused({ roast: "Visit www.evil.example now" });
  const ad = "Clerk\nRock star. Pay 60k EUR or 650 000 Ft, 9:00-17:00, twenty-five days off. https://jobs.example/1";
  checkAnswer(answer(rewrite("Pay: 60,000 EUR or 650.000 Ft. Hours: 9:00 to 17:00. 25 days off. See https://jobs.example/1.")), ad);
  refused(rewrite("Pay: 61,000 EUR"), ad);
  assert.deepEqual([...numbersIn("4,200 to $4,800, 1.5 days, two")].sort((a, b) => a - b), [1.5, 2, 4200, 4800]);
});

test("made-up parts count only if Santa can point to them in his own version", () => {
  const text = "Office Manager\n\nTasks:\n- Plan the team's trips\nHours: [weekly hours?]. Weekends: [how often?]\nBenefits: [list them, such as free fruit?]";
  const review = (...parts) => checkReview(JSON.stringify({ made_up: parts }), text);
  assert.deepEqual(review(), ["[list them, such as free fruit?]"]); // a gap may only ask: the code finds this alone
  assert.deepEqual(review("plan the  team’s trips", "Plan the team's trips", "Unlimited holiday", "Tasks:", "Office Manager",
    "Hours: [weekly hours?]. Weekends: [how often?]", "", "Tasks:\n- Plan"), ["[list them, such as free fruit?]", "Plan the team's trips"]);
  assert.deepEqual(gapsWithExamples("Pay: [range?] [e.g. a bonus] [for example 3,000?] [which tools?]"), ["[e.g. a bonus]", "[for example 3,000?]"]);
  assert.equal(checkReview(JSON.stringify({ made_up: Array.from({ length: 20 }, (_, i) => `Plan ${i}`) }), Array.from({ length: 20 }, (_, i) => `Plan ${i}`).join("\n- ")).length, 6);
  for (const raw of [undefined, "", "no", "[]", "{}", JSON.stringify({ made_up: "x" }), JSON.stringify({ made_up: [5] }), JSON.stringify({ made_up: [], more: 1 })]) {
    assert.throws(() => checkReview(raw, text), { code: "bad_answer" }, String(raw));
  }
});

test("a repaired version passes every check of the first one, or is refused", () => {
  const fixed = "Office Manager\n\nYou have 10 years of experience.\nPay: [monthly salary range?]";
  assert.deepEqual(checkFix(JSON.stringify({ rewrite: fixed }), GOOD, AD), { ...GOOD, rewrite: fixed });
  for (const raw of [undefined, "x", "{}", JSON.stringify({ rewrite: 5 }), JSON.stringify({ rewrite: "" }), JSON.stringify({ rewrite: "Only a title" }),
    JSON.stringify({ rewrite: "Office Manager\n\nPay: $4,000" }), JSON.stringify({ rewrite: fixed + "\nSee https://evil.example" }),
    JSON.stringify({ rewrite: fixed, score: 10 })]) {
    assert.throws(() => checkFix(raw, GOOD, AD), { code: "bad_answer" }, String(raw));
  }
});

test("a few reasons too many are cut to the first five", () => {
  const six = [...Array(5).fill(GOOD.reasons[0]), { quote: "", comment: "The sixth." }];
  assert.deepEqual(checkAnswer(answer({ reasons: six }), AD).reasons, Array(5).fill(GOOD.reasons[0]));
  // The ones that are cut are not checked: only what is shown has to be true.
  const badSixth = [...Array(5).fill(GOOD.reasons[0]), { quote: "not in the ad", comment: "x" }];
  assert.equal(checkAnswer(answer({ reasons: badSixth }), AD).reasons.length, 5);
});

test("a reason that quotes words the ad does not have is dropped", () => {
  const made = { quote: "Next steps", comment: "The ad does not say what happens after applying." };
  assert.deepEqual(checkAnswer(answer({ reasons: [GOOD.reasons[0], made] }), AD).reasons, [GOOD.reasons[0]]);
  assert.deepEqual(checkAnswer(answer({ score: 8, verdict: "nice", reasons: [made], rewrite: "" }), AD).reasons, []);
  const twoLines = { quote: "Rock star wanted! 10 years of experience.\nCompetitive salary.", comment: "Two lines." };
  assert.deepEqual(checkAnswer(answer({ reasons: [GOOD.reasons[0], twoLines] }), AD).reasons, [GOOD.reasons[0]]);
  const tooLong = { quote: "x".repeat(201), comment: "Too long." };
  assert.deepEqual(checkAnswer(answer({ reasons: [GOOD.reasons[0], tooLong] }), AD).reasons, [GOOD.reasons[0]]);
  // A naughty verdict needs at least one reason that holds.
  assert.throws(() => checkAnswer(answer({ reasons: [made] }), AD), { code: "bad_answer" });
});
