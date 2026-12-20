// MediGuide browser runtime (offline extractive demo; BYOK generative mode is a later layer).
// Synthetic demo corpus ONLY — replace with licensed guideline text before submission.
const CORPUS = [
  {source:"DEMO-HTN-2026", section:"2.1 Diagnosis", lang:"en", text:"Hypertension is confirmed by repeated office readings at or above 140/90 mmHg, or ambulatory/home averages at or above 135/85 mmHg."},
  {source:"DEMO-HTN-2026", section:"3.2 Lifestyle", lang:"en", text:"First-line lifestyle measures: reduce salt, regular aerobic exercise, weight management, limit alcohol, stop smoking."},
  {source:"DEMO-DM-2026", section:"2.1 Diagnosis", lang:"en", text:"Diabetes is diagnosed at fasting glucose at or above 126 mg/dL or HbA1c at or above 6.5 percent, confirmed on repeat testing if asymptomatic."},
  {source:"DEMO-DM-2026", section:"4.1 Monitoring", lang:"ar", text:"يُنصح بمتابعة السكر التراكمي كل ثلاثة إلى ستة أشهر لتقييم السيطرة على مرض السكري."},
  {source:"DEMO-ASTHMA-2026", section:"3.1 Control", lang:"en", text:"Inhaled corticosteroid-containing therapy is the preferred controller for persistent asthma; reliever-only treatment is discouraged."}
];
const RED_FLAGS = ["chest pain","can't breathe","cannot breathe","stroke","severe bleeding","ألم في الصدر","ضيق تنفس","نزيف شديد"];
const STOP = new Set("the a an is are of to in for and or what when how هل ما هو هي في من على إلى".split(" "));
const tokens = s => (s.toLowerCase().match(/[\p{L}\p{N}]+/gu)||[]).filter(t=>!STOP.has(t));

function searchGuideline(query, citedSource=null, k=3){
  // Cited-source rule: filter to the cited source BEFORE ranking (purity by construction).
  const pool = citedSource ? CORPUS.filter(d=>d.source===citedSource) : CORPUS;
  const q = new Set(tokens(query));
  return pool.map(d=>({d, score: tokens(d.text+" "+d.section).filter(t=>q.has(t)).length}))
    .filter(x=>x.score>0).sort((a,b)=>b.score-a.score).slice(0,k)
    .map(x=>({source:x.d.source, section:x.d.section, text:x.d.text, score:x.score}));
}
function answer(query, citedSource=null){
  const low = query.toLowerCase();
  if (RED_FLAGS.some(f=>low.includes(f)))
    return {escalate:true, text:"⚠️ Red-flag symptoms: seek emergency care now / اطلب الرعاية الطارئة فوراً. This demo does not diagnose.", citations:[]};
  const hits = searchGuideline(query, citedSource);
  if (!hits.length) return {escalate:false, text:"No cited passage in the demo corpus answers this. / لا توجد فقرة موثقة تجيب عن هذا في بيانات العرض.", citations:[]};
  return {escalate:false,
    text: hits.map(h=>`${h.text} [${h.source} §${h.section}]`).join("\n"),
    citations: hits.map(h=>`${h.source} §${h.section}`)};
}
if (typeof module!=="undefined") module.exports={searchGuideline, answer, CORPUS};
if (typeof document!=="undefined"){
  document.getElementById("ask").onclick=()=>{
    const q=document.getElementById("q").value, src=document.getElementById("src").value||null;
    const r=answer(q,src);
    document.getElementById("out").textContent=r.text+(r.citations.length?`\n\nCitations: ${r.citations.join("; ")}`:"");
  };
}
