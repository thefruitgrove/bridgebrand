const fs=require('fs'),vm=require('vm'),assert=require('node:assert/strict');
const source=fs.readFileSync('site/briefing.js','utf8'), d=JSON.parse(fs.readFileSync('site/data/latest.json','utf8'));
const before=process.env.BRIDGE_BEFORE?fs.readFileSync(process.env.BRIDGE_BEFORE,'utf8'):null;
function build(code,field,rows,picked,reportMode='standard',language='한국어'){
 const nodes=new Map();const node=id=>{if(!nodes.has(id))nodes.set(id,{textContent:'',innerHTML:'',addEventListener(){},classList:{add(){},remove(){},toggle(){},contains(){return false}},style:{},setAttribute(){}});return nodes.get(id)};
 const document={getElementById:node,querySelector:()=>null,querySelectorAll:s=>s==='#publicityBody .publicity-block'?[...node('publicityBody').innerHTML.matchAll(/<h4>(.*?)<\/h4><p>([\s\S]*?)<\/p>/g)].map(m=>({querySelector:q=>({textContent:q==='h4'?m[1]:m[2]})})):[],body:node('body'),documentElement:{}};
 const ctx=vm.createContext({URLSearchParams,location:{search:'?'+new URLSearchParams({field,briefing:reportMode,language})},document,addEventListener(){},fetch:()=>new Promise(()=>{}),console});
 const program=code.replace(/showStage\(1\);\s*\}\)\(\);\s*$/,'globalThis.__qa={run(rows,selected){fieldRows=rows;entities=selected;render();return $("printReportDocument").innerHTML;}};})();');
 vm.runInContext(program,ctx);return [...ctx.__qa.run(rows,picked).matchAll(/<article class="print-sheet [\s\S]*?<\/article>/g)].map(m=>m[0]);
}
const paragraph=p=>[...p.matchAll(/<p(?:\s[^>]*)?>([\s\S]*?)<\/p>/g)].map(m=>m[1].replace(/<[^>]*>/g,'').trim()).filter(Boolean);
const ending=t=>t.replace(/[.!?]+$/,'').split(/\s+/).at(-1);
let total=0, duplicates=0, oldConnectors=0,newConnectors=0;
for(const field of ['CPR','GOV','UNI','ENT']){
 const rows=d.rankings.filter(x=>x.domain===field&&x.ranking_type==='T100');
 const samples=[0,10,25,50,75,95].filter(i=>i+2<rows.length).map(i=>rows.slice(i,i+3));
 if(field==='ENT'&&rows[0]?.as_of_date==='2027-01-01')samples.push(['STAR-050','STAR-061','STAR-073'].map(id=>rows.find(x=>x.external_id===id)));
 for(const picked of samples){
  assert(picked.every(Boolean));const input=structuredClone(picked),pages=build(source,field,rows,picked);assert.equal(pages.length,33);assert.deepEqual(picked,input);
  for(let i=0;i<pages.length;i++){
   const pars=paragraph(pages[i]);for(let j=1;j<pars.length;j++){const x=ending(pars[j-1]),y=ending(pars[j]);if(x===y&&/[다]$/.test(x)){duplicates++;console.log('duplicate terminal word',field,picked[0].name,i+1,x);}}
   newConnectors+=(pages[i].match(/따라서/g)||[]).length;
  }
  const radar=pages[28];assert.equal(pages.filter(p=>p.includes('class="print-six-axis-radar"')).length,1);
  const validAxes='BRIDGE'.split('').filter(x=>['observed','maintained'].includes(picked[0].axis_status[x])&&Number.isFinite(Number(picked[0].axis_scores[x]))&&picked[0].axis_scores[x]!==null);
  assert.equal((radar.match(/data-radar-axis="/g)||[]).length,validAxes.length);
  assert.equal(radar.includes('data-radar-profile="complete"'),validAxes.length===6);
  assert(!/NaN|undefined/.test(radar),'radar invalid geometry');
  if(before){
   const prev=build(before,field,rows,picked);
   for(let i=0;i<33;i++){
    const headings=p=>[...p.matchAll(/<span class="print-sheet-kicker">[\s\S]*?<\/span>|<h[12]>[\s\S]*?<\/h[12]>/g)].map(m=>m[0]);
    assert.deepEqual(headings(pages[i]),headings(prev[i]));
    const tables=p=>[...p.matchAll(/<table[\s\S]*?<\/table>/g)].map(m=>m[0]);
    assert.deepEqual(tables(pages[i]),tables(prev[i]));
    oldConnectors+=(prev[i].match(/따라서/g)||[]).length;
   }
  }
  total++;
 }
}
assert.equal(duplicates,0,'adjacent repeat');
console.log('PASS',total,'reports × 33 pages; zero identical adjacent terminal words; therefore before/after',oldConnectors,newConnectors);
