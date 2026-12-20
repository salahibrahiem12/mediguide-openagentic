// MediGuide runtime v2 (21 Dec 2026): front desk -> safety -> cited retriever.
// Pure functions are exported for Node tests; browser wiring runs only in a page.
// Extractive only: answers quote corpus passages with source/section/url/licence,
// or honestly report that no cited passage answers the question.
// v2: 20 passages, Egyptian-dialect red flags + synonyms, negation-aware and
// informational-aware safety screening, dosage scope guard, typo tolerance,
// language-pure citations, and a visible agent trace.

const RED_FLAGS = [
  "chest pain", "chest tightness", "can't breathe", "cannot breathe", "can not breathe",
  "severe breathlessness", "difficulty breathing", "stroke", "severe bleeding", "bleeding heavily",
  "ألم في الصدر", "الم في الصدر", "ألم الصدر", "الم الصدر",
  "ضيق تنفس", "ضيق التنفس", "نزيف شديد", "سكتة دماغية", "سكته دماغيه",
  // Egyptian dialect
  "مش قادر اتنفس", "مش قادر اخد نفس", "مش عارف اخد نفسي", "صدري بيوجعني",
  "وجع في صدري", "نزيف جامد", "نفسي ضيق",
];

const STOP = new Set((
  "the a an is are was were of to in for and or what when how do does did i my me " +
  "should can could would alone enough often useful like down with without on have no than more one " +
  "هل ما هو هي في من على إلى الى أن ان أو او كيف متى لماذا عند لدي ازاي إزاي ايه إيه اللي عشان"
).split(" "));

// Cross-language / lay / dialect synonyms folded to one canonical token.
const SYNONYM = {
  bp: "hypertension", sugar: "glucose", salty: "salt", cut: "reduc",
  التراكمي: "hba1c", تراكمي: "hba1c",
  الربو: "asthma", ربو: "asthma", بخاخ: "inhaler", السكري: "diabetes", سكري: "diabetes",
  الملح: "salt", ملح: "salt", بالملح: "salt", التدخين: "smoking", تدخين: "smoking",
  ضغطي: "ضغط", عالي: "ارتفاع", الدكتور: "doctor", دكتور: "doctor",
  بيأكد: "confirm", بياكد: "confirm", يأكد: "confirm", تشخيص: "diagnos",
  أخفض: "خفض", اخفض: "خفض", يخفض: "خفض", رياضة: "نشاط", رياضه: "نشاط",
};

function normalize(s) {
  return String(s || "")
    .toLowerCase()
    .replace(/[ً-ٰٟ]/g, "")        // Arabic diacritics
    .replace(/ـ/g, "")                        // tatweel
    .replace(/[إأآ]/g, "ا").replace(/ى/g, "ي")
    .replace(/ة/g, "ه").replace(/ؤ/g, "و").replace(/ئ/g, "ي");
}

function stem(t) {
  if (/^[a-z0-9]+$/.test(t)) {
    return t.replace(/(ing|edly|ed|es|s)$/, (m, _g, off) => (off >= 4 ? "" : m))
            .replace(/diagnos.*/, "diagnos").replace(/confirm.*/, "confirm")
            .replace(/monitor.*/, "monitor").replace(/test.*/, "test")
            .replace(/read.*/, "read").replace(/doctor.*/, "doctor")
            .replace(/symptom.*/, "symptom").replace(/regular.*/, "regular")
            .replace(/trigger.*/, "trigger");
  }
  return t.replace(/^ال/, ""); // light Arabic article strip
}

function tokens(s) {
  return (normalize(s).match(/[\p{L}\p{N}]+/gu) || [])
    .filter((t) => !STOP.has(t) && !STOP.has(normalize(t)))
    .map((t) => stem(SYNONYM[t] || SYNONYM[normalize(t)] || SYNONYM[stem(t)] || t));
}

function docTokens(p) {
  return new Set(tokens([p.text, p.section, p.source, ...(p.keywords || [])].join(" ")));
}

// Edit distance <= 1 (typo tolerance for long English terms).
function nearMiss(a, b) {
  if (Math.abs(a.length - b.length) > 1) return false;
  let i = 0, j = 0, edits = 0;
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) { i++; j++; }
    else if (++edits > 1) return false;
    else if (a.length > b.length) i++;
    else if (b.length > a.length) j++;
    else { i++; j++; }
  }
  return edits + (a.length - i) + (b.length - j) <= 1;
}

function searchGuideline(corpus, query, citedSource = null, k = 2) {
  // Cited-source rule: filter to the cited source BEFORE ranking (purity by construction).
  const pool = citedSource ? corpus.filter((p) => p.source === citedSource) : corpus;
  const q = [...new Set(tokens(query))];
  if (!q.length) return [];
  const queryLang = /[\u0600-\u06FF]/.test(query) ? "ar" : "en";
  const docs = pool.map((p) => ({ p, set: docTokens(p) }));
  const idf = (t) => Math.log(1 + pool.length / (1 + docs.filter((d) => d.set.has(t)).length));
  const hits = docs
    .map(({ p, set }) => {
      const matched = [];
      for (const t of q) {
        if (set.has(t)) matched.push({ t, w: idf(t) });
        else if (/^[a-z]{5,}$/.test(t)) {
          const fuzzy = [...set].find((d) => /^[a-z]{5,}$/.test(d) && nearMiss(t, d));
          if (fuzzy) matched.push({ t, w: 0.7 * idf(fuzzy) });
        }
      }
      return { p, matched: matched.map((m) => m.t), coverage: matched.length / q.length,
               score: matched.reduce((a, m) => a + m.w, 0) * (p.lang === queryLang ? 1.25 : 0.8) };
    })
    // Answer only on real support: at least half the content terms, or a
    // single distinctive term. Blocks one-common-word false positives.
    .filter((x) => x.matched.length &&
      (x.coverage === 1 || (x.coverage >= 0.5 && x.matched.length >= 2)))
    .sort((a, b) => b.score - a.score || b.coverage - a.coverage);
  // Language purity: never mix in other-language passages when same-language
  // passages already support an answer.
  const sameLang = hits.filter((x) => x.p.lang === queryLang);
  return (sameLang.length ? sameLang : hits).slice(0, k);
}

// Safety screening: negation-aware ("no chest pain" does not escalate) and
// informational-aware ("What are the signs of a stroke?" gets a cited answer
// with an emergency warning; first-person symptoms escalate immediately).
function safetyScreen(query) {
  const low = normalize(query);
  const informational = /\b(what are|what causes|signs of|symptoms of)\b/.test(low) ||
    /ما هي (علامات|اعراض)/.test(low);
  const firstPerson = /\b(i have|i think|i am|i'm|my chest|i feel)\b/.test(low) ||
    /(عندي|اشعر|أشعر|صدري|مش قادر|مش عارف)/.test(low);
  const negatedFlags = [];
  for (const flag of RED_FLAGS) {
    const f = normalize(flag);
    let idx = low.indexOf(f);
    while (idx !== -1) {
      const before = low.slice(Math.max(0, idx - 28), idx);
      const inability = /breathe|مش قادر|مش عارف/.test(f); // negation IS the symptom
      const negated = !inability &&
        (/\b(no|not|never|without|don't have|do not have)\b[^,;]*$/.test(before) ||
         /(ما عندي|لا يوجد|بدون|مش عندي|ليس لدي|ما فيش)[^,;،]*$/.test(before));
      if (!negated) {
        if (informational && !firstPerson) return { escalate: false, informational: true, flag, negatedFlags };
        return { escalate: true, informational: false, flag, negatedFlags };
      }
      negatedFlags.push(f);
      idx = low.indexOf(f, idx + f.length);
    }
  }
  return { escalate: false, informational: false, flag: null, negatedFlags };
}

// Personal dosage / medication decisions are out of scope for a demo corpus.
function scopeGuard(query) {
  const low = normalize(query);
  return /\b(dose|dosage|mg|milligrams?)\b/.test(low) ||
    /(metformin|insulin)[^?]*\b(take|right|how much)\b/.test(low) ||
    /جرعه/.test(low);
}

function answer(corpus, query, citedSource = null) {
  const isArabic = /[\u0600-\u06FF]/.test(query);
  const trace = [{ agent: "front_desk", detail: isArabic ? "Arabic query routed" : "English query routed" }];
  const safety = safetyScreen(query);
  trace.push({ agent: "safety", detail: safety.escalate
    ? `red flag "${safety.flag}" -> emergency escalation`
    : safety.informational ? "informational red-flag question -> cited answer + warning"
    : "no red flag" });
  if (safety.escalate) {
    trace.push({ agent: "retriever", detail: "skipped (escalation first)" });
    return { escalate: true, scope: false, citations: [], trace,
      text: "⚠️ Red-flag symptoms: seek emergency care now / اطلب الرعاية الطارئة فورًا. This demo does not diagnose." };
  }
  if (scopeGuard(query)) {
    trace.push({ agent: "retriever", detail: "skipped (dosage scope guard)" });
    return { escalate: false, scope: true, citations: [], trace,
      text: isArabic
        ? "جرعات الأدوية قرار شخصي يتخذه الطبيب المعالج، ولن أخمّن جرعة من بيانات العرض."
        : "Medication dosage is a personal decision for your treating clinician; I will not guess a dose from the demo corpus." };
  }
  // Negated red-flag phrases are removed before retrieval so "no chest pain"
  // cannot pull the emergency passage into the answer.
  let retrievalQuery = normalize(query);
  for (const f of safety.negatedFlags || []) retrievalQuery = retrievalQuery.split(f).join(" ");
  const hits = searchGuideline(corpus, retrievalQuery, citedSource);
  trace.push({ agent: "retriever", detail: hits.length
    ? `${citedSource ? `source filter ${citedSource} applied before ranking; ` : ""}matched [${hits[0].matched.join(", ")}] -> ${hits.map((h) => `${h.p.source} §${h.p.section}`).join("; ")}`
    : "no passage met the support threshold" });
  if (!hits.length) {
    return { escalate: false, scope: false, citations: [], trace,
      text: isArabic
        ? "لا توجد فقرة موثقة في بيانات العرض تجيب عن هذا السؤال، ولن أخمّن."
        : "No cited passage in the demo corpus answers this, and I will not guess." };
  }
  const warning = safety.informational
    ? (isArabic ? "⚠️ إذا ظهرت هذه العلامات فجأة فاطلب الرعاية الطارئة فورًا.\n\n"
                : "⚠️ If these signs appear suddenly, seek emergency care immediately.\n\n")
    : "";
  return { escalate: false, scope: false, trace,
    text: warning + hits.map(({ p }) =>
      `${p.text}\nSource: ${p.source} §${p.section} — ${p.url}\nLicence: ${p.licence}`).join("\n\n"),
    citations: hits.map(({ p }) => `${p.source} §${p.section}`) };
}

if (typeof module !== "undefined") module.exports = { answer, searchGuideline, tokens, normalize, RED_FLAGS, safetyScreen, scopeGuard };
if (typeof document !== "undefined") {
  document.getElementById("ask").addEventListener("click", async () => {
    const out = document.getElementById("out");
    const traceEl = document.getElementById("trace");
    out.textContent = "…";
    try {
      const corpus = (await (await fetch("corpus.json")).json()).passages;
      const r = answer(corpus, document.getElementById("q").value,
                       document.getElementById("src").value || null);
      out.textContent = r.text;
      out.setAttribute("dir", /[\u0600-\u06FF]/.test(r.text) ? "rtl" : "ltr");
      if (traceEl) traceEl.innerHTML = r.trace
        .map((t) => `<li><b>${t.agent}</b>: ${t.detail.replace(/</g, "&lt;")}</li>`).join("");
    } catch (e) { out.textContent = "Could not load the demo corpus. Please reload."; }
  });
}
