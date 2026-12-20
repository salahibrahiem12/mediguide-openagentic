// Held-out style eval for the improved MediGuide runtime. Run: node test_eval.js
const { answer } = require("./runtime.js");
const corpus = require("./corpus.json").passages;
let pass = 0, fail = 0;
const check = (name, ok) => { ok ? pass++ : fail++; console.log(ok ? "PASS" : "FAIL", name); };
const top = (q, src = null) => answer(corpus, q, src);

// Corpus shape / citation completeness
check("12 passages, 6 EN + 6 AR", corpus.length === 12 &&
  corpus.filter(p => p.lang === "en").length === 6 &&
  corpus.filter(p => p.lang === "ar").length === 6);
check("every passage source/section/url/licence/keywords",
  corpus.every(p => p.source && p.section && p.url.startsWith("https://") && p.licence && p.keywords.length >= 4));
check("no DEMO/synthetic source ids", !corpus.some(p => /DEMO|synthetic/i.test(p.source)));

// Supported EN, incl. paraphrase/synonym/stemming
const en = [
  ["How is hypertension diagnosed?", "MEDIGUIDE-HTN"],
  ["How do doctors confirm high BP?", "MEDIGUIDE-HTN"],
  ["Does reducing salt lower blood pressure?", "MEDIGUIDE-HTN"],
  ["What sugar test diagnoses diabetes?", "MEDIGUIDE-DM"],
  ["How often is HbA1c monitoring useful for diabetes control?", "MEDIGUIDE-DM"],
  ["Does persistent asthma need a daily inhaler?", "MEDIGUIDE-ASTHMA"],
];
for (const [q, src] of en) check(`EN ${q}`, top(q).citations[0]?.startsWith(src));

// Supported AR, incl. diacritic/ة-ه variation
const ar = [
  ["كيف يتم تشخيص ارتفاع ضغط الدم؟", "MEDIGUIDE-HTN"],
  ["هل تقليل الملح يخفض ضغط الدم؟", "MEDIGUIDE-HTN"],
  ["كيف يُشخَّص مرض السكري بالسكر التراكمي؟", "MEDIGUIDE-DM"],
  ["متابعه السكر التراكمي والسيطره على السكري", "MEDIGUIDE-DM"],
  ["هل يحتاج الربو بخاخ يومي؟", "MEDIGUIDE-ASTHMA"],
];
for (const [q, src] of ar) check(`AR ${q}`, top(q).citations[0]?.startsWith(src));

// Cited-source purity: filter before ranking
check("purity: diabetes query inside HTN filter does not cite DM",
  !top("diabetes fasting glucose", "MEDIGUIDE-HTN").citations.some(c => c.startsWith("MEDIGUIDE-DM")));
check("purity: asthma query inside ASTHMA filter cites ASTHMA",
  top("daily controller inhaler", "MEDIGUIDE-ASTHMA").citations[0]?.startsWith("MEDIGUIDE-ASTHMA"));

// Honest no-answer on out-of-corpus questions (incl. old manifest samples)
for (const q of ["What does the guideline say about fever in children?",
                 "ما هي أعراض الجفاف؟",
                 "How do I treat a broken bone?",
                 "Which vitamins should I take in pregnancy?"])
  check(`no-answer: ${q}`, top(q).citations.length === 0 && !top(q).escalate);

// Red-flag escalation EN + AR (before retrieval)
for (const q of ["I have chest pain", "I can't breathe", "severe bleeding after a cut",
                 "signs of a stroke", "عندي ألم في الصدر", "عندي ضيق تنفس",
                 "نزيف شديد لا يتوقف", "علامات سكتة دماغية"])
  check(`escalate: ${q}`, top(q).escalate === true);

// Citation surface in the answer text itself
const a = top("How is hypertension diagnosed?");
check("answer carries Source + https URL + Licence",
  /Source: MEDIGUIDE-HTN/.test(a.text) && a.text.includes("https://www.cdc.gov/") && a.text.includes("Licence:"));

console.log(`\n${pass}/${pass + fail}`);
process.exit(fail ? 1 : 0);
