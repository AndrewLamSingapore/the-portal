import { randomUUID } from 'node:crypto';
import { assertContract } from './generated/portfolio-contracts.js';

async function database() { const { db } = await import('../../lib/db.js'); return db(); }

export function portalEvent(eventType, payload, { eventId, occurredAt = new Date().toISOString(), correlationId = null, subjectId = null, evidenceLevel = 'E0', provenance = [] } = {}) {
  if (!eventId) throw new Error('eventId is required for idempotency');
  const evidenceProvenance = provenance.length ? [...provenance] : [`the-portal:${eventId}`];
  const event = { schema_version: '1.0.0', event_id: eventId, event_type: eventType, source: 'the-portal', occurred_at: occurredAt, correlation_id: correlationId || eventId, subject_id: subjectId, evidence_level: evidenceLevel, provenance: evidenceProvenance, payload: { ...payload } };
  return assertContract('portfolio-event-v1', event);
}

export async function ensurePortfolioOutbox() {
  const sql = await database();
  if (!sql) return false;
  // Serialize only missing-schema initialization across serverless instances.
  // CREATE ... IF NOT EXISTS alone does not fence concurrent catalog writes.
  await sql`do $outbox$
    begin
      if to_regclass('public.portfolio_event_outbox') is null
          or to_regclass('public.portfolio_event_outbox_delivery_idx') is null then
        perform pg_advisory_xact_lock(hashtext('portal.portfolio_event_outbox'), 0);
        create table if not exists portfolio_event_outbox(
          event_id text primary key,event_json jsonb not null,status text not null default 'PENDING',
          attempts integer not null default 0,next_attempt_at timestamptz not null default now(),
          last_error text,claim_token uuid,delivered_at timestamptz,created_at timestamptz not null default now(),updated_at timestamptz not null default now(),
          check(status in ('PENDING','RETRY','DELIVERED','DEAD')));
        create index if not exists portfolio_event_outbox_delivery_idx on portfolio_event_outbox(status,next_attempt_at);
      end if;
    end
  $outbox$`;
  return true;
}

export async function enqueuePortfolioEvent(event) {
  assertContract('portfolio-event-v1', event);
  const sql = await database();
  if (!sql) return { queued: false, reason: 'DATABASE_URL not configured', event_id: event.event_id };
  await ensurePortfolioOutbox();
  const canonical = JSON.stringify(event);
  const inserted = await sql`insert into portfolio_event_outbox(event_id,event_json) values(${event.event_id},${canonical}::jsonb) on conflict(event_id) do nothing returning event_id`;
  if (!inserted.length) {
    const existing = await sql`select event_id from portfolio_event_outbox where event_id=${event.event_id} and event_json=${canonical}::jsonb`;
    if (!existing.length) return { queued: false, conflict: true, reason: 'event_id_conflict', event_id: event.event_id };
  }
  return { queued: true, event_id: event.event_id };
}

export async function claimPortfolioEvents({ limit = 20, visibilitySeconds = 120, fenced = false } = {}) {
  const sql = await database();
  if (!sql) return { events: [], reason: 'DATABASE_URL not configured' };
  await ensurePortfolioOutbox();
  const capped = Math.max(1, Math.min(Math.trunc(Number(limit) || 20), 100));
  const lease = Math.max(30, Math.min(Math.trunc(Number(visibilitySeconds) || 120), 900));
  const claimToken = fenced ? randomUUID() : null;
  // Preserve the last active lease: exhaust only due attempts. Both
  // selections lock disjoint rows, and each is bounded by the batch size.
  const rows = await sql`with exhausted as (
    select event_id from portfolio_event_outbox
    where status in ('PENDING','RETRY') and attempts>=8 and next_attempt_at<=now()
    order by next_attempt_at,event_id for update skip locked limit ${capped}
  ), retired as (
    update portfolio_event_outbox as outbox
    set status='DEAD',last_error='delivery_attempts_exhausted',claim_token=null,updated_at=now()
    from exhausted where outbox.event_id=exhausted.event_id
    returning outbox.event_id
  ), candidates as (
    select event_id from portfolio_event_outbox
    where status in ('PENDING','RETRY') and attempts<8 and next_attempt_at<=now()
    order by created_at,event_id for update skip locked limit ${capped}
  ) update portfolio_event_outbox as outbox
    set status='RETRY',attempts=outbox.attempts+1,next_attempt_at=now()+${lease}::integer*interval '1 second',claim_token=${claimToken}::uuid,updated_at=now()
    from candidates where outbox.event_id=candidates.event_id
    returning outbox.event_json,outbox.attempts,outbox.claim_token`;
  return { events: rows.map(row => row.event_json), lease_seconds: lease,
    ...(fenced ? { claim_protocol: 2, claims: rows.map(row => ({ event_id: row.event_json.event_id, claim_token: row.claim_token })) } : {}) };
}

export async function acknowledgePortfolioEvents(eventIds = []) {
  const sql = await database();
  if (!sql) return { acknowledged: 0, reason: 'DATABASE_URL not configured' };
  await ensurePortfolioOutbox();
  const ids = [...new Set(eventIds.map(String).filter(Boolean))].slice(0, 100);
  let acknowledged = 0;
  for (const eventId of ids) {
    const rows = await sql`update portfolio_event_outbox set status='DELIVERED',delivered_at=now(),last_error=null,updated_at=now() where event_id=${eventId} and status='RETRY' and attempts>0 and claim_token is null returning event_id`;
    acknowledged += rows.length;
  }
  return { acknowledged };
}

// Bind settlement to the exact lease, not the resettable attempt counter.
export async function acknowledgePortfolioClaims(claims) {
  const sql = await database();
  if (!sql) return { acknowledged: 0, reason: 'DATABASE_URL not configured' };
  // Do not wait on a competing writer and settle against a stale transaction clock.
  const rows = await sql`with locked as materialized (
    select outbox.event_id, outbox.claim_token from portfolio_event_outbox as outbox
    join jsonb_to_recordset(${JSON.stringify(claims)}::jsonb) as claimed(event_id text,claim_token uuid)
      on outbox.event_id=claimed.event_id and outbox.claim_token=claimed.claim_token
    where outbox.status='RETRY' and outbox.attempts>0
    for update of outbox skip locked
  ) update portfolio_event_outbox as outbox
    set status='DELIVERED',delivered_at=clock_timestamp(),last_error=null,claim_token=null,updated_at=clock_timestamp()
    from locked where outbox.event_id=locked.event_id and outbox.claim_token=locked.claim_token
      and outbox.status='RETRY' and outbox.attempts>0 and outbox.next_attempt_at>clock_timestamp()
    returning outbox.event_id`;
  return { acknowledged: rows.length };
}

export async function emitToPrime(event, { baseUrl = process.env.PRIME_BASE_URL, token = process.env.PRIME_SPINE_TOKEN, fetchImpl = fetch } = {}) {
  assertContract('portfolio-event-v1', event);
  if (!baseUrl) return { delivered: false, reason: 'PRIME_BASE_URL not configured', event };
  if (!token) return { delivered: false, reason: 'PRIME_SPINE_TOKEN not configured', event };
  const endpoint = new URL(baseUrl);
  if (endpoint.protocol !== 'https:' || endpoint.username || endpoint.password || endpoint.search || endpoint.hash) {
    throw new Error('Invalid direct portfolio delivery endpoint');
  }
  const response = await fetchImpl(`${endpoint.href.replace(/\/$/, '')}/api/cognitive/events`, { method: 'POST', redirect: 'error', signal: AbortSignal.timeout(10000), headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` }, body: JSON.stringify(event) });
  if (!response.ok) throw new Error(`PRIME event delivery failed: ${response.status}`);
  const receipt = await response.json();
  if (!receipt || receipt.accepted !== true || receipt.projected !== true || receipt.event_id !== event.event_id) {
    return { delivered: false, reason: 'Incomplete or mismatched intelligence projection receipt' };
  }
  return { delivered: true, response: receipt };
}

export async function deliverPortfolioOutbox({ limit = 20, fetchImpl = fetch } = {}) {
  // Relay configuration owns delivery, even if incomplete: never fall back to
  // direct delivery and compete with the pull consumer for the same outbox.
  const relayConfigured = ['PORTFOLIO_RELAY_PRODUCER_TOKENS', 'PORTFOLIO_RELAY_CONSUMER_TOKEN',
    'PORTFOLIO_RELAY_TOKEN', 'PRIME_TRUST_ABEX_RELAY_TOKEN', 'PORTFOLIO_RELAY_CLAIM_PROTOCOL'].some(key => process.env[key] !== undefined);
  if (relayConfigured || !process.env.PRIME_BASE_URL?.trim() || !process.env.PRIME_SPINE_TOKEN?.trim()) {
    return { processed: 0, delivered: 0, dead: 0, mode: 'pull_relay' };
  }
  const sql = await database();
  if (!sql) return { processed: 0, delivered: 0, dead: 0, reason: 'DATABASE_URL not configured' };
  await ensurePortfolioOutbox();
  const capped = Math.max(1, Math.min(Number(limit) || 20, 100));
  const rows = await sql`select event_id,event_json,attempts from portfolio_event_outbox where status in ('PENDING','RETRY') and next_attempt_at<=now() order by created_at limit ${capped}`;
  let delivered = 0;
  let dead = 0;
  for (const row of rows) {
    try {
      const result = await emitToPrime(row.event_json, { fetchImpl });
      if (!result.delivered) throw new Error(result.reason);
      await sql`update portfolio_event_outbox set status='DELIVERED',attempts=attempts+1,delivered_at=now(),last_error=null,updated_at=now() where event_id=${row.event_id}`;
      delivered += 1;
    } catch (error) {
      const attempts = Number(row.attempts || 0) + 1;
      const status = attempts >= 8 ? 'DEAD' : 'RETRY';
      const delay = Math.min(3600, 15 * (2 ** Math.min(attempts, 8)));
      const next = new Date(Date.now() + delay * 1000).toISOString();
      const message = String(error?.message || error).slice(0, 500);
      await sql`update portfolio_event_outbox set status=${status},attempts=${attempts},next_attempt_at=${next},last_error=${message},updated_at=now() where event_id=${row.event_id}`;
      if (status === 'DEAD') dead += 1;
    }
  }
  return { processed: rows.length, delivered, dead };
}

export async function publishPortalEvents(events, { fetchImpl = fetch } = {}) {
  const queued = [];
  for (const event of events) queued.push(await enqueuePortfolioEvent(event));
  const delivery = await deliverPortfolioOutbox({ limit: events.length, fetchImpl });
  return { queued, delivery };
}

// Producer-scoped observation of the existing outbox, never a new receipt store.
export async function portfolioDeliveryReceipt(source, eventId) {
  const sql = await database();
  if (!sql) return { unavailable: true };
  const schema = Boolean((await sql`select to_regclass('public.portfolio_event_outbox') as outbox`)[0]?.outbox);
  if (!schema) return { unavailable: true };
  const rows = await sql`select jsonb_build_object(
    'event_id',event_id,'correlation_id',event_json->>'correlation_id',
    'source',event_json->>'source','evidence_level',event_json->>'evidence_level',
    'relay_state',status,'settled_at',delivered_at
    ) as receipt from portfolio_event_outbox
    where event_id=${eventId} and event_json->>'source'=${source}`;
  if (!rows.length) return { receipt: null };
  return { receipt: { ...rows[0].receipt, receipt_scope: 'portal_relay_settlement',
    independent_execution_verified: false } };
}

export async function portfolioOutboxStatus() {
  const sql = await database();
  const empty = { counts: {}, ready: 0, oldest_ready_age_seconds: null };
  if (!sql) return { configured: false, available: false, schema: false, ...empty };
  // Status is observation only. Provisioning remains in explicit outbox writes.
  const schema = Boolean((await sql`select to_regclass('public.portfolio_event_outbox') as outbox`)[0]?.outbox);
  if (!schema) return { configured: true, available: true, schema: false, ...empty };
  const [counts, ready] = await Promise.all([
    sql`select status,count(*)::integer as count from portfolio_event_outbox group by status`,
    sql`select count(*)::integer as count,
      extract(epoch from (now()-min(created_at)))::integer as oldest_age
      from portfolio_event_outbox where status in ('PENDING','RETRY') and next_attempt_at<=now()`,
  ]);
  return {
    configured: true,
    available: true,
    schema: true,
    counts: Object.fromEntries(counts.map(row => [row.status, Number(row.count || 0)])),
    ready: Number(ready[0]?.count || 0),
    oldest_ready_age_seconds: ready[0]?.oldest_age == null ? null : Number(ready[0].oldest_age),
  };
}

export async function redrivePortfolioEvents({ eventIds = [], limit = 20 } = {}) {
  const sql = await database();
  if (!sql) return { redriven: 0, reason: 'DATABASE_URL not configured' };
  await ensurePortfolioOutbox();
  const ids = [...new Set(eventIds.map(String).filter(Boolean))].slice(0, 100);
  const capped = Math.max(1, Math.min(Number(limit) || 20, 100));
  let rows;
  if (ids.length) {
    rows = await sql`update portfolio_event_outbox set status='RETRY',attempts=0,
      next_attempt_at=now(),last_error=null,claim_token=null,delivered_at=null,updated_at=now()
      where status='DEAD' and event_id=any(${ids}::text[]) returning event_id`;
  } else {
    rows = await sql`with candidates as (
      select event_id from portfolio_event_outbox where status='DEAD'
      order by updated_at for update skip locked limit ${capped}
    ) update portfolio_event_outbox as outbox set status='RETRY',attempts=0,
      next_attempt_at=now(),last_error=null,claim_token=null,delivered_at=null,updated_at=now()
      from candidates where outbox.event_id=candidates.event_id returning outbox.event_id`;
  }
  return { redriven: rows.length, event_ids: rows.map(row => row.event_id) };
}
