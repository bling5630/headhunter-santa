// Two prepared sample ads and Santa's prepared answers.
// Nothing here is a live judgement: the real AI will replace this file later.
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
    "You keep our office running: suppliers, supplies, visitors and the calendar. You have done a similar job for at least two years.",
    "",
    "Pay: $4,200 to $4,800 gross a month",
    "Hours: Monday to Friday, 9 to 5. One evening event a month, paid as overtime.",
    "Also: free fruit on Tuesdays."
  ].join("\n");

  window.SantaSamples = {
    naughty: {
      ad: naughtyAd,
      checks: [
        ["Checking for a salary…", "none found"],
        ["Counting rock stars…", "one"],
        ["Looking for coal…", "plenty"]
      ],
      answer: {
        score: 2,
        verdict: "naughty",
        roast: "A junior role asking for ten years of experience? Your ad wants a unicorn with a crystal ball, and it pays in Tuesday fruit. Even the bananas are unimpressed.",
        reasons: [
          { quote: "10 years of experience", comment: "For a “Junior” job? Pick one." },
          { quote: "Competitive salary", comment: "Competitive with what? Write the number." },
          { quote: "Rock star", comment: "You need someone who orders the printer paper." },
          { quote: "evenings and weekends when needed", comment: "How often? Is it paid?" }
        ],
        // [square brackets] mark facts Santa does not know.
        rewrite: [
          "Office Manager – [location]",
          "",
          "We are a [number]-person team at [company name], looking for someone with [how many years?] of experience in office administration.",
          "",
          "Pay: [salary range]",
          "Hours: [hours per week]. Evening or weekend work: [how often, and how is it paid?]",
          "Also: free fruit on Tuesdays.",
          "",
          "To apply, send your CV to [contact] by [deadline]."
        ].join("\n")
      }
    },
    nice: {
      ad: niceAd,
      checks: [
        ["Checking for a salary…", "a real one!"],
        ["Counting rock stars…", "zero"],
        ["Looking for coal…", "not today"]
      ],
      answer: {
        score: 9,
        verdict: "nice",
        roast: "Well, well. A real salary! Real hours! Nobody has to be a ninja. I came here to shout, and now I need to sit down.",
        reasons: [
          { quote: "$4,200 to $4,800 gross a month", comment: "A number. Two, even. Beautiful." },
          { quote: "paid as overtime", comment: "The elves are taking notes." },
          { quote: "suppliers, supplies, visitors and the calendar", comment: "An actual job, in actual words." }
        ],
        rewrite: ""
      }
    }
  };
})();
