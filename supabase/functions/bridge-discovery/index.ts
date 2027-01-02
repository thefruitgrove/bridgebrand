const origin = "https://bridgebrand.co.kr";
const fields = ["CPR","GOV","UNI","ENT"];
const axes = "BRIDGE".split("");
const url = Deno.env.get("SUPABASE_URL")!;
const anon = Deno.env.get("SUPABASE_ANON_KEY")!;
const service = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const headers = {"Access-Control-Allow-Origin":origin,"Access-Control-Allow-Headers":"authorization,apikey,content-type","Access-Control-Allow-Methods":"POST,OPTIONS","Content-Type":"application/json","Cache-Control":"no-store","Vary":"Origin"};
const reply = (body:unknown,status=200) => new Response(JSON.stringify(body),{status,headers});
async function db(path:string,init:RequestInit={}){
  const res=await fetch(url+"/rest/v1/bridge_discovery_trials"+path,{...init,headers:{apikey:service,Authorization:"Bearer "+service,"Content-Type":"application/json",...init.headers}});
  if(!res.ok)throw Error("database");
  return await res.json();
}
async function verifiedUser(req:Request){
  const auth=req.headers.get("Authorization");
  if(!auth?.startsWith("Bearer ")) return null;
  const response=await fetch(url+"/auth/v1/user",{headers:{apikey:anon,Authorization:auth}});
  if(!response.ok)return null;
  const user=await response.json();
  if(!user.email||!user.email_confirmed_at||user.is_anonymous)return null;
  return user;
}
const digest=async(email:string)=>Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(email.trim().toLowerCase())))).map(b=>b.toString(16).padStart(2,"0")).join("");
const number=(v:unknown)=>typeof v==="number"&&Number.isFinite(v);
Deno.serve(async(req)=>{
  if(req.method==="OPTIONS")return new Response(null,{status:204,headers});
  if(req.method!=="POST")return reply({error:"method"},405);
  if(req.headers.get("Origin")&&req.headers.get("Origin")!==origin)return reply({error:"origin"},403);
  try{
    const user=await verifiedUser(req);
    if(!user)return reply({error:"verified_email_required"},401);
    const key=await digest(user.email);
    const path="?email_hash=eq."+key+"&select=field,picks,snapshot_id,as_of_date,result,created_at";
    const body=await req.json();
    if(!["get","create"].includes(body.action))return reply({error:"action"},400);
    const existing=await db(path);
    if(existing.length){
      const result=existing[0];
      const same=body.action==="get"||(body.field===result.field&&JSON.stringify(body.picks)===JSON.stringify(result.picks));
      return reply({used:true,alreadyUsed:!same,report:result});
    }
    if(body.action==="get")return reply({used:false});
    const {field,picks}=body;
    if(!fields.includes(field)||!Array.isArray(picks)||picks.length!==3||new Set(picks).size!==3||picks.some((id:unknown)=>typeof id!=="string"||id.length>80))return reply({error:"invalid_selection"},400);
    // Fetch only BRIDGE's published public snapshot, never arbitrary client-supplied data.
    const source=await fetch(origin+"/data/latest.json",{cache:"no-store",signal:AbortSignal.timeout(12000)});
    if(!source.ok)throw Error("snapshot");
    const data=await source.json();
    if(data.dataStatus!=="published"||data.recordCount!==400||!Array.isArray(data.rankings)||data.rankings.length!==400||!data.snapshotId||!/^\d{4}-\d{2}-\d{2}$/.test(data.asOfDate))return reply({error:"snapshot_unavailable"},503);
    const all=data.rankings.filter((r:any)=>r.domain===field&&r.ranking_type==="T100"&&r.as_of_date===data.asOfDate).sort((a:any,b:any)=>a.rank-b.rank);
    if(all.length!==100||all.some((r:any,i:number)=>r.rank!==i+1)||new Set(all.map((r:any)=>r.external_id)).size!==100)return reply({error:"snapshot_unavailable"},503);
    const selected=picks.map((id:string)=>all.find((r:any)=>r.external_id===id));
    if(selected.some((r:any)=>!r||!number(r.score)||!r.axis_scores||!r.axis_status||!axes.some(a=>number(r.axis_scores[a])&&["observed","maintained"].includes(r.axis_status[a]))))return reply({error:"invalid_selection"},400);
    // The saved analysis consists of the exact same-date field snapshot consumed by the existing report engine.
    const result={...data,rankings:all,recordCount:all.length};
    await db("?on_conflict=email_hash",{method:"POST",headers:{Prefer:"resolution=ignore-duplicates,return=representation"},body:JSON.stringify({email_hash:key,field,picks,snapshot_id:data.snapshotId,as_of_date:data.asOfDate,result})});
    const saved=await db(path);
    if(saved.length!==1)throw Error("save");
    const report=saved[0];
    return reply({used:true,alreadyUsed:report.field!==field||JSON.stringify(report.picks)!==JSON.stringify(picks),report});
  }catch{ return reply({error:"temporarily_unavailable"},503); }
});
