import test from 'node:test';
import assert from 'node:assert/strict';
import {compareHypotheses} from '../lib/competing-hypotheses.js';
const t=h=>new Date(Date.UTC(2026,11,2,h)).toISOString();
const candidate=(id,outcome)=>({hypothesis:{id,generation:1,statement:'Fictional mechanism '+id,state:'LIVING',lockedAt:t(0),assumptions:[],falsifiers:['Declared falsifier']},predictions:[{testId:'test-1',expectedOutcome:outcome},{testId:'test-2',expectedOutcome:'steady'}]});
const obs=(id,testId,outcome,extra={})=>({id,testId,outcome,rawReference:'raw-'+id,summary:'Fictional observation',reviewerReference:'fictional reviewer',independentReviewAsserted:true,basis:'OBSERVATION',availableAt:t(1),reviewedAt:t(2),...extra});
const plan={mode:'synthetic_fixture',protocolReference:'fixture',lockedAt:t(0),reviewAt:t(3),candidates:[candidate('HYP-A','rise'),candidate('HYP-B','fall')]};
test('matched evidence distinguishes explanations without declaring a winner or mutating inputs',()=>{
 const original=structuredClone(plan);
 const r=compareHypotheses({...plan,observations:[obs('a','test-1','rise'),obs('b','test-2','steady')]});
 assert.equal(r.status,'completed_matched_comparison');assert.equal(r.qualifiedTests,2);
 assert.deepEqual(r.reports.map(x=>[x.matches,x.mismatches]),[[2,0],[1,1]]);
 assert.deepEqual(r.contrasts[0].matchingHypotheses,['HYP-A']);assert.deepEqual(plan,original);
});
test('missing, repeated and future observations cannot produce a complete comparison',()=>{
 const r=compareHypotheses({...plan,observations:[obs('a','test-1','rise'),obs('b','test-1','fall'),obs('c','test-2','steady',{availableAt:t(4),reviewedAt:t(4)})]});
 assert.equal(r.status,'incomplete_matched_plan');assert.equal(r.qualifiedTests,0);assert.equal(r.excluded.length,3);
});
test('unmatched test plans and real assertions fail closed',()=>{
 const altered=structuredClone(plan);altered.candidates[1].predictions.pop();
 assert.equal(compareHypotheses({...altered,observations:[]}).reason,'unmatched_test_plan');
 assert.equal(compareHypotheses({...plan,mode:'review_asserted',observations:[]}).kind,'unavailable');
});
test('agreement is not a discriminating result',()=>{
 const r=compareHypotheses({...plan,candidates:[candidate('HYP-A','rise'),candidate('HYP-B','rise')],observations:[obs('a','test-1','rise'),obs('b','test-2','steady')]});
 assert.equal(r.status,'no_discriminating_observation');
});

test('pair diagnostic prioritizes missing tests by unresolved categorical distinctions',()=>{
 const c=candidate('HYP-C','steady');c.predictions[1].expectedOutcome='changing';
 const r=compareHypotheses({...plan,candidates:[...plan.candidates,c],observations:[]});
 assert.equal(r.planDiagnostics.totalPairs,3);
 assert.equal(r.planDiagnostics.distinguishablePairs,3);
 assert.deepEqual(r.planDiagnostics.nextTest,{testId:'test-1',unresolvedPairsSplit:3});
 assert.deepEqual(r.planDiagnostics.pendingTests,[{testId:'test-1',unresolvedPairsSplit:3},{testId:'test-2',unresolvedPairsSplit:2}]);
});
test('a match to neither prediction is not a pair contrast; missing test ranking is deterministic',()=>{
 const c=candidate('HYP-C','rise');c.predictions[1].expectedOutcome='changing';
 const r=compareHypotheses({...plan,candidates:[...plan.candidates,c],observations:[obs('a','test-1','unknown')]});
 assert.equal(r.planDiagnostics.observedContrastPairs,0);
 assert.deepEqual(r.planDiagnostics.nextTest,{testId:'test-2',unresolvedPairsSplit:2});
 const equal=compareHypotheses({...plan,candidates:[candidate('HYP-A','rise'),candidate('HYP-B','rise')],observations:[]});
 assert.deepEqual(equal.planDiagnostics.indistinguishablePairs,[['HYP-A','HYP-B']]);
 assert.equal(equal.planDiagnostics.nextTest,null);
});
test('qualified contrasts remove already distinguished pairs from next-test ranking',()=>{
 const c=candidate('HYP-C','rise');c.predictions[1].expectedOutcome='changing';
 const r=compareHypotheses({...plan,candidates:[...plan.candidates,c],observations:[obs('a','test-1','rise')]});
 assert.equal(r.planDiagnostics.observedContrastPairs,2);
 assert.deepEqual(r.planDiagnostics.nextTest,{testId:'test-2',unresolvedPairsSplit:1});
 const full=compareHypotheses({...plan,observations:[obs('a','test-1','rise'),obs('b','test-2','steady')]});
 assert.equal(full.planDiagnostics.observedContrastPairs,1);
 assert.equal(full.planDiagnostics.nextTest,null);
});

test('a complete plan that contradicts every candidate is not a discriminating result',()=>{
 const r=compareHypotheses({...plan,observations:[obs('a','test-1','unknown'),obs('b','test-2','changing')]});
 assert.equal(r.status,'no_discriminating_observation');
 assert.equal(r.qualifiedTests,2);
 assert.equal(r.planDiagnostics.observedContrastPairs,0);
 assert.deepEqual(r.contrasts,[]);
 assert.deepEqual(r.unmatchedPredictionTests.map(x=>x.testId),['test-1','test-2']);
 assert.deepEqual(r.reports.map(x=>[x.matches,x.mismatches]),[[0,2],[0,2]]);
});
test('a genuine contrast and an unmatched outcome are reported separately',()=>{
 const r=compareHypotheses({...plan,observations:[obs('a','test-1','rise'),obs('b','test-2','changing')]});
 assert.equal(r.status,'completed_matched_comparison');
 assert.deepEqual(r.contrasts.map(x=>x.testId),['test-1']);
 assert.deepEqual(r.unmatchedPredictionTests.map(x=>x.testId),['test-2']);
 assert.equal(r.planDiagnostics.observedContrastPairs,1);
});
