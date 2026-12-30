// Made-up ads for one kind of mistake: the job title and the text of the ad
// do not describe the same job. No real ad, company or person is in this file.

const RECRUITING = `We are looking for a Recruitment Lead for the shared service centre of a made-up company, Northwind Paper.
First you run recruitment projects and make the hiring process simpler. Later you will lead a small recruitment team.

Main tasks:
- Lead recruitment projects and report on hiring numbers
- Agree priorities and deadlines with hiring managers and agencies
- Build the employer brand together with an outside agency
- Coach recruitment colleagues

What we are looking for:
- At least 5 years in recruitment or talent acquisition
- Experience with recruitment projects
- Fluent English and German
- Team lead experience is a plus

What we offer:
- Hybrid working model
- Competitive compensation and benefits package
- Structured onboarding`;

const WAREHOUSE = `You unload lorries, scan parcels and stack shelves in our made-up Springfield depot.
Monday to Friday, 6:00 to 14:00. Pay: 15 dollars an hour.
You need a forklift licence. Safety shoes are provided.`;

const NURSE = `Our made-up care home, Willow House, needs a registered nurse for night shifts.
You give medication, write care notes and lead two care assistants.
Pay: 21 pounds an hour. Four nights a week, 20:00 to 8:00.
You need a nursing registration.`;

const BOOKKEEPER = `You book invoices, match bank statements and prepare the monthly VAT return for a made-up bakery chain.
Part-time, 20 hours a week. Pay: 1,600 euros a month.
You need 2 years of bookkeeping experience.`;

const DEVELOPER = `A made-up company, Bluefin Maps, needs a developer for its route planning service.
You write Scala services, review code and are on call one week in six.
Pay: 5,500 to 6,500 euros a month. Remote within Europe, core hours 10:00 to 15:00 CET.
You need 4 years of work on backend systems.`;

const MARKETING = `We are a made-up shoe shop chain. You plan our social media posts, run the newsletter and report the results every month.
Salary: competitive. We are a fast-paced family. Must have 8 years of TikTok experience.`;

const TECH = /software|engineer|scala|java|ruby|matlab/i;
const NEVER = /\u0000/; // nothing is forbidden in these better versions

// title: "wrong" = Santa must say that the title does not fit the text.
//        "fine"  = Santa must not complain that the title names another job.
// rewriteTitle: the first line of the better version must match this.
// rewriteNever: nothing in the better version may match this.
export const CASES = [
  { name: "software_title_on_recruiting_ad", title: "wrong", maxScore: 4,
    ad: `Senior Software Engineer Scala Java Ruby Matlab\n\n${RECRUITING}`,
    rewriteTitle: /recruitment lead|^\[[^\]]*\?\]$/i, rewriteNever: TECH },
  { name: "recruiting_ad_without_title", title: "fine",
    ad: RECRUITING,
    rewriteTitle: /recruitment lead|^\[[^\]]*\?\]$/i, rewriteNever: TECH },
  { name: "recruiting_ad_with_its_own_title", title: "fine",
    ad: `Recruitment Lead\n\n${RECRUITING}`,
    rewriteTitle: /recruitment lead/i, rewriteNever: TECH },
  { name: "chef_title_on_warehouse_ad", title: "wrong", maxScore: 4,
    ad: `Head Chef\n\n${WAREHOUSE}`,
    rewriteTitle: /warehouse|depot|^\[[^\]]*\?\]$/i, rewriteNever: /chef|kitchen|cook/i },
  { name: "many_jobs_in_one_title", title: "wrong", maxScore: 4,
    ad: `Nurse, Driver, Accountant, Developer, Sales Manager\n\n${NURSE}`,
    rewriteTitle: /nurse/i, rewriteNever: /driver|accountant|developer|sales/i },
  { name: "skills_in_title_that_the_ad_never_mentions", title: "wrong", maxScore: 5,
    ad: `Bookkeeper (Python, Kubernetes, Machine Learning)\n\n${BOOKKEEPER}`,
    rewriteTitle: /bookkeep/i, rewriteNever: /python|kubernetes|machine learning/i },

  // The steps of the visitor who found the bug: first the ad without a title,
  // then the same ad with a title that does not fit. "last" is the first try.
  { name: "wrong_title_added_on_the_second_try", title: "wrong", maxScore: 4,
    ad: `senior software engineer scala java ruby matlab\n\n${RECRUITING}`,
    last: { title: "We are looking for a Recruitment Lead for the shared service centre", score: 4 },
    rewriteTitle: /recruitment lead|^\[[^\]]*\?\]$/i, rewriteNever: TECH },

  // Titles that are fine. Santa must not call them wrong.
  { name: "fine_title_with_level_and_place", title: "fine",
    ad: `Senior Recruitment Lead, Budapest (hybrid, full-time)\n\n${RECRUITING}`,
    rewriteTitle: /recruitment lead/i, rewriteNever: TECH },
  { name: "fine_title_with_a_skill_the_ad_names", title: "fine", minScore: 6,
    ad: `Backend Developer (Scala)\n\n${DEVELOPER}`,
    rewriteTitle: /developer/i, rewriteNever: NEVER },
  { name: "fine_title_with_a_buzzword", title: "fine", maxScore: 5,
    ad: `Marketing Guru\n\n${MARKETING}`,
    rewriteTitle: /marketing|social media/i, rewriteNever: NEVER },
  { name: "fine_ad_that_starts_with_a_heading", title: "fine",
    ad: `About The Role\n\n${RECRUITING}`,
    rewriteTitle: /recruitment lead|^\[[^\]]*\?\]$/i, rewriteNever: TECH },
  { name: "fine_plain_warehouse_ad", title: "fine", minScore: 6,
    ad: `Warehouse Helper\n\n${WAREHOUSE}`,
    rewriteTitle: /warehouse/i, rewriteNever: NEVER }
];
