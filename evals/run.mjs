// Asks the real AI about every case and grades the answers. This costs money
// and works only inside the Sprite, where the connector gateway is. It is not
// part of "npm test".
//
//   node evals/run.mjs            every case twice
//   node evals/run.mjs 3 chef     cases with "chef" in the name, three times each
import { createOpenRouterBrain } from "../lib/brain_openrouter.js";
import { judgeAndCheck } from "../lib/santa_agent.js";
import { readSettings } from "../lib/settings.js";
import { CASES } from "./title_cases.js";
import { firstLine, grade } from "./grade.js";

const times = Number(process.argv[2] || 2);
const only = process.argv[3] || "";
const settings = readSettings({ ...process.env, SANTA_BRAIN: "openrouter", SANTA_ORIGIN: process.env.SANTA_ORIGIN || "https://example.invalid" });
const brain = createOpenRouterBrain({ model: settings.model });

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
        (wrong.length ? `\n        reasons: ${JSON.stringify(answer.reasons)}` : "");
    } catch (error) {
      failed += 1;
      noAnswer += 1; // the visitor would see an error screen
      line = `FAIL  ${testCase.name} #${turn}  no answer: ${error.code || error.message}`;
    }
    console.log(line);
  }
}
console.log(`\n${total - failed} of ${total} passed, ${noAnswer} without an answer`);
process.exit(failed ? 1 : 0);
