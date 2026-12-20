// MediGuide offline extractive runtime: front desk -> cited retriever -> safety.
const RED=['chest pain','severe breathlessness','stroke','severe bleeding','ألم في الصدر','ضيق تنفس شديد'];
async function ask(){
 const q=document.getElementById('q').value.trim(), src=document.getElementById('src').value, out=document.getElementById('out');
 if(RED.some(r=>q.toLowerCase().includes(r))){out.textContent='⚠️ Red flag: seek emergency care immediately. This demo is not medical advice.';return;}
 const corpus=await (await fetch('corpus.json')).json();
 const terms=q.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(w=>w.length>2);
 let best=null,bestScore=0;
 for(const p of corpus.passages){ if(src&&p.source!==src) continue;
  const text=(p.text+' '+p.section).toLowerCase(); let s=0;
  for(const t of terms) if(text.includes(t)) s++;
  if(s>bestScore){bestScore=s;best=p;} }
 out.textContent=best&&bestScore>0?`${best.text}\n\nSource: ${best.source} §${best.section} — ${best.url}\nLicence: ${best.licence}`:'No cited passage found in the demo corpus. I will not guess.';
}
document.getElementById('ask').addEventListener('click',ask);
