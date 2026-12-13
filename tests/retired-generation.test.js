import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import handler from '../api/artifact.js';
import legacy from '../api/artifact-v1.js';
import { generateArtifact } from '../lib/artifact-generation.js';
import { semanticScores, openAiEmbed } from '../lib/semantic-embeddings.js';
import { runModelCycleOnce } from '../lib/living-model-run.js';
import { buildLocalArtifact } from '../lib/local-artifact.js';

function response() {
  return { headers: {}, setHeader(k,v){this.headers[k]=v;}, status(code){this.statusCode=code;return this;}, json(body){this.body=body;return this;} };
}
test('retired paid generation remains unavailable even with legacy credentials and flags', async () => {
  const keys = ['OPENAI_API_KEY','PORTAL_LIVING_MODEL_ENABLED','PORTAL_DISCOVERY_AI_ENABLED','PORTAL_ROOM_AI_ENABLED'];
  const previous = Object.fromEntries(keys.map(k=>[k,process.env[k]]));
  const original = globalThis.fetch;
  let calls=0;
  globalThis.fetch=()=>{calls++;throw Error('Unexpected network access');};
  for(const key of keys)process.env[key]='1';
  try {
    for (const route of [handler, legacy]) {
      const res=response();await route({method:'POST',body:{mode:'wander'}},res);
      assert.equal(res.statusCode,410);
      assert.equal(res.body.replacement,'/local-discovery.html');
      assert.equal(res.headers['Cache-Control'],'no-store');
    }
    const method=response();await handler({method:'GET'},method);assert.equal(method.statusCode,405);
    for (const fn of [generateArtifact, openAiEmbed]) await assert.rejects(fn({}),/retired/i);
    assert.equal((await runModelCycleOnce()).status,'DISABLED');
    assert.equal((await semanticScores('question',[])).status.mode,'lexical_fallback');
    const draft=buildLocalArtifact('Could better records reduce waste?');
    assert.equal(draft.model_calls,0);assert.deepEqual(draft.sources,[]);
    assert.equal(calls,0);
    for (const path of ['../lib/room-facilitator.js', '../lib/hypothesis-generation.js']) {
      assert.equal(existsSync(new URL(path, import.meta.url)), false, `${path} must stay retired`);
    }
  } finally {
    globalThis.fetch=original;
    for(const [k,v] of Object.entries(previous)){if(v===undefined)delete process.env[k];else process.env[k]=v;}
  }
});
