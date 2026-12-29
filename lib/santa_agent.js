// Santa's working steps for one ad. He judges it. If he wrote a better
// version, he reads it again and lists what he made up. If he finds something,
// he writes it once more without those parts. The answer says how far he got.
import { checkAnswer, checkFix, checkReview, findQuote, gapsWithExamples } from "./check_answer.js";

// Waits for one step, but never longer than allowed, even if it ignores the signal.
function inTime(step, signal, tooSlow) {
  return new Promise((resolve, reject) => {
    const stop = () => reject(tooSlow());
    if (signal.aborted) { stop(); return; }
    signal.addEventListener("abort", stop, { once: true });
    Promise.resolve().then(step).then(resolve, reject);
  });
}

// Returns { answer, check }. `check` is null when there was nothing to check
// or this brain cannot check. Otherwise check.state is:
//   "clean"     he read his version again and found nothing made up
//   "fixed"     he found made-up parts and the version shown no longer has them; check.removed counts them
//   "unsure"    made-up parts remain; check.doubts quotes them from the version shown
//   "unchecked" he never read his version again (no time, or the step failed)
// At most three AI calls: judge, read again, write again.
export async function judgeAndCheck({ brain, input, signal, visitorGone, tooSlow, hasTimeFor }) {
  const { ad } = input;
  const run = (step) => inTime(step, signal, tooSlow);

  const first = checkAnswer(await run(() => brain.ask(input, signal)), ad);
  if (!first.rewrite || !brain.review || !brain.fix) { return { answer: first, check: null }; }

  const check = { state: "unchecked", doubts: [], removed: 0 };
  try {
    if (!hasTimeFor()) { return { answer: first, check }; }
    const madeUp = checkReview(await run(() => brain.review({ ad, rewrite: first.rewrite }, signal)), first.rewrite);
    if (!madeUp.length) { check.state = "clean"; return { answer: first, check }; }

    check.state = "unsure";
    check.doubts = madeUp;
    if (!hasTimeFor()) { return { answer: first, check }; }
    const second = checkFix(await run(() => brain.fix({ rewrite: first.rewrite, madeUp }, signal)), first, ad);
    // The code looks for itself: which of the made-up parts are still there?
    const left = [...new Set([...madeUp.map((part) => findQuote(part, second.rewrite)).filter(Boolean),
      ...gapsWithExamples(second.rewrite)])];
    return {
      answer: second,
      check: { state: left.length ? "unsure" : "fixed", doubts: left, removed: Math.max(0, madeUp.length - left.length) }
    };
  } catch (error) {
    // The visitor left: stop. Anything else: the checked answer we already have still stands.
    if (visitorGone()) { throw error; }
    return { answer: first, check };
  }
}
