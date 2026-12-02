/** Phase III reference-only service candidate. No route or production adapter.
 * Authenticate and authorize via injected SERVER-owned dependencies. The adapter
 * must atomically recheck authorization and source revision on append.
 * Only isolated synthetic review records are admitted in this implementation.
 */
import {reviewHypothesis} from './hypothesis-review.js';
const uuid=v=>typeof v==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
const id=v=>typeof v==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(v);
const int=v=>Number.isSafeInteger(v)&&v>=0&&v<2147483647;
const exact=(v,keys)=>v&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).length===keys.length&&keys.every(k=>Object.hasOwn(v,k));
const reply=(status,body)=>({status,body});
export function createHypothesisReviewService({authenticate,loadAuthorizedReview,appendAuthorizedReview}={}){
 if([authenticate,loadAuthorizedReview,appendAuthorizedReview].some(f=>typeof f!=='function'))throw new TypeError('server dependencies required');
 return async ({authorization,body}={})=>{
  const match=typeof authorization==='string'&&authorization.length<=8192&&/^Bearer ([^\s]+)$/.exec(authorization);
  if(!match)return reply(401,{error:'authentication_required'});
  try{
   const actor=await authenticate(match[1]);
   if(!uuid(actor?.id))return reply(401,{error:'invalid_session'});
   if(!exact(body,['reviewId','requestId','expectedRevision'])||!id(body.reviewId)||!uuid(body.requestId)||!int(body.expectedRevision))return reply(400,{error:'invalid_request'});
   const request={reviewId:body.reviewId,requestId:body.requestId,expectedRevision:body.expectedRevision};
   const record=await loadAuthorizedReview({actorId:actor.id,...request});
   if(!record||record.actorId!==actor.id||record.reviewId!==request.reviewId||record.allowed!==true)return reply(403,{error:'review_not_authorized'});
   if(!id(record.sourceRevision))return reply(503,{error:'review_source_unavailable'});
   if(record.replay){
    if(record.replay.actorId!==actor.id||record.replay.reviewId!==request.reviewId||record.replay.requestId!==request.requestId||record.replay.expectedRevision!==request.expectedRevision)return reply(409,{error:'conflicting_review_replay'});
    return reply(200,record.replay.receipt);
   }
   if(record.currentRevision!==request.expectedRevision)return reply(409,{error:'stale_review_revision'});
   if(record.input?.mode!=='synthetic_fixture')return reply(422,{error:'synthetic_fixture_required'});
   const result=reviewHypothesis(record.input);
   if(result.kind!=='review')return reply(422,{error:'review_input_unqualified'});
   const committed=await appendAuthorizedReview({actorId:actor.id,...request,sourceRevision:record.sourceRevision,input:record.input,result});
   if(committed?.kind==='denied')return reply(403,{error:'review_not_authorized'});
   if(committed?.kind==='conflict')return reply(409,{error:'review_commit_conflict'});
   if(committed?.kind!=='committed'||committed.receipt?.revision!==request.expectedRevision+1||committed.receipt?.request_id!==request.requestId)return reply(503,{error:'review_commit_unavailable'});
   return reply(200,committed.receipt);
  }catch{return reply(503,{error:'review_service_unavailable'});}
 };
}
