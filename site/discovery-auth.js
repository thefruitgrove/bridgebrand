(() => {
  'use strict';
  const config=window.BRIDGE_PUBLICITY_CONFIG;
  if(!config)return;
  const key='bridge-discovery-access-v2',pendingKey='bridge-discovery-selection-v2';
  let token=sessionStorage.getItem(key)||'';
  const fragment=new URLSearchParams(location.hash.slice(1));
  if(fragment.has('access_token')){
    token=fragment.get('access_token');sessionStorage.setItem(key,token);
    history.replaceState(null,'',location.pathname+location.search+'#trioBeta');
  }
  async function api(path,body,authenticated=false){
    const response=await fetch(config.url+path,{method:'POST',cache:'no-store',headers:{apikey:config.key,'Content-Type':'application/json',...(authenticated?{Authorization:'Bearer '+token}:{})},body:JSON.stringify(body)});
    const data=await response.json();
    if(!response.ok){if(response.status===401){token='';sessionStorage.removeItem(key);}throw Error(data.error||'인증 또는 서버 요청 실패');}
    return data;
  }
  const report=(action,selection={})=>api('/functions/v1/bridge-discovery',{action,...selection},true);
  function go(r,language='한국어'){
    const q=new URLSearchParams({field:r.field,pick:r.picks[0],compareA:r.picks[1],compareB:r.picks[2],language,trial:'free'});
    location.assign('/briefing.html?'+q);
  }
  const auth=document.getElementById('discoveryAuth');
  const msg=document.getElementById('discoveryAuthStatus');
  let busy=false;
  const status=(m)=>{if(msg)msg.textContent=m};
  function loadPending(){try{return JSON.parse(localStorage.getItem(pendingKey)||'null');}catch{return null;}}
  async function start(selection){
    if(busy)return;
    auth.hidden=false;
    if(!token){
      if(selection)localStorage.setItem(pendingKey,JSON.stringify(selection));
      status('이메일 인증 후 분석을 생성할 수 있습니다. 인증만으로는 이용권이 차감되지 않습니다.');
      auth.scrollIntoView({block:'nearest'});
      return;
    }
    busy=true;
    try{
      const current=await report('get');
      if(current.used){go(current.report,selection?.language);return;}
      if(!selection){status('아직 체험하지 않았습니다. 세 대상을 선택한 후 분석을 시작하세요.');return;}
      if(!confirm('선택한 세 대상의 분석을 생성하면 최초 무료 체험이 사용됩니다. 계속하시겠습니까?'))return;
      const result=await report('create',selection);
      if(result.report){localStorage.removeItem(pendingKey);if(result.alreadyUsed)status('이미 생성한 분석으로 이동합니다.');go(result.report,selection.language);}
    }catch{status('인증 또는 분석 생성이 완료되지 않았습니다. 이메일 재인증 또는 잠시 후 다시 시도해 주세요. 기존 분석은 다시 열람할 수 있습니다.');}finally{busy=false;}
  }
  if(auth){
    document.getElementById('discoveryAuthOpen').addEventListener('click',()=>{auth.hidden=false;});
    document.getElementById('discoveryEmailSend').addEventListener('click',async()=>{
      const email=document.getElementById('discoveryEmail');
      if(!email.reportValidity()||busy)return;
      busy=true;
      try{
        await api('/auth/v1/otp?redirect_to='+encodeURIComponent('https://bridgebrand.co.kr/intelligence.html'),{email:email.value.trim(),create_user:true});
        status('인증 링크를 요청했습니다. 이메일을 확인하고 링크를 열어주세요.');
      }catch{status('인증 링크 요청이 실패했습니다. 잠시 후 다시 시도해 주세요.');}finally{busy=false;}
    });
    document.getElementById('discoveryReopen').addEventListener('click',()=>start(null));
    document.getElementById('discoveryLogout').addEventListener('click',async()=>{
      try{if(token)await api('/auth/v1/logout',{},true);}catch{}finally{token='';sessionStorage.removeItem(key);status('로그아웃했습니다.');}
    });
    if(token){auth.hidden=false;status('이메일 인증 세션이 있습니다. 기존 분석을 열람하거나 선택한 분석을 생성하세요.');}
    if(token&&loadPending()){
      const p=loadPending();
      const restore=document.getElementById('discoveryRestore');restore.hidden=false;
      restore.addEventListener('click',()=>start(p));
    }
  }
  window.BridgeDiscovery={start,read:async()=>{if(!token)throw Error('인증 필요');const r=await report('get');if(!r.used||!r.report)throw Error('저장된 분석 없음');return r.report;}};
})();
