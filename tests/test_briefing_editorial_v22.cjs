const fs = require('node:fs');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const data = JSON.parse(fs.readFileSync('site/data/latest.json','utf8'));
const original = process.env.BRIDGE_BEFORE || null;
const js = fs.readFileSync('site/briefing.js','utf8');
function build(source, field, chosen, mode='standard', language='한국어') {
  const nodes = new Map();
  const node = id => {
    if (!nodes.has(id)) nodes.set(id, {textContent:'TEST',innerHTML:'',addEventListener(){},classList:{add(){},remove(){},toggle(){}}});
    return nodes.get(id);
  };
  const context = vm.createContext({URLSearchParams, location:{search:'?'+new URLSearchParams({field,briefing:mode,language})},document:{getElementById:node,querySelector:()=>null,querySelectorAll:()=>[]},addEventListener(){},fetch:()=>new Promise(()=>{}),console});
  const injected=source.replace(/showStage\(1\);\s*\}\)\(\);\s*$/, 'globalThis.__qa={run(rows, selected){fieldRows=rows;entities=selected;rankStory=Array(30).fill("검증용 기존 설명");activityStory=Array(30).fill("검증용 기존 설명");fieldPulseStory=Array(30).fill("검증용 기존 설명");buildPrintReport();return $("printReportDocument").innerHTML;}};})();');
  assert.notEqual(injected,source,'test hook could not be injected');
  vm.runInContext(injected,context);
  const rows=data.rankings.filter(x=>x.domain===field && x.ranking_type==='T100');
  const html=context.__qa.run(rows,chosen);
  return [...html.matchAll(/<article class="print-sheet [\s\S]*?<\/article>/g)].map(m=>m[0]);
}
const fields=['CPR','GOV','UNI','ENT'];
for(const field of fields){
  const rows=data.rankings.filter(x=>x.domain===field&&x.ranking_type==='T100');
  const sample=field==='ENT' && rows[0]?.as_of_date==='2027-01-01';
  const chosen=sample ? ['STAR-050','STAR-061','STAR-073'].map(id=>rows.find(x=>x.external_id===id)) : rows.slice(0,3);
  assert(chosen.every(Boolean));
  const before=structuredClone(chosen), pages=build(js,field,chosen);
  assert.equal(pages.length,33,field);
  assert.deepEqual(chosen,before,'data altered');
  for (const page of pages) assert(!/(?:undefined|NaN)점|undefined입니다|undefined·|NaN P/.test(page),field);
  for(const n of [14,15,17,19]) assert((pages[n-1].match(/<p>/g)||[]).length>=4,field+' page '+n);
  if(sample){
    assert(pages[13].includes('반응 — 공중의 실제 응답'));
    assert(pages[13].includes('정체성 — 무엇으로 기억되는지'));
    assert(pages[13].includes('종합지수와 강약 비교에도 포함하지 않습니다'));
    assert(!/반응(?:은)? 50\.0점|정체성(?:은)? 50\.0점/.test(pages[13]));
    assert(pages[14].includes('36.0점')&&pages[14].includes('26.1점'));
  }
  if(original){
    const prev=build(fs.readFileSync(original,'utf8'),field,chosen);
    assert.equal(prev.length,pages.length);
    for(let n=0;n<pages.length;n++){
      const headers=s=>s.match(/<header class="print-sheet-header">[\s\S]*?<\/header>/)?.[0];
      assert.equal(headers(pages[n]),headers(prev[n]),field+' page header '+(n+1));
      const headings=s=>[...s.matchAll(/<span class="print-sheet-kicker">[\s\S]*?<\/span>|<h[12]>[\s\S]*?<\/h[12]>/g)].map(m=>m[0]);
      const tables=s=>[...s.matchAll(/<table[\s\S]*?<\/table>/g)].map(m=>m[0]);
      assert.deepEqual(headings(pages[n]),headings(prev[n]),field+' page title '+(n+1));
      assert.deepEqual(tables(pages[n]),tables(prev[n]),field+' tables '+(n+1));
    }
    for(const n of [14,15,17,19]) console.log(field,'p'+n,'HTML chars',prev[n-1].length,'→',pages[n-1].length);
  }
  assert.equal(build(js,field,chosen,'basic').length,18);
  assert.equal(build(js,field,chosen,'standard','영어').length,29);
  console.log('PASS',field,'STANDARD 33 / BASIC 18 / English STANDARD 29');
}
