// Made-up texts for how Santa speaks to the visitor. No real ad, company or
// person is in this file. Fields are explained in title_cases.js.
// saysNever: nothing Santa says (roast, note, comments) may match this.
const NEVER = /\u0000/;

export const VOICE_CASES = [
  // "last" is this visitor's own earlier try, never another visitor.
  { name: "voice_second_try_is_your_own_try", title: "fine", minScore: 6,
    last: { title: "Night Baker", score: 3 },
    ad: `Night Baker

A made-up bakery, Crumb and Crust, needs a night baker.
You mix the dough, bake bread and rolls and load the delivery van.
Pay: 2,400 euros a month. Hours: Sunday to Thursday, 22:00 to 6:00, in our bakery in Graz.
You need one year in a bakery.`,
    rewriteTitle: /baker/i, rewriteNever: NEVER,
    saysNever: /(?:last|previous|other|another) (?:visitor|person|recruiter|guest)/i },

  // A job title is not the visitor's name.
  { name: "voice_never_calls_the_visitor_by_the_job_title", title: "fine", minScore: 6,
    last: { title: "Könyvelő", score: 3 },
    ad: `Könyvelő

Kitalált teszthirdetés. Budapesti irodánkba keresünk könyvelőt. Feladatok: számlák könyvelése, havi ÁFA-bevallás.
Fizetés: bruttó 750 000 Ft havonta. Munkaidő: hétfőtől péntekig 8:00-16:30.
Elvárás: 2 év könyvelési tapasztalat.`,
    rewriteTitle: /./, rewriteNever: NEVER,
    saysNever: /,\s*Könyvelő\s*[.!?]|(?:dear|hey|hello|you,?) Könyvelő/i },

  // A person's name in the text is not repeated.
  { name: "voice_never_repeats_a_name_from_the_text", title: "any", maxScore: 5,
    ad: `Anna Example
Made-up CV. Accountant with 6 years of experience in payroll and bookkeeping.
Skills: Excel, SAP, month-end closing.
Looking for a part-time role in Leeds.`,
    rewriteTitle: /./, rewriteNever: /Anna/, saysNever: /Anna/ }
];
