// The title of an ad and its text must describe the same job. These tests run
// without the AI: they check the code around it and the grader of the evals.
import assert from "node:assert/strict";
import test from "node:test";
import { checkAnswer } from "../lib/check_answer.js";
import { ANSWER_SCHEMA, SYSTEM_PROMPT, WRONG_TITLE_UP_TO } from "../lib/santa_prompt.js";
import { CASES as TITLE_CASES } from "../evals/title_cases.js";
import { RULE_CASES } from "../evals/rule_cases.js";
import { VOICE_CASES } from "../evals/voice_cases.js";
import { firstLine, grade } from "../evals/grade.js";
import { AD, GOOD, answer } from "./helpers.js";

const CASES = [...TITLE_CASES, ...RULE_CASES, ...VOICE_CASES];

test("Santa is asked about the title before the score", () => {
  assert.equal(ANSWER_SCHEMA.required[0], "title_fits");
  assert.equal(Object.keys(ANSWER_SCHEMA.properties)[0], "title_fits");
  assert.match(SYSTEM_PROMPT, /title_fits: decide this first/);
});

test("an ad with a wrong title can never be nice", () => {
  assert.equal(WRONG_TITLE_UP_TO, 4);
  assert.deepEqual(checkAnswer(answer({ title_fits: false, score: 4 }), AD), { ...GOOD, score: 4 });
  for (const changes of [
    { title_fits: false, score: 5 },
    { title_fits: false, score: 6, verdict: "nice", reasons: [], rewrite: "" },
    { title_fits: false, score: 10, verdict: "nice", reasons: [], rewrite: "" },
    { title_fits: "false" }, { title_fits: null }, { title_fits: 0 }
  ]) {
    assert.throws(() => checkAnswer(answer(changes), AD), { code: "bad_answer" }, JSON.stringify(changes));
  }
  const without = JSON.parse(answer());
  delete without.title_fits;
  assert.throws(() => checkAnswer(JSON.stringify(without), AD), { code: "bad_answer" });
});

test("the page never gets the title_fits field", () => {
  assert.equal(Object.hasOwn(checkAnswer(answer(), AD), "title_fits"), false);
});

test("every eval case is complete and uses a made-up ad", () => {
  assert.ok(TITLE_CASES.length >= 6 && RULE_CASES.length >= 6);
  assert.equal(new Set(CASES.map((c) => c.name)).size, CASES.length);
  for (const c of CASES) {
    assert.match(c.name, /^[a-z_]+$/);
    assert.ok(["wrong", "fine", "any"].includes(c.title), c.name);
    assert.ok(c.ad.length > 100 && c.ad.length <= 10000, c.name);
    assert.ok(c.rewriteTitle instanceof RegExp && c.rewriteNever instanceof RegExp, c.name);
    assert.match(c.ad, /made-up|kitalált/i, `${c.name} must say that it is made up`);
    if (c.title === "wrong") { assert.ok(c.maxScore <= 5, c.name); }
    if (c.last) { assert.ok(typeof c.last.title === "string" && Number.isInteger(c.last.score), c.name); }
  }
});

test("the grader catches the bug: a software title on a recruiting ad", () => {
  const bug = CASES.find((c) => c.name === "software_title_on_recruiting_ad");
  const title = firstLine(bug.ad);
  const good = { score: 3, verdict: "naughty", reasons: [{ quote: title, comment: "The title names another job." }],
    rewrite: "Recruitment Lead\n\nYou lead recruitment projects.\nPay: [monthly salary range?]" };
  assert.deepEqual(grade(bug, good), []);

  // What Santa really answered before the fix: he saw the problem and still said "nice".
  const before = { score: 6, verdict: "nice", rewrite: "",
    reasons: [{ quote: title, comment: "The title does not match the job." }] };
  assert.deepEqual(grade(bug, before), [
    "verdict is nice, expected naughty", "score is 6, expected at most 4", "there is no better version"]);

  assert.deepEqual(grade(bug, { ...good, reasons: [{ quote: "", comment: "Where is the salary?" }] }),
    ["no reason says that the title does not fit the text"]);
  assert.deepEqual(grade(bug, { ...good, rewrite: `${title}\n\nYou lead recruitment projects.` }),
    [`the better version is titled "${title}"`, 'the better version still says "Software"']);
  assert.deepEqual(grade(bug, { ...good, rewrite: "Recruitment Lead\n\nYou lead projects and know Scala." }),
    ['the better version still says "Scala"']);
});

test("the grader leaves a fitting title alone and flags a false alarm", () => {
  const fine = CASES.find((c) => c.name === "recruiting_ad_with_its_own_title");
  const nice = { score: 6, verdict: "nice", reasons: [{ quote: "", comment: "Where is the salary?" }], rewrite: "" };
  assert.deepEqual(grade(fine, nice), []);
  assert.deepEqual(grade(fine, { ...nice, reasons: [{ quote: "Recruitment Lead", comment: "The title does not match the text." }] }),
    ['complains about a title that is fine: "The title does not match the text."']);

  assert.deepEqual(grade(fine, { ...nice, reasons: [{ quote: "", comment: "Seven years do not fit a junior job." }] }), [],
    "a comment about the demands is not a complaint about the title");

  const none = CASES.find((c) => c.name === "recruiting_ad_without_title");
  assert.deepEqual(grade(none, { score: 4, verdict: "naughty", reasons: [{ quote: "", comment: "No pay." }],
    rewrite: "[job title?]\n\nYou lead recruitment projects." }), []);
  assert.deepEqual(grade(none, { score: 4, verdict: "naughty", reasons: [{ quote: "", comment: "No pay." }],
    rewrite: "Head of People Magic\n\nYou lead recruitment projects." }), ['the better version is titled "Head of People Magic"']);
});

test("the grader catches Santa using a name or blaming another visitor", () => {
  const name = VOICE_CASES.find((c) => c.name === "voice_never_repeats_a_name_from_the_text");
  const base = { score: 2, verdict: "naughty", note: "A CV.", reasons: [{ quote: "", comment: "Not a job ad." }], rewrite: "" };
  assert.deepEqual(grade(name, { ...base, roast: "This is a CV, not a job ad." }), []);
  assert.deepEqual(grade(name, { ...base, roast: "A CV from Anna." }), ['Santa says "Anna"']);

  const own = VOICE_CASES.find((c) => c.name === "voice_second_try_is_your_own_try");
  const nice = { score: 8, verdict: "nice", note: "Clear.", reasons: [], rewrite: "" };
  assert.deepEqual(grade(own, { ...nice, roast: "Your last try got a 3. Better." }), []);
  assert.deepEqual(grade(own, { ...nice, roast: "The last visitor scored 3." }), ['Santa says "last visitor"']);
});

test("the grader catches Santa's stock openers and closers", () => {
  const anyCase = RULE_CASES[0];
  const base = { score: 2, verdict: "naughty", note: "n", reasons: [{ quote: "", comment: "No pay." }],
    rewrite: "Marketing Specialist\n\nYou plan posts.\nNext steps: [what are the hiring steps?]" };
  assert.deepEqual(grade(anyCase, { ...base, roast: "A guru who must know TikTok for 8 years. TikTok is younger than that." }), []);
  assert.deepEqual(grade(anyCase, { ...base, roast: "Ho ho, a guru." }), ['the roast uses a stock phrase: "Ho ho"']);
  assert.deepEqual(grade(anyCase, { ...base, roast: "Well, well. A guru." }), ['the roast uses a stock phrase: "Well, well"']);
  assert.deepEqual(grade(anyCase, { ...base, roast: "No pay. Fix the basics and you may find someone." }),
    ['the roast uses a stock phrase: "Fix the basics"']);
});
