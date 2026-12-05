import assert from 'node:assert/strict';
import fs from 'node:fs';

for (const file of ['api/artifact.js', 'api/archive.js', 'api/serendipity.js', 'api/graph.js', 'api/relationship.js', 'api/exhibition.js', 'api/exhibitions.js', 'api/health.js', 'api/meta.js', 'api/trial.js', 'api/living.js', 'index.html', 'evidence-lab.html', 'evidence-lab.js', 'evidence-lab.css', 'evidence-export.js', 'living.html', 'living.js', 'inhabitants.html', 'inhabitants.js', 'inhabitants.css', 'app.js', 'styles.css']) {
  assert.ok(fs.existsSync(file), `missing ${file}`);
}

const html = fs.readFileSync('index.html', 'utf8');
const app = fs.readFileSync('app.js', 'utf8');
for (const token of ['id="status"', 'id="graph"', 'id="lenses"', 'id="curatorForm"', 'id="futureOnTrial"', 'ENCOUNTER', 'CONNECT', 'EXPERIMENT', 'EVOLVE', 'PUT A FUTURE ON TRIAL', 'FOLLOW THE GRAPH', 'CREATE AN ENCOUNTER', 'ENTER THE LIVING OBSERVATORY']) {
  assert.ok(html.includes(token), `missing living-graph preflight token: ${token}`);
}
for (const token of ['/api/archive?limit=60', '/api/graph', '/local-discovery.html', '/api/serendipity', '/api/trial', 'portal-cabinet-v4']) {
  assert.ok(app.includes(token), `missing browser flow: ${token}`);
}

const inhabitantsHtml = fs.readFileSync('inhabitants.html', 'utf8');
const inhabitantsJs = fs.readFileSync('inhabitants.js', 'utf8');
for (const token of ['MEET THE', 'INHABITANTS', 'FRIENDLY, NOT AUTHORITATIVE', 'GROW THROUGH EVIDENCE', 'REMEMBER WITHOUT PUNISHMENT', 'KEEP AUTHORITY OUTSIDE']) {
  assert.ok(inhabitantsHtml.includes(token), `missing Living Inhabitants contract: ${token}`);
}
for (const token of ["fetch('/api/living'", 'Seed', 'Hatchling', 'Explorer', 'Researcher', 'Specialist', 'Sage', 'FEED KNOWLEDGE', 'REAL-WORLD AUTHORITY BLOCKED']) {
  assert.ok(inhabitantsJs.includes(token), `missing Living Inhabitants behavior: ${token}`);
}
assert.ok(!inhabitantsHtml.includes('Tamagotchi'), 'public identity must remain original');

console.log('PASS: complete living knowledge graph and Living Inhabitants release preflight.');
