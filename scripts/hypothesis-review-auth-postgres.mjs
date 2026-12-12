import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {randomUUID,generateKeyPairSync,sign,verify} from 'node:crypto';
import {createHypothesisReviewService} from '../lib/hypothesis-review-service.js';
import {compareHypotheses} from '../lib/competing-hypotheses.js';
export async function verifyAuthorizedReview({sql,lit,json,input,restore}){
 await sql(readFileSync(new URL('./fixtures/hypothesis-review-authorization.sql',import.meta.url),'utf8'));
 const actor='10000000-0000-0000-0000-000000000001',other='10000000-0000-0000-0000-000000000002';
 const locked=input(4),hypothesis={...locked.hypothesis,id:'HYP-AUTH-FIXTURE'};
 const observation={id:'obs-a',testId:'signal',outcome:'rise',rawReference:'raw-fixture-a',summary:'Fictional observed rise',reviewerReference:'fictional reviewer',independentReviewAsserted:true,basis:'OBSERVATION',availableAt:new Date(Date.parse(hypothesis.lockedAt)+3600000).toISOString(),reviewedAt:new Date(Date.parse(hypothesis.lockedAt)+7200000).toISOString()};
 const {testId,outcome,...metadata}=observation;
 const source={...locked,hypothesis,evidence:[{...metadata,hypothesisId:hypothesis.id,generation:hypothesis.generation,polarity:'SUPPORTS'}]};
 const plan={mode:source.mode,protocolReference:source.protocolReference,lockedAt:hypothesis.lockedAt,reviewAt:source.reviewAt,candidates:[{hypothesis,predictions:[{testId,expectedOutcome:'rise'}]},{hypothesis:{...hypothesis,id:'HYP-ALTERNATIVE'},predictions:[{testId,expectedOutcome:'fall'}]}],observations:[observation]};
 await sql("insert into portal_review_candidate.review_sources values ('review-a','source-1',"+json(source)+"); insert into portal_review_candidate.reviewers values ('review-a',"+lit(actor)+",true),('review-a',"+lit(other)+",true);");
 const uuid=v=>lit(v)+'::uuid';
 const adapters=dbSql=>{
  const invoke=async(name,args)=>{const value=await dbSql('select portal_review_candidate.'+name+'('+args.join(',')+');');return value?JSON.parse(value):null;};
  return {
   load:a=>invoke('load_authorized',[uuid(a.actorId),lit(a.reviewId),uuid(a.requestId)]),
   commit:a=>invoke('commit_authorized',[uuid(a.actorId),lit(a.reviewId),uuid(a.requestId),a.expectedRevision,lit(a.sourceRevision),json(a.input),json(a.result)])
  };
 };
 const {load,commit}=adapters(sql);
 // Ephemeral, asymmetric local issuer. Not a production JWT verifier.
 const {privateKey,publicKey}=generateKeyPairSync('ed25519');
 const wrongKey=generateKeyPairSync('ed25519').privateKey;
 const now=Math.floor(Date.now()/1000),issuer='urn:portal:disposable-review',audience='portal-review-fixture';
 const mint=(sub,patch={},key=privateKey,header={alg:'EdDSA',typ:'JWT'})=>{
  const encode=v=>Buffer.from(JSON.stringify(v)).toString('base64url');
  const message=encode(header)+'.'+encode({sub,iss:issuer,aud:audience,iat:now,nbf:now-1,exp:now+600,...patch});
  return message+'.'+sign(null,Buffer.from(message),key).toString('base64url');
 };
 const authenticate=async token=>{
  try{
   if(typeof token!=='string'||token.length>8192)return null;
   const parts=token.split('.');
   if(parts.length!==3||parts.some(p=>!/^[A-Za-z0-9_-]+$/.test(p)||Buffer.from(p,'base64url').toString('base64url')!==p))return null;
   const header=JSON.parse(Buffer.from(parts[0],'base64url'));
   if(header.alg!=='EdDSA'||header.typ!=='JWT'||Object.keys(header).length!==2)return null;
   if(!verify(null,Buffer.from(parts.slice(0,2).join('.')),publicKey,Buffer.from(parts[2],'base64url')))return null;
   const claims=JSON.parse(Buffer.from(parts[1],'base64url')),clock=Math.floor(Date.now()/1000);
   if(claims.iss!==issuer||claims.aud!==audience||![claims.iat,claims.nbf,claims.exp].every(Number.isSafeInteger)||claims.iat>clock||claims.nbf>clock||claims.exp<=clock||claims.exp<=claims.iat||![actor,other].includes(claims.sub))return null;
   return {id:claims.sub};
  }catch{return null;}
 };
 const tokenA=mint(actor),tokenB=mint(other);
 const service=(append=commit)=>createHypothesisReviewService({authenticate,loadAuthorizedReview:load,appendAuthorizedReview:append});
 const body={reviewId:'review-a',requestId:randomUUID(),expectedRevision:0};
 const request=(svc,b=body,token=tokenA)=>svc({authorization:'Bearer '+token,body:b});
 for(const bad of ['bad',mint(actor,{exp:now-1}),mint(actor,{nbf:now+60}),mint(actor,{iss:'foreign'}),mint(actor,{aud:'foreign'}),mint(actor,{},wrongKey),mint(actor,{},privateKey,{alg:'none',typ:'JWT'}),mint(randomUUID())]){
  assert.equal((await request(service(),body,bad)).status,401);
 }
 assert.equal(await sql('select count(*) from portal_review_candidate.authorized_receipts;'),'0');
 const first=await request(service());assert.equal(first.status,200);
 const comparison=compareHypotheses(plan);
 assert.equal(comparison.status,'completed_matched_comparison');
 assert.deepEqual(comparison.reports[0].review,first.body.review);
 assert.deepEqual(comparison.reports.map(r=>[r.matches,r.mismatches]),[[1,0],[0,1]]);
 const stored=JSON.parse(await sql('select receipt from portal_review_candidate.authorized_receipts;'));
 assert.deepEqual(stored,first.body);
 assert.deepEqual(stored.review,comparison.reports[0].review);
 console.log('PASS signed identity, persisted evidence review and matched comparison agree on fictional input');
 assert.deepEqual(await request(service()),first);
 assert.equal((await request(service(),body,tokenB)).status,409);
 const newer={...source,reviewAt:new Date(Date.parse(source.reviewAt)+3600000).toISOString()};
 await sql("update portal_review_candidate.review_sources set source_revision='source-2',input="+json(newer)+" where review_id='review-a';");
 const next={...body,requestId:randomUUID(),expectedRevision:1};
 const revoked=await request(service(async args=>{await sql("update portal_review_candidate.reviewers set active=false where actor_id="+uuid(actor)+";");return commit(args);}),next);
 assert.equal(revoked.status,403);
 assert.equal((await request(service())).status,403);
 await sql("update portal_review_candidate.reviewers set active=true where actor_id="+uuid(actor)+";");
 const changed=await request(service(async args=>{await sql("update portal_review_candidate.review_sources set source_revision='source-3' where review_id='review-a';");return commit(args);}),next);
 assert.equal(changed.status,409);
 const contenders=[next,{...next,requestId:randomUUID()}];
 const race=await Promise.all(contenders.map(candidate=>request(service(),candidate)));
 assert.deepEqual(race.map(r=>r.status).sort(),[200,409]);
 assert.equal(await sql('select count(*) from portal_review_candidate.authorized_receipts;'),'2');
 await assert.rejects(sql('set role portal_review_untrusted; select * from portal_review_candidate.review_sources;'),/permission denied/);
 console.log('PASS: service to PostgreSQL, server-owned source, actor-bound replay, revocation and concurrent conflict');
 // Recover the complete authenticated stream into a different disposable DB.
 // Reuse only the ephemeral issuer in this process; no credentials are stored.
 const recovered=await restore();
 const recoveredAdapters=adapters(recovered);
 const recoveredService=createHypothesisReviewService({
  authenticate,loadAuthorizedReview:recoveredAdapters.load,appendAuthorizedReview:recoveredAdapters.commit
 });
 const winnerIndex=race.findIndex(r=>r.status===200);
 assert.deepEqual(await request(recoveredService),first);
 assert.deepEqual(await request(recoveredService,contenders[winnerIndex]),race[winnerIndex]);
 assert.equal((await request(recoveredService,body,tokenB)).status,409);
 assert.equal((await request(recoveredService,contenders[1-winnerIndex])).status,409);
 assert.equal(await recovered('select count(*) from portal_review_candidate.authorized_receipts;'),'2');
 const snapshotQuery='select jsonb_agg(to_jsonb(r) order by review_id,request_id) from portal_review_candidate.authorized_receipts r;';
 assert.deepEqual(JSON.parse(await recovered(snapshotQuery)),JSON.parse(await sql(snapshotQuery)));
 await assert.rejects(recovered('set role portal_review_untrusted; select * from portal_review_candidate.authorized_receipts;'),/permission denied/);
 await assert.rejects(recovered('set role portal_review_untrusted; delete from portal_review_candidate.authorized_receipts;'),/permission denied/);
 await recovered("update portal_review_candidate.reviewers set active=false where actor_id="+uuid(actor)+";");
 assert.equal((await request(recoveredService)).status,403);
 assert.equal(await recovered('select count(*) from portal_review_candidate.authorized_receipts;'),'2');
 assert.equal((await request(service())).status,200);
 console.log('PASS: restored authenticated evidence lineage, exact replay, conflict, privileges and revocation');
}
