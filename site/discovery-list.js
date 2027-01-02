(() => {
  'use strict';
  const targets = [...document.querySelectorAll('[data-discovery-list]')];
  if (!targets.length) return;
  fetch('/discovery/manifest.json',{cache:'no-cache'}).then(r => {
    if(!r.ok) throw Error('archive');
    return r.json();
  }).then(items => {
    if(!Array.isArray(items)||!items.length) throw Error('empty');
    const latest = items.filter(x=>x.week===items[0].week);
    if(latest.length!==4||new Set(latest.map(x=>x.domain)).size!==4) throw Error('incomplete');
    for(const container of targets){
      const nodes = latest.map(item => {
        if(!/^\d{4}-w\d{2}-(cpr|gov|uni|ent)\.html$/.test(item.file))throw Error('path');
        const el=document.createElement('article');el.className='discovery-item';
        const meta=document.createElement('p');meta.className='v2-kicker';meta.textContent=item.domain+' · '+item.date;
        const h=document.createElement('h3'),link=document.createElement('a');link.href='/discovery/'+item.file;link.textContent=item.title;h.append(link);
        const names=document.createElement('p');names.textContent=item.names;
        el.append(meta,h,names);return el;
      });
      container.replaceChildren(...nodes);
    }
  }).catch(()=>{for(const target of targets)target.textContent='공개 비교 자료를 확인 중입니다. 보관함에서 확인해 주세요.';});
})();
