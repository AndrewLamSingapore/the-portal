import test from 'node:test';
import assert from 'node:assert/strict';
import {createMemoryReviewBridge} from './memory-review-bridge-research.mjs';
import {reviewHypothesis} from '../lib/hypothesis-review.js';
const actor='10000000-0000-0000-0000-000000000001', reviewer='10000000-0000-0000-0000-000000000002';
const reviewRequest='20000000-0000-0000-0000-000000000001',requestId='30000000-0000-0000-0000-000000000001';
const time=h=>new Date(Date.UTC(2026,11,2,h)).toISOString();
const body={scopeId:'scope-A',bindingId:'binding-A',requestId,expectedRevision:0};
function setup(){
 const input={mode:'synthetic_fixture',protocolReference:'fixture-protocol',reviewAt:time(3),hypothesis:{id:'H1',generation:1,statement:'Fictional mechanism',state:'LIVING',lockedAt:time(0),falsifiers:['No response'],assumptions:[]},evidence:[{id:'E1',hypothesisId:'H1',generation:1,rawReference:'raw-1',reviewerReference:'reviewer-1',independentReviewAsserted:true,polarity:'NEUTRAL',basis:'OBSERVATION',summary:'Fictional instrument failed to record an outcome',availableAt:time(1),reviewedAt:time(2)}]};
 const b={mode:'synthetic_fixture',active:true,allowed:true,actorId:actor,scopeId:'scope-A',bindingId:'binding-A',sourceRevision:'v1',currentSourceRevision:'v1',reviewActorId:reviewer,reviewActorActive:true,reviewId:'review-A',reviewInput:input,reviewReceipt:{request_id:reviewRequest,revision:1,review:reviewHypothesis(input)},failureAssessment:{kind:'documented_test_failure',mode:'synthetic_fixture',active:true,assessmentId:'F1',testId:'T1',evidenceId:'E1',rawRef:'raw-1',reviewerRef:'assessor-1',scopeId:'scope-A',sourceRevision:'v1',reviewRequestId:reviewRequest,reviewRevision:1,reviewId:'review-A',generation:1,assessedAt:time(4)}};
 const canon=x=>x===null||typeof x!=='object'?x:Array.isArray(x)?x.map(canon):Object.fromEntries(Object.keys(x).sort().map(k=>[k,canon(x[k])]));
 const events=[];let race=null;
 const service=createMemoryReviewBridge({authenticate:async token=>token==='fixture-token'?{id:actor}:null,loadBinding:async()=>JSON.parse(JSON.stringify(b)),reviewHypothesis,now:()=>Date.parse(time(5)),commitBinding:async({request,binding,memoryRecord})=>{
  if(race)race(b);
  if(!b.allowed||!b.active||!b.reviewActorActive)return {kind:'denied'};
  if(JSON.stringify(canon(b))!==JSON.stringify(binding))return {kind:'conflict'};
  const prior=events.find(e=>e.requestId===request.requestId);
  if(prior)return prior.expectedRevision===request.expectedRevision&&prior.receiptId===memoryRecord.receiptId?{kind:'replay',sequence:prior.sequence,receiptId:prior.receiptId}:{kind:'conflict'};
  if(request.expectedRevision!==events.length||events.some(e=>e.receiptId===memoryRecord.receiptId))return {kind:'conflict'};
  const event={...request,sequence:events.length+1,receiptId:memoryRecord.receiptId};events.push(event);
  return {kind:'committed',sequence:event.sequence,receiptId:event.receiptId};
 }});
 return {b,events,race:f=>race=f,call:(v=body,authorization='Bearer fixture-token')=>service({authorization,body:v})};
}
test('qualified receipt and explicit failure assessment admit one synthetic record; replay is exact',async()=>{const s=setup();let r=await s.call();assert.equal(r.status,200);assert.equal(r.body.kind,'committed');assert.equal(r.body.scientificVerdict,null);assert.equal(r.body.executionAllowed,false);assert.equal((await s.call()).body.kind,'replay');assert.equal(s.events.length,1)});
test('missing authentication or caller-supplied evidence never commits',async()=>{const s=setup();assert.equal((await s.call(body,'Bearer invalid')).status,401);assert.equal((await s.call({...body,record:{}})).status,400);assert.equal(s.events.length,0)});
for(const [name,change,status] of [
 ['wrong scope',b=>b.scopeId='scope-B',403],
 ['revoked memory actor',b=>b.allowed=false,403],
 ['revoked review actor',b=>b.reviewActorActive=false,422],
 ['stale source',b=>b.currentSourceRevision='v2',422],
 ['ordinary review without operational failure assessment',b=>delete b.failureAssessment,422],
 ['wrong evidence row',b=>b.failureAssessment.evidenceId='E2',422],
 ['wrong raw source',b=>b.failureAssessment.rawRef='raw-2',422],
 ['wrong receipt revision',b=>b.failureAssessment.reviewRevision=2,422],
 ['future assessment',b=>b.failureAssessment.assessedAt=time(6),422],
 ['tampered review',b=>b.reviewReceipt.review.accepted=99,422],
 ['excluded evidence',b=>{b.reviewInput.evidence[0].independentReviewAsserted=false;b.reviewReceipt.review=reviewHypothesis(b.reviewInput)},422],
 ['real mode not commissioned',b=>b.mode='real',422]
])test(name,async()=>{const s=setup();change(s.b);assert.equal((await s.call()).status,status);assert.equal(s.events.length,0)});
test('commit-time revocation denies even after successful preflight',async()=>{const s=setup();s.race(b=>b.reviewActorActive=false);assert.equal((await s.call()).status,403);assert.equal(s.events.length,0)});
test('commit-time source change conflicts even after successful preflight',async()=>{const s=setup();s.race(b=>b.currentSourceRevision='v2');assert.equal((await s.call()).status,409);assert.equal(s.events.length,0)});
test('two same-revision competing requests admit one only in fixture adapter',async()=>{const s=setup();const responses=await Promise.all([s.call(),s.call({...body,requestId:'30000000-0000-0000-0000-000000000002'})]);assert.deepEqual(responses.map(r=>r.status).sort(),[200,409]);assert.equal(s.events.length,1)});
