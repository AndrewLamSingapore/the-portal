// Persistent-memory Phase I, research-only synthetic reference.
// Trusted adapter and receipt registry are injected fixtures, NOT authentication.
// The canonical anchor detects fixture damage only if independently trusted;
// it is not a signature or a durable production checkpoint. No live imports.
export function createFixtureMemory({load,compareAndSwap,lookupReceipt,now}){
 const id=x=>typeof x==="string"&&/^[A-Za-z0-9:_-]{1,128}$/.test(x);
 const time=x=>Number.isSafeInteger(x)&&x>=0;
 const clone=x=>JSON.parse(JSON.stringify(x));
 const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
 const exact=(o,keys)=>o&&typeof o==="object"&&!Array.isArray(o)&&Object.keys(o).length===keys.length&&keys.every(k=>Object.hasOwn(o,k));
 const fields=["receiptId","scope","revision","sourceRevision","testId","kind","availableAt","reviewedAt","rawRef","reviewerRef"];
 const normalized=r=>{if(!exact(r,fields)||!["receiptId","scope","sourceRevision","testId","rawRef","reviewerRef"].every(k=>id(r[k]))||!time(r.revision)||r.kind!=="documented_test_failure"||!time(r.availableAt)||!time(r.reviewedAt)||r.reviewedAt<r.availableAt)return null;return Object.fromEntries(fields.map(k=>[k,r[k]]))};
 const unavailable=reason=>({kind:"unavailable",reason});
 const snapshot=()=>{const s=load();if(!s||!Array.isArray(s.events)||s.events.length>100||s.revision!==s.events.length||s.anchor!==JSON.stringify(s.events))return null;
 const reqs=new Set(),receipts=new Set();let last=-1;
 for(let i=0;i<s.events.length;i++){const e=s.events[i];if(!exact(e,["sequence","requestId","expectedRevision","admittedAt","record"])||e.sequence!==i+1||e.expectedRevision!==i||!id(e.requestId)||!time(e.admittedAt)||e.admittedAt<last||reqs.has(e.requestId)||!normalized(e.record)||!same(e.record,normalized(e.record))||e.record.reviewedAt>e.admittedAt||receipts.has(e.record.receiptId))return null;reqs.add(e.requestId);receipts.add(e.record.receiptId);last=e.admittedAt}return clone(s)};
 const trusted=receiptId=>{const r=lookupReceipt(receiptId);const n=normalized(r?.record);return r?.active===true&&r?.sourceCurrent===true&&n?.receiptId===receiptId?n:null};
 return {
 append(request){
  try{if(!exact(request,["requestId","receiptId","expectedRevision"])||!id(request.requestId)||!id(request.receiptId)||!time(request.expectedRevision))return unavailable("invalid_request");
   const s=snapshot(),at=now();if(!s||!time(at)||at<(s.events.at(-1)?.admittedAt??0))return unavailable("invalid_store_or_clock");
   const r=trusted(request.receiptId);if(!r||r.reviewedAt>at)return unavailable("receipt_not_qualified");
   const replay=s.events.find(e=>e.requestId===request.requestId);
   if(replay)return replay.expectedRevision===request.expectedRevision&&same(replay.record,r)?{kind:"replay",event:clone(replay)}:unavailable("request_conflict");
   if(s.events.some(e=>e.record.receiptId===request.receiptId))return unavailable("receipt_already_admitted");
   if(request.expectedRevision!==s.revision)return unavailable("stale_revision");
   if(s.events.length>=100)return unavailable("fixture_capacity");
   const event={sequence:s.revision+1,requestId:request.requestId,expectedRevision:s.revision,admittedAt:at,record:r};
   const events=[...s.events,event],next={revision:events.length,events,anchor:JSON.stringify(events)};
   if(!compareAndSwap(s.revision,s.anchor,clone(next)))return unavailable("commit_conflict");
   return {kind:"committed",event:clone(event)};
  }catch{return unavailable("store_unavailable")}
 },
 read(query){
  try{const at=now();if(!exact(query,["scope","revision","sourceRevision","cutoff"])||!id(query.scope)||!id(query.sourceRevision)||!time(query.revision)||!time(query.cutoff)||!time(at)||query.cutoff>at)return unavailable("invalid_query");
   const s=snapshot();if(!s)return unavailable("invalid_store");
   if(at<(s.events.at(-1)?.admittedAt??0))return unavailable("invalid_store_or_clock");
   const records=[],excluded=[];
   for(const e of s.events){const r=e.record;
    // Do not expose identifiers, counts or lookup side effects for records outside the query boundary.
    if(r.scope!==query.scope||r.revision!==query.revision||r.sourceRevision!==query.sourceRevision||e.admittedAt>=query.cutoff||r.reviewedAt>=query.cutoff)continue;
    const current=trusted(r.receiptId);let reason=null;
    if(!current||!same(current,r))reason="receipt_revoked_or_changed";
    if(reason){excluded.push({receiptId:r.receiptId,reason});continue}
    records.push({id:r.receiptId,scope:r.scope,revision:r.revision,sourceRevision:r.sourceRevision,testId:r.testId,kind:r.kind,availableAt:r.availableAt,rawRef:r.rawRef,fixtureReviewed:true});
   }
   return {kind:"synthetic_memory",records,excluded,productionMutation:false};
  }catch{return unavailable("store_unavailable")}
 }
 };
}
export function fixtureAdapter(seed={revision:0,events:[],anchor:"[]"}){
 let state=JSON.parse(JSON.stringify(seed)),fail=false;
 return {load:()=>JSON.parse(JSON.stringify(state)),compareAndSwap:(revision,anchor,next)=>{if(fail||state.revision!==revision||state.anchor!==anchor)return false;state=JSON.parse(JSON.stringify(next));return true},failNext:()=>{fail=true},tamper:fn=>{fn(state)}};
}
