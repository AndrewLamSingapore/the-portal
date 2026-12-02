import test from 'node:test';
import assert from 'node:assert/strict';
import {reviewHypothesis} from '../lib/hypothesis-review.js';
const t=h=>new Date(Date.UTC(2026,11,2,h)).toISOString();
const hypothesis={id:'HYP-FIXTURE',generation:2,statement:'Fictional mechanism',state:'LIVING',lockedAt:t(0),assumptions:['A'],falsifiers:['Expected response absent']};
const protocol={mode:'synthetic_fixture',protocolReference:'fixture protocol',reviewAt:t(4),hypothesis};
const e=(id,polarity,extra={})=>({id,hypothesisId:hypothesis.id,generation:2,rawReference:'record-'+id,polarity,basis:'OBSERVATION',reviewerReference:'fictional reviewer',independentReviewAsserted:true,summary:'fictional evidence',availableAt:t(1),reviewedAt:t(2),...extra});
test('support cannot promote and contradiction cannot silently retire a hypothesis',()=>{
 const h=structuredClone(hypothesis);
 const r=reviewHypothesis({...protocol,evidence:[e('a','SUPPORTS'),e('b','CONTRADICTS',{falsifier:hypothesis.falsifiers[0]})]});
 assert.equal(r.recommendation,'review_predeclared_falsifier_before_retirement');
 assert.equal(r.proposedState,'CONTESTED');
 assert.equal(r.supporting,1);assert.equal(r.matchedFalsifiers,1);
 assert.deepEqual(hypothesis,h);
 const only=reviewHypothesis({...protocol,evidence:[e('a','SUPPORTS')]});
 assert.equal(only.proposedState,null);
});
test('rejects future, wrong revision, unreviewed and repeated source assertions',()=>{
 const r=reviewHypothesis({...protocol,evidence:[e('a','SUPPORTS',{reviewedAt:t(5)}),e('b','SUPPORTS',{generation:3}),e('c','SUPPORTS',{independentReviewAsserted:false}),e('d','SUPPORTS',{rawReference:'repeat'}),e('f','CONTRADICTS',{rawReference:'repeat'})]});
 assert.equal(r.accepted,0);assert.equal(r.excluded,5);
 assert.equal(reviewHypothesis({...protocol,evidence:[e('a','NEUTRAL'),e('a','NEUTRAL')]}).kind,'unavailable');
});
test('fossils require a separate changed-assumption and new identity review',()=>{
 const r=reviewHypothesis({...protocol,hypothesis:{...hypothesis,state:'DEAD'},evidence:[e('a','SUPPORTS')]});
 assert.equal(r.recommendation,'consider_rebirth_only_after_changed_assumptions_and_new_identity');assert.equal(r.proposedState,null);
});
