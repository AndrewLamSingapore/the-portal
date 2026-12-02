import test from 'node:test';
import assert from 'node:assert/strict';
import {createHypothesisReviewService} from '../lib/hypothesis-review-service.js';
const actorId='10000000-0000-0000-0000-000000000001',requestId='20000000-0000-0000-0000-000000000001';
const body={reviewId:'review-a',requestId,expectedRevision:0};
const input={mode:'synthetic_fixture',protocolReference:'fixture',reviewAt:'2026-12-02T01:00:00.000Z',hypothesis:{id:'HYP-A',generation:1,statement:'Fictional claim',state:'LIVING',lockedAt:'2026-12-02T00:00:00.000Z',falsifiers:['Absent response'],assumptions:[]},evidence:[]};
const record={actorId,reviewId:body.reviewId,allowed:true,sourceRevision:'locked-1',currentRevision:0,input};
function setup(overrides={}){
 let commits=0,loads=0;
 const service=createHypothesisReviewService({authenticate:async token=>token==='fixture-token'?{id:actorId}:null,loadAuthorizedReview:async()=>{loads++;return structuredClone(record)},appendAuthorizedReview:async args=>{commits++;assert.equal(args.actorId,actorId);assert.equal(args.sourceRevision,'locked-1');assert.equal(args.result.kind,'review');return {kind:'committed',receipt:{revision:1,request_id:requestId,review:args.result}}},...overrides});
 return {invoke:(b=body,authorization='Bearer fixture-token')=>service({body:b,authorization}),counts:()=>({commits,loads})};
}
test('reference-only authenticated review uses server-owned source and commits computed result',async()=>{
 const s=setup();const r=await s.invoke();assert.equal(r.status,200);assert.equal(r.body.review.hypothesisId,'HYP-A');assert.deepEqual(s.counts(),{commits:1,loads:1});
});
test('unauthenticated, forged result and unauthorized references never reach append',async()=>{
 const s=setup();assert.equal((await s.invoke(body,'Bearer wrong')).status,401);assert.equal((await s.invoke({...body,result:{kind:'review'}})).status,400);assert.deepEqual(s.counts(),{commits:0,loads:0});
 const foreign=setup({loadAuthorizedReview:async()=>({...record,actorId:'other'})});assert.equal((await foreign.invoke()).status,403);
});
test('stale source and commit-time revocation are refused; replay binds actor and request',async()=>{
 assert.equal((await setup({loadAuthorizedReview:async()=>({...record,currentRevision:1})}).invoke()).status,409);
 assert.equal((await setup({appendAuthorizedReview:async()=>({kind:'denied'})}).invoke()).status,403);
 const replay={actorId,reviewId:body.reviewId,requestId,expectedRevision:0,receipt:{revision:1,request_id:requestId}};
 const s=setup({loadAuthorizedReview:async()=>({...record,currentRevision:3,replay})});assert.deepEqual((await s.invoke()).body,replay.receipt);assert.equal(s.counts().commits,0);
 assert.equal((await setup({loadAuthorizedReview:async()=>({...record,replay:{...replay,expectedRevision:2}})}).invoke()).status,409);
});
test('asserted real input remains disabled and failures are sanitized',async()=>{
 assert.equal((await setup({loadAuthorizedReview:async()=>({...record,input:{...input,mode:'review_asserted'}})}).invoke()).status,422);
 const r=await setup({appendAuthorizedReview:async()=>{throw Error('private detail')}}).invoke();assert.deepEqual(r,{status:503,body:{error:'review_service_unavailable'}});
});
