# MediGuide — Open Agentic Web (improved build, 21 Dec 2026)

Arabic/English cited clinical-guideline agent network running entirely in the
browser: front desk → cited retriever → safety/red-flag escalation (screened
before retrieval). Every answer quotes a corpus passage with source, section,
verification URL and licence — or honestly says no cited passage answers it.

- Corpus: 12 original educational passages (6 EN + 6 AR, paired by topic:
  hypertension, diabetes, asthma, emergency red flags), each citing a public
  CDC page for verification. No copyrighted guideline text reproduced.
  Demo only, not medical advice.
- Retrieval: cited-source filter applied **before** ranking (citation purity
  by construction), Arabic normalisation (diacritics, ة/ه, ي/ى, article strip),
  English stemming, lay synonyms (BP, sugar, التراكمي→HbA1c), IDF-weighted
  scoring with a support threshold so one common word cannot force an answer.
- Safety: 16 English/Arabic red-flag phrases escalate to emergency care
  before any retrieval answer.
- Tests: `node test_eval.js` → **29/29** (corpus/citation shape, EN+AR
  supported and paraphrase queries, source-filter purity, honest no-answer
  on out-of-corpus questions, red-flag escalation EN+AR, citation surface).
- Manifest sample queries are all answerable from the corpus (or escalate).

Live demo (previous build): https://salahibrahiem12.github.io/mediguide-openagentic/
