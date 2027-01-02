import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const data=JSON.parse(readFileSync('site/data/latest.json','utf8'));
let handler, rows=new Map(), mode='ok', verified=true;
globalThis.Deno={env:{get:k=>k==='SUPABASE_URL'?'https://database.test':'mock'},serve:h=>{handler=h}};
globalThis.fetch=async(raw,options={})=>{
 const url=new URL(raw);
 if(url.pathname==='/auth/v1/user')return Response.json(verified?{email:'test@example.invalid',email_confirmed_at:'2027-01-02',is_anonymous:false}:{email:'test@example.invalid'});
 if(url.hostname==='bridgebrand.co.kr')return Response.json(mode==='unpublished'?{...data,dataStatus:'partial'}:data);
 if(url.pathname==='/rest/v1/bridge_discovery_trials'){
  if(options.method==='POST'){
    const r=JSON.parse(options.body);
    if(!rows.has(r.email_hash))rows.set(r.email_hash,r);
    return Response.json([rows.get(r.email_hash)]);
  }
  const hash=url.searchParams.get('email_hash').slice(3);
  return Response.json(rows.has(hash)?[rows.get(hash)]:[]);
 }
 throw Error('unexpected request');
};
await import('../supabase/functions/bridge-discovery/index.ts');
const call=async(body)=>{const r=await handler(new Request('https://function.test',{method:'POST',headers:{Authorization:'Bearer test','Content-Type':'application/json'},body:JSON.stringify(body)}));return [r.status,await r.json()]};
const picks=data.rankings.filter(r=>r.domain==='CPR').slice(0,3).map(r=>r.external_id);
test('unauthenticated email rejected without consuming',async()=>{rows.clear();verified=false;const [code]=await call({action:'create',field:'CPR',picks});assert.equal(code,401);assert.equal(rows.size,0);verified=true;});
test('unpublished source rejected without consuming',async()=>{rows.clear();mode='unpublished';const [code]=await call({action:'create',field:'CPR',picks});assert.equal(code,503);assert.equal(rows.size,0);mode='ok';});
test('same email one result, immutable data and re-open; simultaneous choices',async()=>{rows.clear();let [code,body]=await call({action:'get'});assert.equal(code,200);assert.equal(body.used,false);const alt=[...picks].reverse();const results=await Promise.all([call({action:'create',field:'CPR',picks}),call({action:'create',field:'CPR',picks:alt})]);assert.equal(rows.size,1);assert.equal(results.filter(r=>r[1].alreadyUsed===true).length,1);const got=await call({action:'get'});assert.equal(got[1].report.snapshot_id,data.snapshotId);assert.equal(got[1].report.result.rankings.length,100);assert.deepEqual(results[0][1].report.picks,results[1][1].report.picks);});
