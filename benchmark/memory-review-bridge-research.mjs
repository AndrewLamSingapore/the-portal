// Research-only synthetic bridge. No route, hosted identity provider or live database adapter.
export function createMemoryReviewBridge({authenticate,loadBinding,commitBinding,reviewHypothesis,now}={}){
 if([authenticate,loadBinding,commitBinding,reviewHypothesis,now].some(x=>typeof x!=="function"))throw new TypeError("server dependencies required");
 const uuid=v=>typeof v==="string"&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
 const id=v=>typeof v==="string"&&/^[A-Za-z0-9:_-]{1,128}$/.test(v);
 const nat=v=>Number.isSafeInteger(v)&&v>=0&&v<=1000;
 const utc=v=>typeof v==="string"&&Number.isFinite(Date.parse(v))&&new Date(v).toISOString()===v;
 const exact=(v,keys)=>v&&typeof v==="object"&&!Array.isArray(v)&&Object.keys(v).length===keys.length&&keys.every(k=>Object.hasOwn(v,k));
 const canon=x=>x===null||typeof x!=="object"?x:Array.isArray(x)?x.map(canon):Object.fromEntries(Object.keys(x).sort().map(k=>[k,canon(x[k])]));
 const same=(a,b)=>JSON.stringify(canon(a))===JSON.stringify(canon(b));
 const reply=(status,body)=>({status,body});
 return async ({authorization,body}={})=>{
  const token=typeof authorization==="string"&&authorization.length<=8192&&/^Bearer ([^\s]+)$/.exec(authorization);
  if(!token)return reply(401,{error:"authentication_required"});
  try{
   const actor=await authenticate(token[1]);
   if(!uuid(actor?.id))return reply(401,{error:"invalid_session"});
   if(!exact(body,["scopeId","bindingId","requestId","expectedRevision"])||!id(body.scopeId)||!id(body.bindingId)||!uuid(body.requestId)||!nat(body.expectedRevision))return reply(400,{error:"invalid_request"});
   const request={actorId:actor.id,...body};
   const b=await loadBinding(request);
   if(!b||b.allowed!==true||b.actorId!==actor.id||b.scopeId!==body.scopeId||b.bindingId!==body.bindingId)return reply(403,{error:"memory_not_authorized"});
   const r=b.reviewReceipt,f=b.failureAssessment,e=b.reviewInput?.evidence;
   // A reviewed SUPPORTS/CONTRADICTS assertion is not itself an operational failure.
   // A separate server-owned synthetic classification must bind the exact evidence row.
   if(b.mode!=="synthetic_fixture"||b.active!==true||!id(b.sourceRevision)||b.sourceRevision!==b.currentSourceRevision||
      b.reviewInput?.mode!=="synthetic_fixture"||!r||!uuid(r.request_id)||!nat(r.revision)||r.revision<1||
      !uuid(b.reviewActorId)||b.reviewActorActive!==true||!id(b.reviewId)||!Array.isArray(e)||
      !f||f.kind!=="documented_test_failure"||f.mode!=="synthetic_fixture"||f.active!==true||
      !id(f.assessmentId)||!id(f.testId)||!id(f.evidenceId)||!id(f.rawRef)||!id(f.reviewerRef)||
      f.scopeId!==body.scopeId||f.sourceRevision!==b.sourceRevision||f.reviewRequestId!==r.request_id||
      f.reviewRevision!==r.revision||f.reviewId!==b.reviewId||f.generation!==b.reviewInput.hypothesis?.generation||
      !utc(f.assessedAt)||!utc(b.reviewInput.reviewAt)||f.assessedAt<b.reviewInput.reviewAt||Date.parse(f.assessedAt)>now())
    return reply(422,{error:"memory_binding_unqualified"});
   const recomputed=reviewHypothesis(b.reviewInput);
   if(recomputed.kind!=="review"||!same(recomputed,r.review))return reply(422,{error:"review_receipt_mismatch"});
   const inputRows=e.filter(x=>x.id===f.evidenceId);
   const resultRows=recomputed.rows.filter(x=>x.id===f.evidenceId&&x.kind==="reviewed_assertion");
   if(inputRows.length!==1||resultRows.length!==1||inputRows[0].rawReference!==f.rawRef||resultRows[0].rawReference!==f.rawRef||
      !utc(inputRows[0].availableAt)||!utc(inputRows[0].reviewedAt))return reply(422,{error:"evidence_not_qualified"});
   const memoryRecord={receiptId:f.assessmentId,scope:body.scopeId,revision:f.generation,sourceRevision:b.sourceRevision,testId:f.testId,kind:f.kind,availableAt:inputRows[0].availableAt,reviewedAt:f.assessedAt,rawRef:f.rawRef,reviewerRef:f.reviewerRef};
   // The adapter MUST lock and revalidate this entire server-owned binding,
   // including both actors, source, immutable receipt and classification,
   // in the same transaction as the memory append. A preflight is not authorization.
   const outcome=await commitBinding({request,binding:canon(b),memoryRecord});
   if(outcome?.kind==="denied")return reply(403,{error:"memory_not_authorized"});
   if(outcome?.kind==="conflict")return reply(409,{error:"memory_commit_conflict"});
   if(!["committed","replay"].includes(outcome?.kind)||!nat(outcome.sequence)||outcome.sequence!==body.expectedRevision+1||outcome.receiptId!==memoryRecord.receiptId)return reply(503,{error:"memory_commit_unavailable"});
   return reply(200,{kind:outcome.kind,sequence:outcome.sequence,receiptId:outcome.receiptId,mode:"synthetic_fixture",scientificVerdict:null,executionAllowed:false});
  }catch{return reply(503,{error:"memory_service_unavailable"})}
 };
}
