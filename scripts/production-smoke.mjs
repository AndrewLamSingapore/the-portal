import assert from 'node:assert/strict';
import { PRODUCT_VERSION } from '../lib/product-version.js';

const base = (process.env.PORTAL_URL || 'https://the-portal-ten.vercel.app').replace(/\/$/, '');
const timeout = Number(process.env.SMOKE_TIMEOUT_MS || 15_000);

async function get(path) {
  const response = await fetch(base + path, {
    headers: { 'user-agent': `portal-smoke/${PRODUCT_VERSION}`, 'cache-control': 'no-cache' },
    signal: AbortSignal.timeout(timeout)
  });
  return { response, text: await response.text() };
}

function json(result, path) {
  try {
    return JSON.parse(result.text);
  } catch {
    assert.fail(`${path} did not return JSON`);
  }
}

const home = await get('/');
assert.equal(home.response.status, 200);
for (const token of ['<title>THE PORTAL — Open Collective Evolutionary Intelligence</title>', 'id="futureOnTrial"', 'id="trialStage"', 'id="curatorForm"', 'id="phaseStrip"', 'id="transitions"', 'id="watchlist"', 'id="graph"', 'id="lenses"', 'id="experiments"', 'id="evolution"', 'id="cabinetGrid"', '/motion.css', '/motion.js']) {
  assert.ok(home.text.includes(token), `homepage missing ${token}`);
}
assert.equal(home.response.headers.get('x-frame-options'), 'DENY');
assert.match(home.response.headers.get('content-security-policy') || '', /frame-ancestors 'none'/);

const cloudGuide = await get('/cloud-support');
assert.equal(cloudGuide.response.status, 200, 'public cloud guide must be available');
for (const token of ['id="architecture"', 'id="deployment"', 'id="support"', 'href="/api/health"']) {
  assert.ok(cloudGuide.text.includes(token), `cloud guide missing ${token}`);
}

const [appResult, styleResult, motionStyleResult, motionResult, livingPageResult, livingResult, versionResult, healthResult, statusResult, readinessResult, manifestResult] = await Promise.all([
  get('/app.js'),
  get('/styles.css'),
  get('/motion.css'),
  get('/motion.js'),
  get('/living'),
  get('/api/living'),
  get('/api/version'),
  get('/api/health'),
  get('/api/status'),
  get('/api/readiness'),
  get('/api/manifest')
]);
assert.equal(appResult.response.status, 200);
assert.match(appResult.text, /POST/);
assert.match(appResult.text, /portal-cabinet-v4/);
assert.equal(styleResult.response.status, 200);
assert.match(styleResult.text, /prefers-reduced-motion/);
assert.equal(motionStyleResult.response.status, 200);
assert.match(motionStyleResult.text, /portalOrbit/);
assert.equal(motionResult.response.status, 200);
assert.match(motionResult.text, /IntersectionObserver/);
assert.equal(livingPageResult.response.status, 200);
assert.match(livingPageResult.text, /<h1>LIVING<br\s*\/?>OBSERVATORY<\/h1>/);
const living = json(livingResult, '/api/living');
assert.equal(livingResult.response.status, 200);
assert.equal(living.version, PRODUCT_VERSION);
assert.equal(living.mode, 'LIVING_OBSERVATORY');
assert.ok(Array.isArray(living.generations) && living.generations.length > 0);
assert.equal(living.safety.production_source_mutation_allowed, false);

const version = json(versionResult, '/api/version');
assert.equal(versionResult.response.status, 200);
assert.equal(version.product, 'The Portal');
assert.equal(version.version, PRODUCT_VERSION);
assert.equal(version.schema_version, 6);
assert.equal(version.experience, 'Continuous Futures Model');

const health = json(healthResult, '/api/health');
assert.equal(healthResult.response.status, 200);
assert.equal(health.ok, true);
assert.equal(health.database, true);
assert.equal(health.archive, true);
assert.equal(health.generation_configured, false, 'external generation must remain retired');
assert.equal(health.local_conceptual_generation, true, 'local conceptual generation must be available');
assert.equal(health.evidence_schema, true);
assert.equal(health.public_participation, true);
assert.equal(health.experiment_result_schema, true);
assert.equal(health.authenticated_result_writing, true);
assert.equal(health.schema_version, 6);
assert.equal(health.product_version, PRODUCT_VERSION);
assert.equal(health.living_observatory, true);
if (process.env.EXPECTED_REVISION) assert.equal(health.revision, process.env.EXPECTED_REVISION);

const status = json(statusResult, '/api/status');
assert.equal(statusResult.response.status, 200);
assert.equal(status.status, 'OPERATIONAL');
assert.equal(status.product_version, PRODUCT_VERSION);
const readiness = json(readinessResult, '/api/readiness');
assert.equal(readinessResult.response.status, 200);
assert.equal(readiness.ok, true);
assert.equal(readiness.checks.experiment_result_schema, true);
assert.equal(readiness.checks.authenticated_result_writing, true);
const manifest = json(manifestResult, '/api/manifest');
assert.equal(manifestResult.response.status, 200);
assert.equal(manifest.experience, 'Continuous Futures Model');

const archiveResult = await get('/api/archive?limit=5');
const archive = json(archiveResult, '/api/archive');
assert.equal(archiveResult.response.status, 200);
assert.ok(archive.artifacts.length > 0);
assert.ok(Array.isArray(archive.temporal_graph?.nodes));
assert.ok(Array.isArray(archive.exhibitions));
assert.ok(archive.continuous_model && Array.isArray(archive.continuous_model.transitions));
const first = archive.artifacts[0];
assert.match(first.id, /^PTL-\d{4}-[A-F0-9]{10}$/);

const [artifactResult, graphResult, serendipityResult, historicalResult, trialResult] = await Promise.all([
  get('/api/archive?id=' + encodeURIComponent(first.id)),
  get('/api/graph'),
  get('/api/serendipity?from=' + encodeURIComponent(first.id)),
  get('/api/v2'),
  get('/api/trial?id=' + encodeURIComponent(first.id))
]);
const artifact = json(artifactResult, '/api/archive?id');
assert.equal(artifactResult.response.status, 200);
assert.equal(artifact.id, first.id);
const graph = json(graphResult, '/api/graph');
assert.equal(graphResult.response.status, 200);
assert.ok(Array.isArray(graph.nodes));
assert.ok(Array.isArray(graph.edges));
const serendipity = json(serendipityResult, '/api/serendipity');
assert.equal(serendipityResult.response.status, 200);
assert.ok(serendipity.id && serendipity.id !== first.id);
assert.equal(historicalResult.response.status, 200);
assert.match(historicalResult.text, /Evidence &amp; Ancestry|Evidence & Ancestry/);
const trial = json(trialResult, '/api/trial?id');
assert.equal(trialResult.response.status, 200);
assert.deepEqual(Object.keys(trial.counts).sort(), ['ARRIVED_QUIETLY', 'FAILED', 'TOO_EARLY']);

assert.ok(archive.evolution && Array.isArray(archive.evolution.events));
console.log(`PASS: Portal ${PRODUCT_VERSION} production verified end to end (${archive.count} objects, revision ${health.revision || 'unknown'}).`);
