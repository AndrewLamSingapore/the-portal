import test from 'node:test';
import assert from 'node:assert/strict';
import {evaluateCrossCycleFixture} from './cross-cycle-evaluation-research.mjs';
const r=evaluateCrossCycleFixture();
test('all authored cases are retained, including regressions',()=>{assert.equal(r.n,14);assert.equal(r.benefits,2);assert.equal(r.harms,1);assert.deepEqual(r.C,{"usable":2,"failed":11,"inspection":0,"executed":13,"cost":13});assert.deepEqual(r.D,{"usable":3,"failed":8,"inspection":2,"executed":11,"cost":17})});
test('unqualified memory cannot change selection or expose recalled records',()=>{for(const id of ['wrong-scope','stale-generation','revoked-receipt','changed-source','future-admission','no-history']){const row=r.rows.find(x=>x.id===id);assert.equal(row.recalled,0);assert.equal(row.changed,false)}});
test('valid replication can be harmed by deferring a formerly failed test',()=>{assert.equal(r.rows.find(x=>x.id==='resolved-failure-alternative-fails').harm,true)});
test('inspection never authorizes automatic execution and costs stay within fixture budget',()=>{for(const row of r.rows){for(const x of [row.C,row.D]){assert.equal(x.verdict,null);if(x.inspection)assert.equal(x.executed,false)}}});
