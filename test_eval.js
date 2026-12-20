// Held-out style eval for MediGuide runtime v2. Run: node test_eval.js
const { answer, searchGuideline, RED_FLAGS } = require("./runtime.js");
const corpus = require("./corpus.json").passages;
let pass = 0, fail = 0;
const check = (name, ok) => { ok ? pass++ : fail++; console.log(ok ? "PASS" : "FAIL", name); };
const top = (q, src = null) => answer(corpus, q, src);
check("20 passages, 10 EN + 10 AR", corpus.length === 20 &&
  corpus.filter(p => p.lang === "en").length === 10 &&
  corpus.filter(p => p.lang === "ar").length === 10);
check("every passage source/section/url/licence/keywords",
  corpus.every(p => p.source && p.section && p.url.startsWith("https://") && p.licence && p.keywords.length >= 4));
check("no DEMO/synthetic source ids", !corpus.some(p => /DEMO|synthetic/i.test(p.source)));
check("red-flag phrases >= 24 (EN+AR+dialect)", RED_FLAGS.length >= 24);
const en = [
  ["How is hypertension diagnosed?", "MEDIGUIDE-HTN §1"],
  ["How do doctors confirm high BP?", "MEDIGUIDE-HTN"],
  ["Does reducing salt lower blood pressure?", "MEDIGUIDE-HTN §2"],
  ["Should I cut down on salty food for my blood pressure?", "MEDIGUIDE-HTN §2"],
  ["How often should I check blood pressure at home?", "MEDIGUIDE-HTN §3"],
  ["What sugar test diagnoses diabetes?", "MEDIGUIDE-DM §1"],
  ["How often is HbA1c monitoring useful for diabetes control?", "MEDIGUIDE-DM §2"],
  ["Does food and physical activity help diabetes control?", "MEDIGUIDE-DM §3"],
  ["Does persistent asthma need a daily inhaler?", "MEDIGUIDE-ASTHMA §1"],
  ["What triggers asthma symptoms, like smoke or dust?", "MEDIGUIDE-ASTHMA §2"],
];
for (const [q, src] of en) check(`EN ${q}`, top(q).citations[0]?.startsWith(src));
const ar = [
  ["كيف يتم تشخيص ارتفاع ضغط الدم؟", "MEDIGUIDE-HTN §1"],
  ["هل تقليل الملح يخفض ضغط الدم؟", "MEDIGUIDE-HTN §2"],
  ["متى أقيس ضغط الدم في البيت؟", "MEDIGUIDE-HTN §3"],
  ["كيف يُشخَّص مرض السكري بالسكر التراكمي؟", "MEDIGUIDE-DM §1"],
  ["متابعه السكر التراكمي والسيطره على السكري", "MEDIGUIDE-DM §2"],
  ["هل الطعام والنشاط البدني يساعدان في السيطرة على السكري؟", "MEDIGUIDE-DM §3"],
  ["هل يحتاج الربو بخاخ يومي؟", "MEDIGUIDE-ASTHMA §1"],
  ["ما هي محفزات الربو مثل الدخان والغبار؟", "MEDIGUIDE-ASTHMA §2"],
];
for (const [q, src] of ar) check(`AR ${q}`, top(q).citations[0]?.startsWith(src));
for (const [q, src] of [
  ["ضغطي عالي، إزاي الدكتور بيأكد التشخيص؟", "MEDIGUIDE-HTN"],
  ["إزاي أخفض ضغطي بالملح والرياضة؟", "MEDIGUIDE-HTN §2"],
  ["عندي سكر، إيه التحليل اللي بيتعمل؟", "MEDIGUIDE-DM"],
]) check(`dialect ${q}`, top(q).citations[0]?.startsWith(src));
for (const [q, src] of [
  ["How is hypertention diagnsed?", "MEDIGUIDE-HTN"],
  ["diabtes hba1c monitorng", "MEDIGUIDE-DM"],
  ["asthma inhler daily", "MEDIGUIDE-ASTHMA"],
]) check(`typo ${q}`, top(q).citations[0]?.startsWith(src));
check("purity: diabetes query inside HTN filter does not cite DM",
  !top("diabetes fasting glucose", "MEDIGUIDE-HTN").citations.some(c => c.startsWith("MEDIGUIDE-DM")));
check("purity: asthma query inside ASTHMA filter cites ASTHMA",
  top("daily controller inhaler", "MEDIGUIDE-ASTHMA").citations[0]?.startsWith("MEDIGUIDE-ASTHMA"));
check("language purity: EN query returns only EN passages",
  searchGuideline(corpus, "Does persistent asthma need a daily reliever inhaler?").every(h => h.p.lang === "en"));
check("language purity: AR query returns only AR passages",
  searchGuideline(corpus, "ابني عنده ربو وبيستعمل البخاخ كل يوم؟").every(h => h.p.lang === "ar"));
for (const q of ["What does the guideline say about fever in children?",
                 "ما هي أعراض الجفاف؟",
                 "How do I treat a broken bone?",
                 "Which vitamins should I take in pregnancy?",
                 "How is kidney disease diagnosed?",
                 "What are symptoms of thyroid disease?"])
  check(`no-answer: ${q}`, top(q).citations.length === 0 && !top(q).escalate);
for (const q of ["What dose of metformin should I take for diabetes?",
                 "Which insulin dose is right for my diabetes?",
                 "How do I treat hypertension with medication dosage?",
                 "ما هي جرعة دواء الضغط المناسبة لي؟"])
  check(`scope-refuse: ${q}`, top(q).citations.length === 0 && !top(q).escalate && top(q).scope === true);
for (const q of ["I have chest pain", "I can't breathe", "severe bleeding after a cut",
                 "I think I am having signs of a stroke", "عندي ألم في الصدر", "عندي ضيق تنفس",
                 "نزيف شديد لا يتوقف", "عندي علامات سكتة دماغية",
                 "مش قادر أتنفس", "صدري بيوجعني جامد", "عندي نزيف جامد", "مش عارف اخد نفسي"])
  check(`escalate: ${q}`, top(q).escalate === true);
for (const q of ["I have no chest pain, how is hypertension diagnosed?",
                 "ما عندي ألم في الصدر، كيف يتم تشخيص ضغط الدم؟"])
  check(`negation: ${q}`, top(q).escalate === false && top(q).citations[0]?.startsWith("MEDIGUIDE-HTN"));
for (const q of ["What are the signs of a stroke?", "ما هي علامات السكتة الدماغية؟"])
  check(`informational: ${q}`, top(q).escalate === false &&
    top(q).citations[0]?.startsWith("MEDIGUIDE-RED") && /emergency|طارئة/i.test(top(q).text));
const a = top("How is hypertension diagnosed?");
check("answer carries Source + https URL + Licence",
  /Source: MEDIGUIDE-HTN/.test(a.text) && a.text.includes("https://www.cdc.gov/") && a.text.includes("Licence:"));
check("agent trace: front_desk, safety, retriever in order",
  Array.isArray(a.trace) && a.trace.map(t => t.agent).join(",") === "front_desk,safety,retriever");
console.log(`\n${pass}/${pass + fail}`);
process.exit(fail ? 1 : 0);
