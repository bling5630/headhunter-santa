// Two prepared sample ads and Santa's prepared answers, plus five example list rows.
// Nothing here is a live judgement. Every other ad goes to Santa's server.
(function () {
  "use strict";

  var naughtyAd = [
    "Junior Office Manager",
    "",
    "Rock star wanted! We are a fast-paced family looking for a junior office manager with 10 years of experience.",
    "",
    "Competitive salary. Free fruit on Tuesdays. Must be available evenings and weekends when needed."
  ].join("\n");

  var niceAd = [
    "Office Manager",
    "",
    "You keep our office running: suppliers, supplies, visitors and the calendar. You have done a similar job for at least two years and you like things in order.",
    "",
    "Pay: $4,200 to $4,800 gross a month",
    "Hours: Monday to Friday. One evening event a month, paid as overtime",
    "Also: free fruit on Tuesdays.",
    "Next steps: a 20-minute call, then one interview. You hear from us within a week."
  ].join("\n");

  window.SantaSamples = {
    naughty: {
      ad: naughtyAd,
      reading: "Hmm. “Rock star.” For an office job. Elves, bring the coal.",
      checks: [
        ["Checking for a salary…", "none found"],
        ["Counting rock stars…", "one"],
        ["Looking for coal…", "plenty"]
      ],
      answer: {
        score: 2,
        verdict: "naughty",
        roast: "Ho ho NO. Ten years of experience for a junior job? And the salary is “competitive”. Competitive with what, a sack of coal?",
        listNote: "No salary, one rock star.",
        marks: ["Rock star", "family", "junior", "10 years of experience", "Competitive salary", "evenings and weekends when needed"],
        reasons: [
          { quote: "10 years of experience", title: "“Junior” with “10 years of experience”", comment: "Pick one." },
          { quote: "Competitive salary", comment: "Write the number." },
          { quote: "Rock star", comment: "You need someone who orders the printer paper." },
          { quote: "evenings and weekends when needed", title: "“Evenings and weekends when needed”", comment: "How often? Is it paid?" }
        ],
        // [square brackets] mark facts Santa does not know.
        rewrite: [
          "Office Manager",
          "",
          "You will [what are the main tasks?]. You have [how many years?] of experience.",
          "",
          "Pay: [monthly salary range?]",
          "Hours: [which days and times?] Evenings and weekends when needed: [how often, and how is it paid?]",
          "Also: free fruit on Tuesdays.",
          "Next steps: [what are the hiring steps?]"
        ].join("\n")
      }
    },
    nice: {
      ad: niceAd,
      reading: "Hmm. A number next to the word “Pay”. Elves, hold the coal.",
      checks: [
        ["Checking for a salary…", "a real one!"],
        ["Counting rock stars…", "zero"],
        ["Looking for coal…", "not today"]
      ],
      answer: {
        score: 9,
        verdict: "nice",
        roast: "Well, well. A real salary! And real hours! I came here to shout. I need to sit down.",
        // Used only when the previous ad in this browser scored lower.
        roastAgain: "Well, well. A real salary! Last time you got a {last}. You listened. I need to sit down.",
        listNote: "Has the salary and the hours.",
        reasons: [],
        rewrite: ""
      }
    },
    exampleList: [
      { title: "Office Manager", score: 9, verdict: "nice", note: "Was a 2. Added the salary and the hours." },
      { title: "Sales Ninja", score: 3, verdict: "naughty", note: "It is a phone sales job." },
      { title: "Payroll Specialist", score: 8, verdict: "nice", note: "Clear tasks, clear pay, no poems." },
      { title: "Marketing Guru (unpaid)", score: 1, verdict: "naughty", note: "Gurus also eat." },
      { title: "Java Developer", score: 4, verdict: "naughty", note: "Lists 31 required skills." }
    ]
  };
})();
