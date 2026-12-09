/** Matched, preregistered comparison of competing explanations.
 * Uses the existing evidence reviewer. Synthetic fixtures only.
 * Does not estimate truth, posterior probabilities, or change lifecycle state.
 */
import {reviewHypothesis} from './hypothesis-review.js';
export const COMPARISON_REVISION='matched-hypothesis-comparison-v0.2.0';
const text=v=>typeof v==='string'&&v.trim().length>0&&v.length<=2000;
const utc=v=>typeof v==='string'&&Number.isFinite(Date.parse(v))&&new Date(v).toISOString()===v;
const unique=a=>new Set(a).size===a.length;

// Count distinguishable pairs, not probability or truth. A qualified
// observation resolves a pair for this diagnostic only when exactly one
// prediction matches; an outcome matching neither does not resolve it.
function planDiagnostics(candidates,testIds,accepted){
 const predictions=candidates.map(c=>new Map(c.predictions.map(p=>[p.testId,p.expectedOutcome])));
 const observed=new Map(accepted.map(o=>[o.testId,o.outcome]));
 const pairs=[];
 for(let i=0;i<candidates.length;i++){
  for(let j=i+1;j<candidates.length;j++){
   const differing=testIds.filter(id=>predictions[i].get(id)!==predictions[j].get(id));
   const contrasted=differing.some(id=>observed.has(id)&&
    ((observed.get(id)===predictions[i].get(id))!==(observed.get(id)===predictions[j].get(id))));
   pairs.push({hypothesisIds:[candidates[i].hypothesis.id,candidates[j].hypothesis.id],
    differingTests:differing,observedContrast:contrasted});
  }
 }
 const pending=testIds.filter(id=>!observed.has(id)).map(testId=>({
  testId,unresolvedPairsSplit:pairs.filter(p=>!p.observedContrast&&p.differingTests.includes(testId)).length
 })).sort((a,b)=>b.unresolvedPairsSplit-a.unresolvedPairsSplit||(a.testId<b.testId?-1:a.testId>b.testId?1:0));
 return {totalPairs:pairs.length,distinguishablePairs:pairs.filter(p=>p.differingTests.length>0).length,
  observedContrastPairs:pairs.filter(p=>p.observedContrast).length,
  indistinguishablePairs:pairs.filter(p=>!p.differingTests.length).map(p=>p.hypothesisIds),
  pendingTests:pending,nextTest:pending[0]?.unresolvedPairsSplit>0?pending[0]:null,
  limitation:'Counts of categorical pair distinctions only; not information gain, probability, evidence independence, test feasibility or truth.'};
}
export function compareHypotheses({mode,protocolReference,lockedAt,reviewAt,candidates,observations}={}){
 const unavailable=reason=>({kind:'unavailable',revision:COMPARISON_REVISION,reason});
 if(mode!=='synthetic_fixture'||!text(protocolReference)||!utc(lockedAt)||!utc(reviewAt)||lockedAt>=reviewAt||
    !Array.isArray(candidates)||candidates.length<2||candidates.length>8||
    !Array.isArray(observations)||observations.length>100)return unavailable('invalid_comparison_contract');
 if(candidates.some(c=>!c||!c.hypothesis||!text(c.hypothesis.id)||c.hypothesis.lockedAt!==lockedAt||
    !Array.isArray(c.predictions)||!c.predictions.length||c.predictions.length>100||
    c.predictions.some(p=>!p||!text(p.testId)||!text(p.expectedOutcome))||
    !unique(c.predictions.map(p=>p.testId)))||!unique(candidates.map(c=>c.hypothesis.id)))return unavailable('invalid_candidate_set');
 const testIds=candidates[0].predictions.map(p=>p.testId).sort();
 if(candidates.some(c=>JSON.stringify(c.predictions.map(p=>p.testId).sort())!==JSON.stringify(testIds)))return unavailable('unmatched_test_plan');
 if(observations.some(o=>!o||!text(o.id))||!unique(observations.map(o=>o.id)))return unavailable('duplicate_observation_id');
 const counts=new Map(),refs=new Map();
 for(const o of observations){counts.set(o.testId,(counts.get(o.testId)||0)+1);refs.set(o.rawReference,(refs.get(o.rawReference)||0)+1);}
 const accepted=[],excluded=[];
 for(const o of observations){
   const reject=reason=>excluded.push({id:o.id,testId:o.testId,reason});
   if(!testIds.includes(o.testId)||counts.get(o.testId)!==1||!text(o.rawReference)||refs.get(o.rawReference)!==1){reject('unplanned_or_ambiguous_observation');continue;}
   if(!text(o.outcome)||!text(o.summary)||!text(o.reviewerReference)||o.independentReviewAsserted!==true||
      !['OBSERVATION','SOURCE','TOOL_RESULT'].includes(o.basis)||!utc(o.availableAt)||!utc(o.reviewedAt)||
      o.availableAt<=lockedAt||o.reviewedAt<o.availableAt||o.reviewedAt>reviewAt){reject('unqualified_observation');continue;}
   accepted.push(o);
 }
 const reports=[];
 for(const c of candidates){
   const outcomes=accepted.map(o=>{
     const p=c.predictions.find(p=>p.testId===o.testId);
     // Exact predeclared categorical match, not semantic interpretation.
     const polarity=o.outcome===p.expectedOutcome?'SUPPORTS':'CONTRADICTS';
     return {id:o.id,hypothesisId:c.hypothesis.id,generation:c.hypothesis.generation,rawReference:o.rawReference,
       polarity,basis:o.basis,summary:o.summary,reviewerReference:o.reviewerReference,
       independentReviewAsserted:true,availableAt:o.availableAt,reviewedAt:o.reviewedAt};
   });
   const review=reviewHypothesis({mode,protocolReference,reviewAt,hypothesis:c.hypothesis,evidence:outcomes});
   if(review.kind!=='review'||review.accepted!==accepted.length)return unavailable('candidate_review_unqualified');
   reports.push({hypothesisId:c.hypothesis.id,generation:c.hypothesis.generation,matches:review.supporting,
     mismatches:review.contradicting,review});
 }
 // A difference between predictions is not an observed contrast unless the
 // outcome actually matches some but not all candidates. Preserve outcomes
 // that match none separately, rather than implying a discriminating result.
 const evaluated=accepted.map(o=>({testId:o.testId,observationId:o.id,outcome:o.outcome,
   matchingHypotheses:candidates.filter(c=>c.predictions.find(p=>p.testId===o.testId).expectedOutcome===o.outcome).map(c=>c.hypothesis.id)}));
 const contrasts=evaluated.filter(o=>o.matchingHypotheses.length>0&&o.matchingHypotheses.length<candidates.length);
 const unmatchedPredictionTests=evaluated.filter(o=>o.matchingHypotheses.length===0);
 const completed=accepted.length===testIds.length;
 const status=!completed?'incomplete_matched_plan':!contrasts.length?'no_discriminating_observation':'completed_matched_comparison';
 return {kind:'comparison',revision:COMPARISON_REVISION,mode,protocolReference,lockedAt,reviewAt,status,
  plannedTests:testIds.length,qualifiedTests:accepted.length,missingTests:testIds.filter(t=>!accepted.some(o=>o.testId===t)),
  reports,contrasts,unmatchedPredictionTests,excluded,planDiagnostics:planDiagnostics(candidates,testIds,accepted),limitation:'Synthetic categorical prediction matches, not statistical superiority, scientific falsification or independent validation. No winner is selected; no confidence, state or fossil mutation.'};
}
