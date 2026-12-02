/** Offline decision-support for the existing living hypothesis lifecycle.
 * Input review and provenance are assertions, not authenticated scientific evidence.
 * No model, database, lifecycle mutation or confidence recalibration.
 */
import { canTransition } from './evolution.js';
export const HYPOTHESIS_REVIEW_REVISION = 'evidence-review-v0.1.0';
const states = new Set(['EMERGING','LIVING','CONTESTED','DORMANT','DEAD','REBORN']);
const text = v => typeof v === 'string' && v.trim().length > 0 && v.length <= 2000;
const utc = v => typeof v === 'string' && Number.isFinite(Date.parse(v)) && new Date(v).toISOString() === v;
const distinct = xs => new Set(xs).size === xs.length;
export function reviewHypothesis({hypothesis, evidence, reviewAt, protocolReference, mode} = {}) {
 const reject = reason => ({kind:'unavailable',revision:HYPOTHESIS_REVIEW_REVISION,reason});
 if (!['synthetic_fixture','review_asserted'].includes(mode) || !text(protocolReference) || !utc(reviewAt) ||
     !hypothesis || !text(hypothesis.id) || !text(hypothesis.statement) || !states.has(hypothesis.state) ||
     !Number.isSafeInteger(hypothesis.generation) || hypothesis.generation < 0 || !utc(hypothesis.lockedAt) ||
     hypothesis.lockedAt > reviewAt || !Array.isArray(hypothesis.falsifiers) ||
     !hypothesis.falsifiers.length || !hypothesis.falsifiers.every(text) ||
     !distinct(hypothesis.falsifiers) || !Array.isArray(hypothesis.assumptions) || !hypothesis.assumptions.every(text) ||
     !Array.isArray(evidence) || evidence.length > 100) return reject('invalid_review_contract');
 if (evidence.some(e=>!e||!text(e.id)) || !distinct(evidence.map(e=>e.id))) return reject('duplicate_or_missing_evidence_id');
 const sourceCounts = new Map();
 for(const e of evidence) if(text(e.rawReference)) sourceCounts.set(e.rawReference,(sourceCounts.get(e.rawReference)||0)+1);
 const rows=evidence.map(e=>{
   const exclude=reason=>({id:e.id,kind:'excluded',reason});
   if(e.hypothesisId!==hypothesis.id||e.generation!==hypothesis.generation) return exclude('wrong_hypothesis_revision');
   if(!text(e.rawReference)||sourceCounts.get(e.rawReference)!==1) return exclude('missing_or_repeated_source_record');
   if(!['SUPPORTS','CONTRADICTS','NEUTRAL'].includes(e.polarity)||!['OBSERVATION','SOURCE','TOOL_RESULT'].includes(e.basis)||
      !text(e.reviewerReference)||e.independentReviewAsserted!==true||!text(e.summary)) return exclude('unqualified_evidence');
   if(!utc(e.availableAt)||!utc(e.reviewedAt)||e.availableAt<hypothesis.lockedAt||
      e.reviewedAt<e.availableAt||e.reviewedAt>reviewAt) return exclude('invalid_review_chronology');
   const falsifierMatched=e.polarity==='CONTRADICTS' && text(e.falsifier) && hypothesis.falsifiers.includes(e.falsifier);
   return {id:e.id,kind:'reviewed_assertion',polarity:e.polarity,rawReference:e.rawReference,
     reviewerReference:e.reviewerReference,falsifierMatched,summary:e.summary};
 });
 const accepted=rows.filter(r=>r.kind==='reviewed_assertion');
 const supporting=accepted.filter(r=>r.polarity==='SUPPORTS');
 const contradicting=accepted.filter(r=>r.polarity==='CONTRADICTS');
 const matched=contradicting.filter(r=>r.falsifierMatched);
 let recommendation='retain_and_review';
 let proposedState=null;
 if(hypothesis.state==='DEAD'){
   recommendation=supporting.length?'consider_rebirth_only_after_changed_assumptions_and_new_identity':'retain_fossil';
 }else if(contradicting.length){
   recommendation=matched.length?'review_predeclared_falsifier_before_retirement':'investigate_contradiction';
   if(canTransition(hypothesis.state,'CONTESTED')) proposedState='CONTESTED';
 }else if(supporting.length) recommendation='review_support_without_automatic_promotion';
 return {kind:'review',revision:HYPOTHESIS_REVIEW_REVISION,mode,protocolReference,reviewAt,
   hypothesisId:hypothesis.id,generation:hypothesis.generation,originalState:hypothesis.state,
   recommendation,proposedState,submitted:rows.length,accepted:accepted.length,excluded:rows.length-accepted.length,
   supporting:supporting.length,contradicting:contradicting.length,matchedFalsifiers:matched.length,rows,
   limitation:'Review assertions only; no proof of independence, factual validity, confidence calibration, scientific falsification or lifecycle change. Existing live engine is unchanged.'};
}
