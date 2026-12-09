import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {experimentalLexicalSearch} from './experimental-lexical.js';
const data=JSON.parse(readFileSync(new URL('./retrieval-dataset.json',import.meta.url),'utf8'));
test('development result is reproducible and the candidate remains unsafe to promote',()=>{
 const rows=data.queries.map(q=>({q,hits:experimentalLexicalSearch(q.query,data.nodes)}));
 assert.equal(rows.filter(r=>r.q.relevant.length&&!r.hits.length).length,14);
 assert.equal(rows.filter(r=>r.q.relevant.length&&r.hits.length&&!r.hits.some(h=>r.q.relevant.includes(h.id))).length,1);
 assert.equal(rows.filter(r=>!r.q.relevant.length&&r.hits.length).length,0);
 for(const q of ['ancient pottery history','energy drink recipe','society membership payment','machine repair'])assert.ok(experimentalLexicalSearch(q,data.nodes).length,'hard negative reveals a known limitation');
 assert.deepEqual(experimentalLexicalSearch('asset',data.nodes),[]);
});
