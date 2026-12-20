import { db, hasDatabase } from './db.js';

export async function evidenceSchemaReady() {
  if (!hasDatabase()) return false;
  const sql = db();
  const rows = await sql`select column_name from information_schema.columns where table_schema='public' and table_name='artifacts'`;
  const columns = new Set(rows.map(row => row.column_name));
  return ['evidence_level', 'sources', 'relationships', 'experiment', 'connections', 'lifecycle', 'current_phase', 'recurrence_conditions', 'realization_signal'].every(column => columns.has(column));
}

export async function publicParticipationReady() {
  if (!hasDatabase()) return false;
  const sql = db();
  const rows = await sql`select to_regclass('public.artifact_verdicts') as verdicts`;
  return Boolean(rows[0]?.verdicts);
}

export async function experimentResultSchemaReady() {
  if (!hasDatabase()) return false;
  const sql = db();
  const rows = await sql`select to_regclass('public.experiment_results') as results`;
  return Boolean(rows[0]?.results);
}

