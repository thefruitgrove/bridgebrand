(function(){
'use strict';
var cfg=window.BRIDGE_PUBLICITY_CONFIG||{},articles=[],fallback=false;
function esc(v){return String(v==null?'':v).replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c];});}
function day(d){return new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Seoul',year:'numeric',month:'2-digit',day:'2-digit'}).format(d);}
function week(d){var x=new Date(Date.UTC(d.getUTCFullYear(),d.getUTCMonth(),d.getUTCDate()));x.setUTCDate(x.getUTCDate()+3-(x.getUTCDay()+6)%7);var y=x.getUTCFullYear(),f=new Date(Date.UTC(y,0,4));return y+'-W'+String(1+Math.round((x-f)/604800000)).padStart(2,'0');}
function monday(w){var p=w.split('-W'),d=new Date(Date.UTC(Number(p[0]),0,4));d.setUTCDate(d.getUTCDate()-(d.getUTCDay()+6)%7+(Number(p[1])-1)*7);return d;}
function label(a){return 'WEEK '+Number(a.issue_week.split('W')[1])+' — '+(a.slot==='OVERALL'?'OVERALL ANALYSIS':a.slot+' '+a.domain)+' PUBLICITY';}
function dateText(value){return new Date(value).toLocaleString('ko-KR',{timeZone:'Asia/Seoul',month:'long',day:'numeric',hour:'2-digit',minute:'2-digit',hour12:false});}
function weekSlots(){var slots=[];['WED','FRI'].forEach(function(s){['CPR','GOV','UNI','ENT'].forEach(function(d){slots.push({slot:s,domain:d});});});slots.push({slot:'OVERALL',domain:'ALL'});return slots;}
function articleFor(w,s){return articles.find(function(x){return x.issue_week===w&&x.slot===s.slot&&x.domain===s.domain&&!x.is_example;})||articles.find(function(x){return x.issue_week===w&&x.slot===s.slot&&x.domain===s.domain&&x.is_example;});}
function issueRows(w){var now=new Date(),start=monday(w);return weekSlots().map(function(s,i){
 var a=articleFor(w,s),release=new Date(start);release.setUTCDate(start.getUTCDate()+(s.slot==='WED'?2:s.slot==='FRI'?4:7));var due=release.toISOString().slice(0,10)+'T12:00:00+09:00';
 var placeholder=new Date(due)<new Date('2026-10-16T00:00:00+09:00')?'정식 발행 전 회차':new Date(due)>now?'발행 예정':'발행 확인 중',identity={issue_week:w,slot:s.slot,domain:s.domain};
 return '<'+(a?'a href="publicity-article.html?id='+encodeURIComponent(a.id)+'"':'div')+' class="pub-row'+(a?'':' pending')+'"><span class="pub-no">'+String(i+1).padStart(2,'0')+'</span><div><span class="pub-row-label">'+esc(label(identity))+'</span><span class="pub-row-title">'+esc(a?a.payload.title:placeholder)+(a&&a.is_example?'<span class="pub-example">SAMPLE</span>':'')+'</span></div><div class="pub-row-meta">'+esc(a&&a.is_example?'10월 14일 자료 · 예시':dateText(a?a.scheduled_at:due))+'<br>'+(a?'READ THE SIGNAL →':'SEOUL · KST')+'</div></'+(a?'a':'div')+'>';
 }).join('');}
function expandedIssue(w,archive){return '<section class="pub-issue'+(archive?' pub-issue-archive-detail':' pub-issue-current')+'"><div class="pub-week"><h3>WEEK '+Number(w.split('W')[1])+'</h3><span>'+w.split('-')[0]+' · 9 EDITIONS</span></div>'+issueRows(w)+'</section>';}
function issueList(){
  var now=new Date(),kst=new Date(day(now)+'T00:00:00Z');if(kst.getUTCDay()===1)kst.setUTCDate(kst.getUTCDate()-1);
  var weeks=Array.from(new Set(articles.map(function(a){return a.issue_week;}).concat([week(kst)]))).sort().reverse();
  var current=weeks[0],past=weeks.slice(1),selected=new URLSearchParams(location.search).get('week');if(past.indexOf(selected)<0)selected='';
  var cards=past.map(function(w){var rows=articles.filter(function(a){return a.issue_week===w&&!a.is_example;}),sample=articles.filter(function(a){return a.issue_week===w&&a.is_example;}),count=rows.length||sample.length,lead=(rows[0]||sample[0]||{}).payload||{};return '<button type="button" class="pub-archive-card'+(selected===w?' active':'')+'" data-week="'+esc(w)+'"><span>ARCHIVE · '+esc(w.split('-')[0])+'</span><b>WEEK '+Number(w.split('W')[1])+' PUBLICITY</b><em>'+count+' / 9 EDITIONS</em><p>'+esc(lead.title||'네 영역의 관측과 한 주의 해석을 모았습니다.')+'</p><i>OPEN THE WEEK →</i></button>';}).join('');
  document.getElementById('pubIssues').innerHTML=expandedIssue(current,false)+(past.length?'<section class="pub-archive"><div class="pub-archive-head"><span>PAST WEEKLY EDITIONS</span><p>지난 주차의 분석을 최근 순서로 모았습니다.</p></div><div class="pub-archive-grid">'+cards+'</div><div id="pubArchiveDetail">'+(selected?expandedIssue(selected,true):'')+'</div></section>':'');
  document.querySelectorAll('.pub-archive-card').forEach(function(card){card.addEventListener('click',function(){var w=card.dataset.week,u=new URL(location.href);u.searchParams.set('week',w);history.replaceState({},'',u);document.querySelectorAll('.pub-archive-card').forEach(function(x){x.classList.toggle('active',x===card);});document.getElementById('pubArchiveDetail').innerHTML=expandedIssue(w,true);document.getElementById('pubArchiveDetail').scrollIntoView({behavior:'smooth',block:'start'});});});
}
function radar(profile){
 var names=['B','R','I','D','G','E'],angles=names.map(function(_,i){return (-90+i*60)*Math.PI/180;}),cx=135,cy=130,r=88;
 function points(vals){return vals.map(function(v,i){return [cx+Math.cos(angles[i])*r*v/100,cy+Math.sin(angles[i])*r*v/100];});}
 var pts=points(names.map(function(a){return Number(profile.axes[a])||0;}));
 var svg=[33,66,100].map(function(v){return '<polygon points="'+points(names.map(function(){return v;})).map(function(p){return p.join(',');}).join(' ')+'" fill="none" stroke="#d6d0c0"/>';}).join('');
 svg+='<polygon points="'+pts.map(function(p){return p.join(',');}).join(' ')+'" fill="#ad8d551b" stroke="none"/>';
 pts.forEach(function(p,i){var n=(i+1)%6,ref=profile.states[names[i]]==='reference'||profile.states[names[n]]==='reference';svg+='<line x1="'+p[0]+'" y1="'+p[1]+'" x2="'+pts[n][0]+'" y2="'+pts[n][1]+'" stroke="'+(ref?'#a2a4a0':'#a0824a')+'" stroke-width="2"'+(ref?' stroke-dasharray="4,4"':'')+'/>';});
 names.forEach(function(a,i){svg+='<text x="'+(cx+Math.cos(angles[i])*(r+20))+'" y="'+(cy+Math.sin(angles[i])*(r+20))+'" text-anchor="middle" dominant-baseline="middle" font-size="10" fill="#6e6b61">'+a+' '+esc(profile.axes[a])+'</text>';});
 return '<div class="pub-profile"><b>'+esc(profile.name)+'</b><svg viewBox="0 0 270 260" role="img" aria-label="'+esc(profile.name)+' 여섯 축 프로필">'+svg+'</svg><p>실선: 관측·유지 / 점선: 참조<br>참조값은 대상 평가가 아닙니다.</p></div>';
}
function relationshipDiagram(diagram){
 if(!diagram||!Array.isArray(diagram.items)||!diagram.items.length)return '';
 return '<figure class="pub-relationship-diagram" aria-label="'+esc(diagram.title||'관계 구조 다이어그램')+'"><figcaption>'+esc(diagram.title||'관계 구조 다이어그램')+'</figcaption><div class="pub-diagram-items">'+diagram.items.map(function(item){
   var value=Math.max(0,Math.min(100,Number(item.value)||0));
   return '<div class="pub-diagram-item"><div class="pub-diagram-meta"><b>'+esc(item.axis)+' · '+esc(item.label)+'</b><span>'+value.toFixed(1)+'</span></div><div class="pub-diagram-track"><i style="width:'+value+'%"></i></div><small>'+esc(item.state==='observed'?'직접 관측':item.state==='maintained'?'유지 근거':'확인 상태')+'</small></div>';
 }).join('')+'</div><p>막대는 기사에서 해석 가능한 축만 표시합니다. 축의 길이는 서로 다른 분야의 절대 우열을 뜻하지 않습니다.</p></figure>';
}
/* Copy published PUBLICITY content without altering the underlying article payload. */
function copyText(a){
 var p=a.payload||{},overall=a.domain==='ALL',rows=p.table||[];
 var heads=overall?['영역','공개 대상','관측일 수']:['일별 순위','대상','Daily','Weekly*','당주 활동 P','신뢰'];
 var keys=overall?['domain','eligible','observation_days']:['rank','name','daily','weekly','activity','trust'];
 var url=new URL('publicity-article.html',location.href);url.searchParams.set('id',a.id);
 var parts=[p.title||'BRIDGE PUBLICITY',p.standfirst||'','시그널브릿지 · BRIDGE PUBLICITY',
   '분석 대상: '+(p.data_from||'—')+' — '+(p.data_through||'—')+' · '+(p.methodology_version||'—'),
   (a.is_example?'예시 게시: ':'공개 기준: ')+dateText(a.scheduled_at)+' KST'];
 if(a.is_example)parts.push('[예시 자료 · SAMPLE]');
 if(p.sections&&p.sections[0])parts.push((p.sections[0].paragraphs||[]).join('\n\n'));
 if(p.revision_note)parts.push(p.revision_note);
 if(rows.length)parts.push('[관측 자료]\n'+heads.join(' | ')+'\n'+rows.map(function(row){return keys.map(function(k){return String(row[k]==null?'—':row[k]);}).join(' | ');}).join('\n'));
 parts.push(overall?'영역별 집계이며 분야 사이의 점수 우열 비교가 아닙니다.':'* Weekly는 자료 마감일까지의 잠정 주간 수준입니다. 표의 순위는 Daily 기준이며, 활동 P는 당주 총량입니다.');
 (p.profiles||[]).forEach(function(profile){
  var axes=['B','R','I','D','G','E'].map(function(k){return k+': '+(profile.axes&&profile.axes[k]!=null?profile.axes[k]:'—')+(profile.states&&profile.states[k]==='reference'?' (참조)':'');});
  parts.push('[6개 축 프로필] '+(profile.name||'')+'\n'+axes.join(' / ')+'\n참조값은 대상 평가가 아닙니다.');
 });
 if(p.diagram&&Array.isArray(p.diagram.items)&&p.diagram.items.length){
  parts.push('['+(p.diagram.title||'관계 구조 다이어그램')+']\n'+p.diagram.items.map(function(x){return (x.axis||'')+' · '+(x.label||'')+': '+(x.value==null?'—':x.value)+' ('+(x.state==='observed'?'직접 관측':x.state==='maintained'?'유지 근거':'확인 상태')+')';}).join('\n'));
 }
 (p.sections||[]).slice(1).forEach(function(s){parts.push((s.heading||'')+'\n'+(s.paragraphs||[]).join('\n\n'));});
 if((p.limitations||[]).length)parts.push('이 분석을 읽는 기준\n'+p.limitations.map(function(x){return '• '+x;}).join('\n'));
 parts.push('원문: '+url.href);
 return parts.filter(function(x){return x!==''&&x!=null;}).join('\n\n');
}
function writeCopy(text,onSuccess,onError){
 function fallback(){
  var ta=document.createElement('textarea');ta.value=text;ta.setAttribute('readonly','');ta.style.position='fixed';ta.style.left='-9999px';document.body.appendChild(ta);ta.focus();ta.select();
  var ok=false;try{ok=document.execCommand('copy');}catch(e){}document.body.removeChild(ta);
  if(ok)onSuccess();else onError();
 }
 if(navigator.clipboard&&navigator.clipboard.writeText)navigator.clipboard.writeText(text).then(onSuccess).catch(fallback);
 else fallback();
}
function saveArticlePng(a){
 var status=document.getElementById('pubCopyStatus');
 if(typeof html2canvas!=='function'){status.textContent='이미지 저장 도구를 불러오지 못했습니다.';return;}
 var target=document.getElementById('pubArticle'),button=document.getElementById('pubSaveImage');
 button.disabled=true;status.textContent='기사 전체를 PNG로 변환하고 있습니다.';
 html2canvas(target,{backgroundColor:'#FFFEFA',scale:1.5,useCORS:true,
  ignoreElements:function(el){return el.classList&&(el.classList.contains('pub-share')||el.classList.contains('pub-index-link'));}})
 .then(function(canvas){
  var anchor=document.createElement('a');anchor.download='BRIDGE_PUBLICITY_'+a.id+'.png';
  anchor.href=canvas.toDataURL('image/png');anchor.click();
  status.textContent='PNG 다운로드를 요청했습니다.';
 }).catch(function(){status.textContent='이미지 저장에 실패했습니다. 기사 복사를 이용해 주세요.';})
 .finally(function(){button.disabled=false;});
}
function renderArticle(id){
 var a=articles.find(function(x){return x.id===id;});document.getElementById('pubBoard').hidden=true;document.getElementById('pubArticle').hidden=false;
 var node=document.getElementById('pubArticleContent');
 if(!a){node.innerHTML='<h2>아직 공개되지 않은 분석입니다.</h2><p>예약 시각 이전이거나 공개 상태를 확인할 수 없습니다. 잠시 후 다시 확인해 주세요.</p>';return;}
 var p=a.payload;document.title=p.title+' | BRIDGE PUBLICITY';
 document.getElementById('pubIntro').textContent='순위 너머의 관계, 근거 위의 해석.';
 var table=p.table||[],overall=a.domain==='ALL';
 var th=overall?['영역','공개 대상','관측일 수']:['일별 순위','대상','Daily','Weekly*','당주 활동 P','신뢰'];
 var rows=table.map(function(r){return '<tr>'+(overall?[r.domain,r.eligible,r.observation_days]:[r.rank,r.name,r.daily,r.weekly,r.activity,r.trust]).map(function(v){return '<td>'+esc(v==null?'—':v)+'</td>';}).join('')+'</tr>';}).join('');
 node.innerHTML='<div class="pub-article-label">'+esc(label(a))+(a.is_example?' · SAMPLE':'')+'</div><h2>'+esc(p.title)+'</h2><p class="pub-deck">'+esc(p.standfirst)+'</p><div class="pub-byline">시그널브릿지 · BRIDGE PUBLICITY<br>분석 대상: '+esc(p.data_from)+' — '+esc(p.data_through)+' · '+esc(p.methodology_version)+'<br>'+(a.is_example?'예시 게시: ':'공개 기준: ')+esc(dateText(a.scheduled_at))+' KST'+(new Date(a.prepared_at).getTime()>new Date(a.scheduled_at).getTime()+60000&&!a.is_example?' · 준비 완료 후 지연 공개':'')+'</div>'+
 (p.sections&&p.sections[0]?'<div class="pub-story-lead">'+p.sections[0].paragraphs.map(function(t){return '<p>'+esc(t)+'</p>';}).join('')+'</div>':'')+
 (p.revision_note?'<p class="pub-data-caption">'+esc(p.revision_note)+'</p>':'')+'<div class="pub-table-wrap"><table class="pub-table"><thead><tr>'+th.map(function(t){return '<th scope="col">'+t+'</th>';}).join('')+'</tr></thead><tbody>'+rows+'</tbody></table></div><p class="pub-data-caption">'+(overall?'영역별 집계이며 분야 사이의 점수 우열 비교가 아닙니다.':'* Weekly는 자료 마감일까지의 잠정 주간 수준입니다. 표의 순위는 Daily 기준이며, 활동 P는 당주 총량입니다.')+'</p>'+
 '<div class="pub-profiles">'+(p.profiles||[]).map(radar).join('')+'</div>'+
 relationshipDiagram(p.diagram)+
 (p.sections||[]).slice(1).map(function(s){return '<section><h3>'+esc(s.heading)+'</h3>'+s.paragraphs.map(function(t){return '<p>'+esc(t)+'</p>';}).join('')+'</section>';}).join('')+
 '<aside class="pub-limit"><p><b>이 분석을 읽는 기준</b></p><ul>'+(p.limitations||[]).map(function(x){return '<li>'+esc(x)+'</li>';}).join('')+'</ul></aside><div class="pub-share"><button id="pubCopy" type="button">기사 주소 복사</button><button id="pubCopyFull" type="button">기사 복사</button><button id="pubSaveImage" type="button">기사 이미지 저장</button><span id="pubCopyStatus" role="status" aria-live="polite"></span></div>';
 function bindCopy(id,makeText){
  document.getElementById(id).onclick=function(){
   var status=document.getElementById('pubCopyStatus');status.textContent='';
   writeCopy(makeText(),function(){status.textContent='복사했습니다. 원하는 편집기에 붙여넣어 주세요.';},function(){status.textContent='자동 복사를 사용할 수 없습니다. 브라우저 권한을 확인해 주세요.';});
  };
 }
 bindCopy('pubCopy',function(){return location.href;});
 bindCopy('pubCopyFull',function(){return copyText(a,false);});
 document.getElementById('pubSaveImage').onclick=function(){saveArticlePng(a);};
}
function render(){var id=new URLSearchParams(location.search).get('id');if(id)renderArticle(id);else issueList();document.getElementById('pubStatus').textContent=fallback?'연결 지연으로 마지막 검증 공개본을 표시합니다. 실시간 발행 상태는 다시 확인해 주세요.':'매주 수·금 영역별 4편 · 다음 주 월요일 종합 1편. 예약 기사는 공개 시각 이후에 열립니다.';}
function load(){var headers={apikey:cfg.key};if(cfg.key&&cfg.key.indexOf('eyJ')===0)headers.Authorization='Bearer '+cfg.key;
 return fetch(cfg.url+'/rest/v1/bridge_publicity_articles?select=id,issue_week,slot,domain,scheduled_at,is_example,payload,prepared_at&order=scheduled_at.desc&limit=240',{headers:headers,cache:'no-store'}).then(function(r){if(!r.ok)throw new Error('publicity unavailable');return r.json();}).then(function(rows){if(!Array.isArray(rows))throw new Error('invalid response');articles=rows;fallback=false;render();}).catch(function(){return fetch('data/publicity-example.json',{cache:'no-store'}).then(function(r){if(!r.ok)throw new Error('example unavailable');return r.json();}).then(function(data){articles=data.articles||[];fallback=true;render();}).catch(function(){document.getElementById('pubStatus').textContent='분석 기사 연결을 확인하지 못했습니다. 잠시 후 다시 확인해 주세요.';});});}
load();setInterval(function(){if(!document.hidden)load();},60000);
})();

