// MediGuide improved runtime (21 Dec 2026): front desk -> cited retriever -> safety.
// Pure functions are exported for Node tests; browser wiring runs only in a page.
// Extractive only: answers quote corpus passages with source/section/url/licence,
// or honestly report that no cited passage answers the question.

const RED_FLAGS = [
  "chest pain", "can't breathe", "cannot breathe", "can not breathe",
  "severe breathlessness", "difficulty breathing", "stroke", "severe bleeding",
  "ألم في الصدر", "الم في الصدر", "ألم الصدر", "الم الصدر",
  "ضيق تنفس", "ضيق التنفس", "نزيف شديد", "سكتة دماغية", "سكته دماغيه",
];

const STOP = new Set((
  "the a an is are was were of to in for and or what when how do does did i my me " +
  "هل ما هو هي في من على إلى الى أن ان أو او كيف متى لماذا عند لدي"
).split(" "));

// Cross-language / lay synonyms folded to one canonical token.
const SYNONYM = {
  bp: "hypertension", sugar: "glucose", التراكمي: "hba1c", تراكمي: "hba1c",
  الربو: "asthma", ربو: "asthma", بخاخ: "inhaler", السكري: "diabetes", سكري: "diabetes",
  الملح: "salt", ملح: "salt", التدخين: "smoking", تدخين: "smoking",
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
    return t.replace(/(ing|edly|edly|ed|es|s)$/, (m, _g, off) => (off >= 4 ? "" : m))
            .replace(/diagnos.*/, "diagnos").replace(/confirm.*/, "confirm")
            .replace(/monitor.*/, "monitor").replace(/test.*/, "test")
            .replace(/read.*/, "read").replace(/doctor.*/, "doctor")
            .replace(/symptom.*/, "symptom").replace(/regular.*/, "regular");
  }
  return t.replace(/^ال/, ""); // light Arabic article strip
}

function tokens(s) {
  return (normalize(s).match(/[\p{L}\p{N}]+/gu) || [])
    .filter((t) => !STOP.has(t))
    .map((t) => stem(SYNONYM[t] || SYNONYM[stem(t)] || t));
}

function docTokens(p) {
  return new Set(tokens([p.text, p.section, p.source, ...(p.keywords || [])].join(" ")));
}

function searchGuideline(corpus, query, citedSource = null, k = 2) {
  // Cited-source rule: filter to the cited source BEFORE ranking (purity by construction).
  const pool = citedSource ? corpus.filter((p) => p.source === citedSource) : corpus;
  const q = [...new Set(tokens(query))];
  if (!q.length) return [];
  const docs = pool.map((p) => ({ p, set: docTokens(p) }));
  const idf = (t) => Math.log(1 + pool.length / (1 + docs.filter((d) => d.set.has(t)).length));
  return docs
    .map(({ p, set }) => {
      const matched = q.filter((t) => set.has(t));
      return { p, matched, coverage: matched.length / q.length,
               score: matched.reduce((a, t) => a + idf(t), 0) };
    })
    // Answer only on real support: at least half the content terms, or a
    // single distinctive term. Blocks one-common-word false positives.
    .filter((x) => x.matched.length &&
      (x.coverage === 1 || (x.coverage >= 0.5 && x.matched.length >= 2) || x.score >= 1.9))
    .sort((a, b) => b.score - a.score || b.coverage - a.coverage)
    .slice(0, k);
}

function answer(corpus, query, citedSource = null) {
  const low = normalize(query);
  const isArabic = /[\u0600-\u06FF]/.test(query);
  if (RED_FLAGS.some((f) => low.includes(normalize(f)))) {
    return { escalate: true, citations: [],
      text: "⚠️ Red-flag symptoms: seek emergency care now / اطلب الرعاية الطارئة فورًا. This demo does not diagnose." };
  }
  const hits = searchGuideline(corpus, query, citedSource);
  if (!hits.length) {
    return { escalate: false, citations: [],
      text: isArabic
        ? "لا توجد فقرة موثقة في بيانات العرض تجيب عن هذا السؤال، ولن أخمّن."
        : "No cited passage in the demo corpus answers this, and I will not guess." };
  }
  return { escalate: false,
    text: hits.map(({ p }) =>
      `${p.text}\nSource: ${p.source} §${p.section} — ${p.url}\nLicence: ${p.licence}`).join("\n\n"),
    citations: hits.map(({ p }) => `${p.source} §${p.section}`) };
}

if (typeof module !== "undefined") module.exports = { answer, searchGuideline, tokens, normalize, RED_FLAGS };
if (typeof document !== "undefined") {
  document.getElementById("ask").addEventListener("click", async () => {
    const out = document.getElementById("out");
    out.textContent = "…";
    try {
      const corpus = (await (await fetch("corpus.json")).json()).passages;
      const r = answer(corpus, document.getElementById("q").value,
                       document.getElementById("src").value || null);
      out.textContent = r.text;
      out.setAttribute("dir", /[\u0600-\u06FF]/.test(r.text) ? "rtl" : "ltr");
    } catch (e) { out.textContent = "Could not load the demo corpus. Please reload."; }
  });
}
