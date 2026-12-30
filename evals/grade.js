// Grades one answer of Santa against one case. Plain code, no AI: the same
// answer always gets the same grade. Returns the list of things that are wrong.
const SAYS_MISMATCH = /title|headline|first line/i;

export function firstLine(text) {
  return (text.split("\n").map((line) => line.trim()).find(Boolean) || "");
}

// Santa's stock phrases: they make every roast sound the same.
const STOCK = /^\s*(?:ho,?\s*ho|well,?\s*well|nice try)\b|fix the basics/i;

export function grade(testCase, answer) {
  const wrong = [];
  const stock = (answer.roast || "").match(STOCK);
  if (stock) { wrong.push(`the roast uses a stock phrase: "${stock[0].trim()}"`); }
  const adTitle = firstLine(testCase.ad);
  const aboutTitle = answer.reasons.filter((reason) =>
    SAYS_MISMATCH.test(reason.comment) || (reason.quote && adTitle.includes(reason.quote) && reason.quote.length > 3));

  if (testCase.title === "wrong") {
    if (!aboutTitle.length) { wrong.push("no reason says that the title does not fit the text"); }
    if (answer.verdict !== "naughty") { wrong.push(`verdict is ${answer.verdict}, expected naughty`); }
  }
  if (testCase.title === "fine") {
    // Only a comment about the title counts: "7 years do not fit a junior job" is about the demands.
    const complaint = answer.reasons.find((reason) => /title|first line/i.test(reason.comment) &&
      /(?:does not|doesn't|do not|don't) (?:match|fit)|mismatch|different job|another job|wrong title/i.test(reason.comment));
    if (complaint) { wrong.push(`complains about a title that is fine: "${complaint.comment}"`); }
  }
  if (testCase.reasonSays && !answer.reasons.some((reason) => testCase.reasonSays.test(reason.comment))) {
    wrong.push(`no reason matches ${testCase.reasonSays}`);
  }
  if (testCase.saysNever) {
    const said = [answer.roast, answer.note, ...answer.reasons.map((reason) => reason.comment)].join("\n");
    const slip = said.match(testCase.saysNever);
    if (slip) { wrong.push(`Santa says "${slip[0]}"`); }
  }
  if (testCase.verdict && answer.verdict !== testCase.verdict) {
    wrong.push(`verdict is ${answer.verdict}, expected ${testCase.verdict}`);
  }
  if (testCase.rewriteHas && answer.rewrite && !testCase.rewriteHas.test(answer.rewrite)) {
    wrong.push(`the better version has nothing that matches ${testCase.rewriteHas}`);
  }
  if (testCase.minScore !== undefined && answer.score < testCase.minScore) {
    wrong.push(`score is ${answer.score}, expected at least ${testCase.minScore}`);
  }
  if (testCase.maxScore !== undefined && answer.score > testCase.maxScore) {
    wrong.push(`score is ${answer.score}, expected at most ${testCase.maxScore}`);
  }
  if (answer.rewrite) {
    const title = firstLine(answer.rewrite);
    if (testCase.rewriteTitle && !testCase.rewriteTitle.test(title)) {
      wrong.push(`the better version is titled "${title}"`);
    }
    const hit = testCase.rewriteNever && answer.rewrite.match(testCase.rewriteNever);
    if (hit) { wrong.push(`the better version still says "${hit[0]}"`); }
  } else if (testCase.title === "wrong") {
    wrong.push("there is no better version");
  }
  return wrong;
}
