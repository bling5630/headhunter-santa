// Asks the real AI about every case and grades the answers. This costs money
// and works only inside the Sprite, where the connector gateway is. It is not
// part of "npm test".
//
//   node evals/run.mjs            every case twice
//   node evals/run.mjs 3 chef     cases with "chef" in the name, three times each
import { createOpenRouterBrain } from "../lib/brain_openrouter.js";
import { judgeAndCheck } from "../lib/santa_agent.js";
import { readSettings } from "../lib/settings.js";
import { CASES as TITLE_CASES } from "./title_cases.js";
import { RULE_CASES } from "./rule_cases.js";
import { VOICE_CASES } from "./voice_cases.js";
import { firstLine, grade } from "./grade.js";

const times = Number(process.argv[2] || 2);
const only = process.argv[3] || "";
const settings = readSettings({ ...process.env, SANTA_BRAIN: "openrouter", SANTA_ORIGIN: process.env.SANTA_ORIGIN || "https://example.invalid" });
const real = createOpenRouterBrain({ model: settings.model });
// Keeps what the AI last said, so a rejected answer can be shown.
let lastSaid = "";
const keep = (step) => async (...args) => { lastSaid = await real[step](...args); return lastSaid; };
const brain = { mode: real.mode, ask: keep("ask"), review: keep("review"), fix: keep("fix") };

const CASES = [...TITLE_CASES, ...RULE_CASES, ...VOICE_CASES];
let failed = 0, total = 0, noAnswer = 0;
for (const testCase of CASES.filter((c) => c.name.includes(only))) {
  for (let turn = 1; turn <= times; turn++) {
    total += 1;
    const started = performance.now();
    let line;
    try {
      const { answer, check } = await judgeAndCheck({
        brain, input: { ad: testCase.ad, last: testCase.last || null }, signal: AbortSignal.timeout(settings.timeoutMs),
        visitorGone: () => false, tooSlow: () => new Error("too_slow"),
        hasTimeFor: () => performance.now() - started + settings.stepRoomMs <= settings.timeoutMs
      });
      const wrong = grade(testCase, answer);
      if (wrong.length) { failed += 1; }
      line = `${wrong.length ? "FAIL" : "pass"}  ${testCase.name} #${turn}  score ${answer.score}, ` +
        `title "${firstLine(answer.rewrite) || "-"}", check ${check ? check.state : "none"}` +
        wrong.map((w) => `\n        - ${w}`).join("") +
        (wrong.length ? `\n        roast: ${answer.roast}\n        note: ${answer.note}\n        reasons: ${JSON.stringify(answer.reasons)}` : "");
    } catch (error) {
      failed += 1;
      noAnswer += 1; // the visitor would see an error screen
      line = `FAIL  ${testCase.name} #${turn}  no answer: ${error.code || error.message}\n        the AI said: ${lastSaid}`;
    }
    console.log(line);
  }
}
console.log(`\n${total - failed} of ${total} passed, ${noAnswer} without an answer`);
process.exit(failed ? 1 : 0);
