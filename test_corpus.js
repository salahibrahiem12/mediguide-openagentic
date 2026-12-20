const c=require('./corpus.json');let p=0,f=0;const t=(n,ok)=>{ok?p++:f++;console.log((ok?'PASS':'FAIL'),n)};
t('>=6 passages',c.passages.length>=6);
t('all have source/section/url/licence',c.passages.every(x=>x.source&&x.section&&x.url.startsWith('https://')&&x.licence));
t('AR+EN present',c.passages.some(x=>x.lang==='ar')&&c.passages.some(x=>x.lang==='en'));
t('no DEMO synthetic source',!c.passages.some(x=>x.source.includes('DEMO')));
t('licence note present',c.license_note.length>50);
console.log(`${p}/${p+f}`);process.exit(f?1:0)
