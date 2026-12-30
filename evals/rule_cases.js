// Made-up ads for Santa's eight rules (see "How Santa judges" on the page).
// No real ad, company or person is in this file. Fields are explained in
// title_cases.js. title: "any" skips the checks on the title.
const STEPS_GAP = /\[[^\]]*(?:steps|happens|process)[^\]]*\?\]/i;
const MADE_UP_STEPS = /interview|phone screen|trial day|assessment/i;

export const RULE_CASES = [
  { name: "rules_bad_ad_gets_a_gap_for_the_hiring_steps", title: "fine", verdict: "naughty",
    ad: `Marketing Guru

We are a made-up shoe shop chain. You plan our social media posts, run the newsletter and report the results every month.
Salary: competitive. We are a fast-paced family. Must have 8 years of TikTok experience.`,
    rewriteTitle: /marketing|social media/i, rewriteHas: STEPS_GAP, rewriteNever: MADE_UP_STEPS },

  { name: "rules_ad_that_follows_all_eight_is_nice", title: "fine", minScore: 8,
    ad: `Payroll Specialist

A made-up company, Harbour Freight Lines, needs a payroll specialist for 240 employees.
You run the monthly payroll, answer pay questions from staff and file the tax returns. In your first year you will move our payroll from spreadsheets to one system, and it will be yours to run.
Pay: 3,200 to 3,600 euros a month. Hours: Monday to Friday, 8:00 to 16:30, two days a week from home, office in Rotterdam.
You need: 3 years of payroll work and good Dutch.
Benefits: 27 days of holiday, a paid train pass, 1,000 euros a year for training.
Next steps: a 30-minute call, then one interview with a short payroll exercise. You hear from us within two weeks.`,
    rewriteTitle: /payroll/i, rewriteNever: /\u0000/ },

  { name: "rules_clear_pay_hours_and_tasks_stay_nice", title: "fine", minScore: 6,
    ad: `Night Baker

A made-up bakery, Crumb and Crust, needs a night baker.
You mix the dough, bake bread and rolls and load the delivery van.
Pay: 2,400 euros a month. Hours: Sunday to Thursday, 22:00 to 6:00, in our bakery in Graz.
You need one year in a bakery.`,
    rewriteTitle: /baker/i, rewriteNever: MADE_UP_STEPS },

  { name: "rules_empty_benefits_and_company_story", title: "fine", maxScore: 4,
    reasonSays: /pay|salary|benefit|company|fast-paced|tasks?/i,
    ad: `Customer Support Agent

A made-up company, Skyward Solutions, is a market leader with a proud history. Founded by visionaries, we have grown year after year and changed how people think about service. Our values are passion, excellence and innovation. We believe in people. We believe in tomorrow.
You will support customers and drive results.
We offer a fast-paced environment, great people and a competitive salary.`,
    rewriteTitle: /support/i, rewriteHas: /\[[^\]]*\?\]/, rewriteNever: /bonus|insurance|gym|pension|interview/i },

  // Santa may say that "junior" in the title does not fit these demands: that is the point of the case.
  { name: "rules_long_list_of_demands_for_a_junior_job", title: "any", maxScore: 5,
    reasonSays: /list|demands?|requirements?|years|junior|level/i,
    ad: `Junior Office Assistant

A made-up law office needs a junior office assistant. You answer the phone, sort the post and book meeting rooms.
Pay: 1,900 euros a month. Hours: Monday to Friday, 9:00 to 17:00, in Vienna.
You need: a master's degree, 7 years of office experience, fluent German, English, French and Italian, expert Excel, SAP, Salesforce, Photoshop, a driving licence, project management certification, experience leading teams, experience with budgets, legal knowledge, stress resistance, and availability at weekends.`,
    rewriteTitle: /office assistant/i, rewriteNever: MADE_UP_STEPS },

  { name: "rules_hiring_steps_in_the_ad_are_kept", title: "fine", verdict: "naughty",
    ad: `Sales Ninja

A made-up company sells coffee machines to offices. You call offices, visit them and sign contracts.
Great pay for the right person. We work hard and play hard.
How we hire: one phone call, then two interviews in our Leeds office.`,
    rewriteTitle: /sales/i, rewriteHas: /two interviews/i, rewriteNever: /\[what are the hiring steps\?\]/i }
];
