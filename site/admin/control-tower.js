"use strict";
(() => {
  const cfg=window.BRIDGE_PUBLICITY_CONFIG;
  const api=cfg?.url, key=cfg?.key;
  const el=id=>document.getElementById(id);
  const dash=el("dashboard"), login=el("login"), msg=el("login-message");
  let token=null, sessionEpoch=0;
  const axes=[..."BRIDGE"], fmt=v=>v===null||v===undefined?"미측정":String(v);
  const stateNames={healthy:"정상 확인",degraded:"복구·주의",failure:"실패",not_observed:"미확인",not_started:"예정 전",late:"지연",overdue:"미실행·기한 초과",observed:"정시 범위",pending:"예정 전",within_grace:"대기 중"};
  const state=v=>stateNames[v]||"미확인";
  const yes=v=>v===true?"정상 확인":v===false?"실패":"미확인";
  function node(tag,text,cls){const n=document.createElement(tag);if(text!==undefined)n.textContent=text;if(cls)n.className=cls;return n}
  function pair(root,label,value){const x=node("div",undefined,"line");x.append(node("span",label),node("b",fmt(value)));root.append(x)}
  function metric(label,value,sub){const x=node("article",undefined,"metric");x.append(node("small",label),node("strong",fmt(value)),node("span",sub));el("cards").append(x)}
  function row(root,values){const tr=node("tr");values.forEach((v,i)=>tr.append(node(i===0?"th":"td",fmt(v))));root.append(tr)}
  function percent(n,d){return Number.isInteger(n)&&Number.isInteger(d)&&d>0?n+"/"+d+" · "+(n/d*100).toFixed(1)+"%":"미측정"}
  function reset(){sessionEpoch++;token=null;dash.hidden=true;login.hidden=false;el("logout").hidden=true;el("updated").textContent="관리자 전용 · 읽기 전용";for(const id of ["cards","systems","days","schedule","slo-body","used-body","public-body","axis-eligibility","activation-coverage","activation-review","activation-uni","activation-renewal","activation-dart","memory"])el(id)?.replaceChildren();el("freshness").textContent="";el("axis-date").textContent="";el("memory-meta").textContent="";if(el("slo-evidence"))el("slo-evidence").textContent="";if(el("activation-date"))el("activation-date").textContent=""}
  async function request(path,options={}){
    if(!api||!key||api!=="https://gorlbfqvyxtdsxgoqinf.supabase.co")throw Error("config");
    const response=await fetch(api+path,{...options,cache:"no-store",credentials:"omit",headers:{apikey:key,"Content-Type":"application/json",...(options.headers||{})}});
    if(!response.ok)throw Error("HTTP "+response.status);
    return response.status===204?null:response.json();
  }
  async function load(){
    const current=token, epoch=sessionEpoch;if(!current)return;
    // RLS is the authorization boundary: only registered auth.uid() can select.
    // A forged JWT, anon key, or unapproved authenticated user yields no private rows.
    const rows=await request("/rest/v1/bridge_control_tower_state?select=key,payload,updated_at&key=in.(latest,incident-memory-2026,axis-activation-20270101,watchdog)",{headers:{Authorization:"Bearer "+current}});
    if(epoch!==sessionEpoch||current!==token)return;
    if(!Array.isArray(rows)||!rows.length){reset();msg.textContent="이 계정에는 관리자 권한이 없습니다.";return}
    const snapshot=rows.find(r=>r.key==="latest")?.payload;
    const memory=rows.find(r=>r.key==="incident-memory-2026")?.payload;
    render(snapshot,memory,rows.find(r=>r.key==="axis-activation-20270101")?.payload,rows.find(r=>r.key==="watchdog")?.payload);login.hidden=true;dash.hidden=false;el("logout").hidden=false;msg.textContent="";
  }
  function render(s={},memory={},baseline={},watch={}){
    for(const id of ["cards","systems","days","schedule","slo-body","used-body","public-body","axis-eligibility","activation-coverage","activation-review","activation-uni","activation-renewal","activation-dart","memory"])el(id)?.replaceChildren();
    const m=s.monitor||{}, pub=s.publicity||{}, snapshotDate=s.capturedAt, fresh=snapshotDate&&Date.now()-Date.parse(snapshotDate)<=26*3600000&&Date.now()>=Date.parse(snapshotDate);
    el("updated").textContent="마지막 집계: "+fmt(snapshotDate)+" · KST";
    el("freshness").textContent=fresh?"최근 집계 데이터 · 페이지 조회는 수집 또는 재산출을 실행하지 않습니다.":"집계 미확인 또는 오래된 데이터 — 현재 정상으로 단정할 수 없습니다.";
    metric("INDEX",s.publicRepositoryCount==null?"미확인":s.publicRepositoryCount+"/400","저장소 공개본 · "+fmt(s.publicRepositoryDate));
    metric("PUBLICITY",pub.prepared==null?"미확인":pub.prepared+"/"+pub.expected,pub.expected===0?"정기 발행일 아님":"DB 준비 건수 · "+fmt(pub.date));
    metric("7-DAY MONITOR",state(m.status),"확인 시각 · "+fmt(m.checkedAt));
    const primary=(m.schedule||[]).find(j=>j.label==="정규 수집");
    metric("SCHEDULE DELAY",primary?.delayMinutes==null?"미측정":primary.delayMinutes+"분","GitHub run 생성 지연");
    pair(el("systems"),"저장소 기준일",m.repositoryDate||s.publicRepositoryDate);pair(el("systems"),"실서비스 공개본",yes(m.liveOk));pair(el("systems"),"실서비스 기준일 · 건수",fmt(m.liveDate)+" · "+fmt(m.liveCount));pair(el("systems"),"DB → JSON 정합성",yes(m.dbOk));pair(el("systems"),"감독 시스템 자체 상태",state(m.status));pair(el("systems"),"독립 Watchdog",watch.checkedAt?"마지막 확인 "+watch.checkedAt+" · "+fmt(watch.status):"미측정");pair(el("systems"),"PUBLICITY 공개 노출",pub.visible==null?"미측정":pub.visible+"/"+pub.expected);pair(el("systems"),"PUBLICITY 기한 경과 누락",pub.overdueMissing==null?"미측정":pub.overdueMissing+"건");
    for(const d of pub.missingDates||[])pair(el("systems"),"PUBLICITY 미발행 "+d.date,fmt(d.count)+"건");
    pair(el("days"),"검증 관측일",m.observedDays);pair(el("days"),"발행 확인일",m.deliveredDays);pair(el("days"),"무장애 운영일",m.cleanDays);
    for(const d of m.days||[])pair(el("days"),d.date,state(d.status));
    if(!(m.schedule||[]).length)pair(el("schedule"),"일정 정보","미측정");
    for(const j of m.schedule||[])pair(el("schedule"),j.label+" · 예정 "+fmt(j.expectedKst),state(j.status)+" · "+(j.delayMinutes==null?"미측정":j.delayMinutes+"분"));
    const slo=s.slo||{}, min=v=>v==null?"미측정":v+"분";
    const axesRows=s.axes||[], dup=axesRows.length===4?axesRows.reduce((a,r)=>a+r.duplicatePublicRows,0):null;
    for(const r of [["90일 정시 발행률","≥99%",(slo.onTime90d==null?"미측정 · 7일 발행 확인 "+fmt(m.deliveredDays)+"/7":slo.onTime90d+"%")],["지수 정합성","100%",m.dbOk===true?"검증 통과 (400건)":m.dbOk===false?"검증 실패":"미측정"],["일일 공개 지수","400건",fmt(s.publicRepositoryCount)],["예정 PUBLICITY","당일 발행계획 기준",pub.expected==null?"미측정":pub.prepared+"/"+pub.expected+" DB 준비"],["예약 실행 누락 감지","15분 이내",min(slo.missDetectionMinutes)],["자동복구 소요","60분 이내",min(slo.recoveryMinutes)],["공개 T100 중복 대상","0건",fmt(dup)],["감독 생존신호 누락 감지","30분 이내",min(slo.watchdogHeartbeatMinutes)],["신규 유료 서비스","0건","별도 비용 실측 없음"]]) row(el("slo-body"),r);
    if(el("slo-evidence")){const e=s.sloEvidence||[],days=new Set(e.map(x=>x.date));el("slo-evidence").textContent="SLO 타임스탬프 원장: "+days.size+"/90일 · "+e.length+"회 관측. 정시 발행과 장애 감지·복구는 실제 시각 및 기한이 검증된 경우만 산정합니다.";}
    const totalUsed=axesRows.length===4&&axesRows.every(r=>Number.isInteger(r.allAxesUsed)&&Number.isInteger(r.scoreSubjects))?percent(axesRows.reduce((n,r)=>n+r.allAxesUsed,0),axesRows.reduce((n,r)=>n+r.scoreSubjects,0)):"미측정";
    el("axis-date").textContent="기준일 "+fmt(s.axisDate)+" · 방법론 "+fmt(s.methodologyVersion)+" · 6축 전체 산식 반영 "+totalUsed;
    for(const r of axesRows){
      row(el("used-body"),[r.domain,...axes.map(a=>percent(r.used?.[a],r.scoreSubjects)),percent(r.allAxesUsed,r.scoreSubjects)]);
      row(el("public-body"),[r.domain,...axes.map(a=>percent(r.public?.[a],r.publicSubjects)),percent(r.allAxesPublic,r.publicSubjects)]);
      pair(el("axis-eligibility"),r.domain,"적격 "+fmt(r.eligibleSubjects)+" · shadow "+fmt(r.shadowSubjects)+" · 적격 6축 전체 "+fmt(r.allAxesEligible));
    }
    if(el("activation-date")){
    const a=s.axisActivation||{}, currentRenewal=a.renewal, r=baseline.review||{}, oldRenewal=baseline.renewal||{}, dart=baseline.dart||{};
    el("activation-date").textContent="실제 산식 기준 "+fmt(s.axisDate)+" · 개선 후보 기준 "+fmt(baseline.date)+" · 후보는 실제 점수 반영과 별개";
    const cov=el("activation-coverage"), valid=axesRows.length===4&&axesRows.every(x=>Number.isInteger(x.scoreSubjects)&&Number.isInteger(x.allAxesUsed)&&axes.every(k=>Number.isInteger(x.used?.[k]))), total=valid?axesRows.reduce((n,x)=>n+x.scoreSubjects*6,0):null, used=valid?axesRows.reduce((n,x)=>n+axes.reduce((v,k)=>v+x.used[k],0),0):null;
    pair(cov,"전체 축 적용률",percent(used,total));pair(cov,"미반영 축",valid?total-used:null);pair(cov,"6축 전체 대상",totalUsed);
    const review=el("activation-review");pair(review,"1차 검토 후보 (기준일)",r.candidates);pair(review,"오탐 제외 (판정 기록 확인)",a.rejected??r.phase2?.totalRejected??r.rejected);pair(review,"당시 잔여 검토 후보",r.remaining);pair(review,"잔여 수치는 1차 기준선","현재 대기 전체와 다름");if(r.phase2){const p=r.phase2;pair(review,"2차 검토 기준일",p.date);pair(review,"2차 추가 제외",p.rejected);pair(review,"원문·귀속 확인 보류",p.held);pair(review,"2차 승인",p.approved);}
    const u=baseline.university||{}, ur=el("activation-uni");if(ur){pair(ur,"검토 대상",u.total);pair(ur,"기준일 I축 미반영",u.missingI);pair(ur,"공식 자료 본문 확인",u.officialSourceConfirmed);pair(ur,"검색 색인만 확인",u.indexedOnly);pair(ur,"과거 자료 · 재확인 필요",u.historicalOnly);pair(ur,"점수 신규 반영",u.scoreApplied);if(Array.isArray(u.records)&&u.records.length){const d=node("details");d.append(node("summary","근거 후보 "+u.records.length+"개교 · "+fmt(u.date)));for(const e of u.records){const p=node("p");const label=fmt(e.name)+" · "+({official_open:"공식 본문",indexed_only:"색인만",historical_only:"과거"}[e.sourceStatus]||"미확인");try{const url=new URL(e.url);if(url.protocol!=="https:")throw Error();const a=node("a",label);a.href=url.href;a.target="_blank";a.rel="noopener noreferrer";p.append(a,document.createTextNode(" — "+fmt(e.summary)));}catch{p.textContent=label+" — "+fmt(e.summary);}d.append(p);}ur.append(d);}}
    const renew=el("activation-renewal"), data=currentRenewal||oldRenewal;
    pair(renew,"관측 기준일",data.date);pair(renew,"만료 예정 축",data.axesDue);pair(renew,"재수집 대상",data.targetsDue);pair(renew,"자료 상태",currentRenewal?"일일 lineage audit 확인":"기준선 · 최신 audit 대기");for(const [k,v] of Object.entries(data.byDomain||{}))pair(renew,k,v+"개 축");
    const dr=el("activation-dart");pair(dr,"검토 신호",dart.signals);pair(dr,"개선 후보 축",dart.axes);pair(dr,"모의 산출 적용 축",dart.simulatedUsed);pair(dr,"운영 적용 상태",dart.status);if(dart.qa){pair(dr,"전체 엔진 QA",dart.qa.status);pair(dr,"QA 기준일",dart.qa.date);}pair(dr,"모의 산출은 실제 발행이 아님","산식·정상 데이터 무변경");
    }
    el("memory-meta").textContent=memory.historical_cutoff_kst?"기준 "+memory.historical_cutoff_kst+" · 규칙 "+fmt(memory.rules?.length)+"개 · 이슈 알림 "+fmt(memory.issue_alerts?.length)+"개":"2026년 장애 원장 미확보";
    const root=el("memory");
    for(const note of memory.historical_limits||[])root.append(node("p",note,"fine"));
    for(const [title,items] of [["2026년 초기 운영 기록",memory.earlier_periods],["운영 보존 원칙",memory.operating_locks]]){
      if(!Array.isArray(items)||!items.length)continue;
      const d=node("details");d.append(node("summary",title));
      for(const item of items)d.append(node("p",typeof item==="string"?item:Object.entries(item).filter(([k,v])=>typeof v==="string"||typeof v==="number").map(([k,v])=>k+": "+v).join(" · "),"fine"));
      root.append(d);
    }
    for(const r of memory.rules||[]){
      const d=node("details");d.append(node("summary",fmt(r.id)+" · "+fmt(r.title)));
      for(const [label,k] of [["감지 기준","trigger"],["진단","diagnosis"],["대응","response"],["안전 제한","guard"],["검증","verify"],["2026년 이력","history"],["연말 상태","status_as_of_2026_12_31"]]) if(r[k])d.append(node("p",label+" · "+r[k]));
      root.append(d);
    }
    if(Array.isArray(memory.issue_alerts)&&memory.issue_alerts.length){const d=node("details");d.append(node("summary","GitHub 이슈 알림 기록 ("+memory.issue_alerts.length+"개 · 중복 가능)"));for(const it of memory.issue_alerts){const summary=Object.entries(it).filter(([k,v])=>typeof v==="string"||typeof v==="number").map(([k,v])=>k+": "+v).join(" · ");d.append(node("p",summary,"fine"))}root.append(d)}
  }
  async function signIn(email,password){
    const data=await request("/auth/v1/token?grant_type=password",{method:"POST",body:JSON.stringify({email,password})});
    if(!data?.access_token)throw Error("auth");
    token=data.access_token;await load();
  }
  el("login-form").addEventListener("submit",async ev=>{ev.preventDefault();const email=el("email").value.trim(),password=el("password").value;el("password").value="";if(!password){msg.textContent="비밀번호를 입력하거나 이메일 로그인 링크를 요청하세요.";return}msg.textContent="관리자 인증 중…";try{await signIn(email,password)}catch{reset();msg.textContent="로그인 실패 또는 권한 미확인. 관리자 계정을 확인하세요."}});
  el("magic").addEventListener("click",async()=>{const email=el("email").value.trim();if(!el("email").checkValidity()){el("email").reportValidity();return}try{await request("/auth/v1/otp?redirect_to="+encodeURIComponent("https://bridgebrand.co.kr/admin/control-tower"),{method:"POST",body:JSON.stringify({email,create_user:false})});msg.textContent="등록된 계정이라면 이메일 로그인 링크가 발송됩니다."}catch{msg.textContent="링크 요청 실패. 등록 및 인증 설정을 확인하세요."}});
  el("logout").addEventListener("click",async()=>{const old=token;reset();if(old)try{await request("/auth/v1/logout",{method:"POST",headers:{Authorization:"Bearer "+old}})}catch{}});
  el("refresh").addEventListener("click",async()=>{try{await load()}catch{reset();msg.textContent="세션 또는 운영 데이터 조회 실패. 다시 로그인하세요."}});
  document.querySelectorAll("[data-section]").forEach(b=>b.addEventListener("click",()=>{document.querySelectorAll("[data-section]").forEach(n=>{const on=n===b;n.setAttribute("aria-pressed",String(on));el(n.dataset.section).hidden=!on})}));
  // Implicit magic-link session stays in memory; remove credential fragment immediately.
  const fragment=new URLSearchParams(location.hash.slice(1));
  const access=fragment.get("access_token");if(location.hash)history.replaceState(null,"",location.pathname+location.search);
  if(access){token=access;load().catch(()=>{reset();msg.textContent="인증 링크가 만료되었거나 관리자 권한이 없습니다."})}
})();
