# MediGuide — Open Agentic Web (v2, 21 Dec 2026)

Arabic/English cited clinical-guideline agent network running entirely in the
browser: front desk → safety/red-flag escalation → cited retriever, with a
visible agent trace for every answer. Every answer quotes a corpus passage
with source, section, verification URL and licence — or honestly says no
cited passage answers it.

- Corpus: 20 original educational passages (10 EN + 10 AR, paired by topic:
  hypertension incl. home monitoring, diabetes incl. food/activity, asthma
  incl. triggers, emergency red flags incl. stroke signs), each citing a
  public CDC page for verification. No copyrighted guideline text reproduced.
  Demo only, not medical advice.
- Retrieval: cited-source filter applied **before** ranking (citation purity
  by construction), Arabic normalisation (diacritics, ة/ه, ي/ى, article strip),
  English stemming, lay + Egyptian-dialect synonyms (BP, sugar, التراكمي→HbA1c,
  ضغطي, بالملح), typo tolerance (edit distance 1 on long English terms),
  IDF-weighted scoring with a support threshold so one common word cannot
  force an answer, and language-pure citations (an Arabic question never
  returns English passages when Arabic ones support the answer).
- Safety: 26 English/Arabic/Egyptian-dialect red-flag phrases (incl.
  مش قادر أتنفس, صدري بيوجعني) escalate to emergency care before retrieval.
  Screening is negation-aware ("no chest pain" answers the real question)
  and informational-aware ("What are the signs of a stroke?" gets a cited
  answer with an emergency warning). Personal medication dosage is out of
  scope: refused with a clinician redirect.
- Tests: `node test_eval.js` → **60/60** (v1 scored 34/60 on the same suite;
  v1's own suite was 29/29). Coverage: corpus/citation shape, EN+AR+dialect
  supported and paraphrase queries, typo queries, source-filter and language
  purity, honest no-answer, dosage scope refusal, red-flag escalation
  EN+AR+dialect, negation, informational questions, citation surface, trace.
- Manifest sample queries are all answerable from the corpus (or escalate).

Live demo: https://salahibrahiem12.github.io/mediguide-openagentic/
