import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import { buildArtifactSnapshot, verifyDocumentDigest } from '../lib/portal-export.js';

const artifact = {
  id: 'portal-test-001',
  title: 'A preserved uncertainty',
  evidence_level: 'CONCEPTUAL-INFERENCE',
  status: 'EXPLORING',
  provenance: 'Deterministic fixture.',
  concepts: ['verification'],
  lifecycle: [{ year: 2026, phase: 'EMERGING', evidence_basis: 'AI-GENERATED-HYPOTHESIS' }]
};

test('exports a reproducible exact artifact snapshot with a valid digest', () => {
  const first = buildArtifactSnapshot(artifact, '2026-09-17T00:00:00.000Z');
  const second = buildArtifactSnapshot(artifact, '2026-09-17T00:00:00.000Z');
  assert.deepEqual(first, second);
  assert.equal(first.artifact.title, artifact.title);
  assert.equal(first.qualification_status, 'CONCEPTUAL-INFERENCE');
  assert.equal(verifyDocumentDigest(first).valid, true);
});

test('detects a modified artifact after export', () => {
  const snapshot = buildArtifactSnapshot(artifact, '2026-09-17T00:00:00.000Z');
  snapshot.artifact.title = 'Tampered title';
  const verification = verifyDocumentDigest(snapshot);
  assert.equal(verification.valid, false);
  assert.notEqual(verification.calculated, verification.expected);
});

test('does not accept an unsealed JSON document', () => {
  assert.equal(verifyDocumentDigest({ artifact }).valid, false);
});

test('preserved live Sepolia evidence retains its recorded digest', () => {
  const report = JSON.parse(fs.readFileSync(new URL('../evidence/evidence-lab-live-sepolia-20260917.json', import.meta.url), 'utf8'));
  assert.equal(verifyDocumentDigest(report).valid, true);
});

test('rejects unsupported or conflicting digest metadata in Node and browser', async () => {
  const { runInNewContext } = await import('node:vm');
  const { webcrypto } = await import('node:crypto');
  const browser = { window: {}, crypto: webcrypto, TextEncoder };
  runInNewContext(fs.readFileSync(new URL('../evidence-export.js', import.meta.url), 'utf8'), browser);
  const verifyBrowser = browser.window.PortalEvidenceExport.verifyDocumentDigest;
  const original = buildArtifactSnapshot(artifact, '2026-09-17T00:00:00.000Z');
  const legacy = { ...original, digest: { algorithm: 'SHA-256', encoding: 'portal-canonical-json-v1', value: original.digest.value } };
  for (const valid of [original, legacy]) {
    assert.equal(verifyDocumentDigest(valid).valid, true);
    assert.equal((await verifyBrowser(valid)).valid, true);
  }
  for (const change of [
    { algorithm: 'MD5' },
    { algorithm: undefined },
    { canonical_encoding: 'unknown' },
    { encoding: 'unknown' },
    { canonical_encoding: undefined },
  ]) {
    const invalid = { ...original, digest: { ...original.digest, ...change } };
    assert.equal(verifyDocumentDigest(invalid).valid, false);
    assert.equal((await verifyBrowser(invalid)).valid, false);
  }
});

test('exported provenance is detached from mutable source data in Node and browser', async () => {
  const { runInNewContext } = await import('node:vm');
  const { webcrypto } = await import('node:crypto');
  const browser = { window: {}, crypto: webcrypto, TextEncoder };
  runInNewContext(fs.readFileSync(new URL('../evidence-export.js', import.meta.url), 'utf8'), browser);
  for (const [build, verify] of [
    [buildArtifactSnapshot, verifyDocumentDigest],
    [browser.window.PortalEvidenceExport.buildArtifactSnapshot, browser.window.PortalEvidenceExport.verifyDocumentDigest]
  ]) {
    const source = { ...artifact, provenance: { sources: ['original'] } };
    const pending = build(source, '2026-09-17T00:00:00.000Z');
    source.provenance.sources.push('changed');
    const snapshot = await pending;
    assert.equal(JSON.stringify(snapshot.provenance), '{"sources":["original"]}');
    assert.equal(JSON.stringify(snapshot.artifact.provenance), '{"sources":["original"]}');
    assert.equal((await verify(snapshot)).valid, true);
    const array = Object.assign([], { id: 'invalid-artifact' });
    await assert.rejects(async () => build(array), /artifact/i);
  }
});
