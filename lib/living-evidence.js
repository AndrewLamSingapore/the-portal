/**
 * Living evidence — authenticated submission of unverified assertions.
 * Content-hash deduplication and lexical relevance are bookkeeping only.
 * No assertion may change a hypothesis lifecycle or reactivate a model cycle.
 */

import { createHash } from 'node:crypto';

const RELATIONS = new Set(['supports', 'contradicts', 'neutral']);

export function evidenceHash(source, summary) {
  return createHash('sha256').update(`${String(source)}|${String(summary)}`).digest('hex');
}

export async function ensureEvidenceSchema(sql) {
  if (!sql) return false;
  await sql`create table if not exists living_evidence(
    id text primary key,
    source text not null,
    summary text not null,
    relation text not null default 'neutral' check (relation in ('supports','contradicts','neutral')),
    target_id text,
    relevance numeric not null default 0,
    consumed boolean not null default false,
    created_at timestamptz not null default now()
  )`;
  await sql`create index if not exists living_evidence_consumed_idx on living_evidence(consumed, created_at)`;
  return true;
}

export function assessRelevance(summary, concepts = []) {
  const terms = new Set(String(summary || '').toLowerCase().split(/\W+/).filter(term => term.length > 3));
  if (!terms.size || !Array.isArray(concepts) || !concepts.length) return 0;
  const conceptTerms = new Set(concepts.flatMap(concept => String(concept).toLowerCase().split(/\W+/)));
  const hits = [...terms].filter(term => conceptTerms.has(term)).length;
  return Number((hits / terms.size).toFixed(3));
}

export async function ingestEvidence(sql, { source, summary, relation = 'neutral', targetId = null, concepts = [] }) {
  if (!sql) return { ok: false, reason: 'db_unavailable' };
  if (typeof source !== 'string' || typeof summary !== 'string' ||
      !RELATIONS.has(relation) || (targetId !== null && (typeof targetId !== 'string' || !targetId.trim() || targetId.length > 256))) {
    return { ok: false, reason: 'invalid_evidence' };
  }
  const cleanSummary = summary.trim().replace(/\s+/g, ' ');
  const cleanSource = source.trim();
  const cleanTarget = targetId === null ? null : targetId.trim();
  if (!cleanSummary || !cleanSource) return { ok: false, reason: 'invalid_evidence' };
  if (cleanSummary.length > 1000 || cleanSource.length > 2000) return { ok: false, reason: 'evidence_too_large' };
  await ensureEvidenceSchema(sql);
  // Preserve existing historical IDs. Compare the stored tuple on conflict,
  // including legacy delimiter ambiguities and changed relation or target.
  const id = evidenceHash(cleanSource, cleanSummary);
  const relevance = assessRelevance(cleanSummary, concepts);
  const inserted = await sql`insert into living_evidence(id,source,summary,relation,target_id,relevance)
    values(${id},${cleanSource},${cleanSummary},${relation},${cleanTarget},${relevance})
    on conflict(id) do nothing returning id`;
  if (inserted.length === 1) return { ok: true, duplicate: false, id, relevance, verification: 'UNREVIEWED_ASSERTION' };
  const existing = await sql`select id,source,summary,relation,target_id from living_evidence where id=${id} limit 1`;
  const row = existing[0];
  if (!row) return { ok: false, reason: 'evidence_replay_unavailable' };
  if (row.source !== cleanSource || row.summary !== cleanSummary ||
      row.relation !== relation || row.target_id !== cleanTarget) return { ok: false, reason: 'evidence_replay_conflict' };
  return { ok: true, duplicate: true, id, verification: 'UNREVIEWED_ASSERTION' };
}

export async function listPendingEvidence(sql, limit = 12) {
  if (!sql) return [];
  await ensureEvidenceSchema(sql);
  const n = Math.max(1, Math.min(20, Number(limit) || 12));
  return sql`select id,source,summary,relation,target_id,relevance,created_at
    from living_evidence where consumed=false order by created_at asc limit ${n}`;
}

export async function markEvidenceConsumed(sql, ids = []) {
  if (!sql || !ids.length) return;
  await sql`update living_evidence set consumed=true where id=any(${ids}::text[])`;
}

// Historical compatibility helper: assertions propose review only.
export function applyEvidenceToPopulation({ population = [], fossils = [], evidence = [] } = {}) {
  const byId = new Set(population.map(hypothesis => hypothesis.id));
  const fossilIds = new Set(fossils.map(fossil => fossil.id));
  const reviewCandidates = [];
  const seen = new Set();
  for (const item of evidence) {
    if (!item || typeof item.id !== 'string' || !item.id || seen.has(item.id)) continue;
    seen.add(item.id);
    if (item.relation === 'contradicts' && byId.has(item.target_id)) {
      reviewCandidates.push({ hypothesis_id: item.target_id, evidence_id: item.id, recommendation: 'investigate_contradiction' });
    } else if (item.relation === 'supports' && fossilIds.has(item.target_id)) {
      reviewCandidates.push({ hypothesis_id: item.target_id, evidence_id: item.id, recommendation: 'review_changed_assumptions_before_new_hypothesis' });
    }
  }
  return { population: structuredClone(population), contradictions: [], rebirths: [], reviewCandidates,
    lifecycle_mutation_allowed: false, verification: 'UNREVIEWED_ASSERTIONS' };
}
