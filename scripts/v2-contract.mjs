import assert from 'node:assert/strict';import fs from 'node:fs';
import { buildLocalArtifact } from '../lib/local-artifact.js';
const archive=fs.readFileSync('api/archive.js','utf8'),db=fs.readFileSync('lib/db.js','utf8'),ui=fs.readFileSync('v2.html','utf8'),schema=fs.readFileSync('schema.sql','utf8');
for(const token of ['evidence_level','sources','relationships']){assert.ok(db.includes(token));assert.ok(schema.includes(token))}
for(const token of ['temporal_graph','exhibitions','PRECEDED_BY','ECHOED_BY'])assert.ok(archive.includes(token));
for(const token of ['AI-CURATED','HISTORICALLY VERIFIED','CONCEPTUAL INFERENCE','TEMPORAL GRAPH','CURATED EXHIBITIONS'])assert.ok(ui.includes(token));
const draft=buildLocalArtifact('Could better water records reduce waste?');
assert.equal(draft.evidence_level,'CONCEPTUAL-INFERENCE');assert.deepEqual(draft.sources,[]);assert.equal(draft.model_calls,0);assert.equal(draft.persistence,'visitor-export-only');console.log('PASS: Portal V2 evidence, ancestry, exhibitions and UI contracts verified.');
