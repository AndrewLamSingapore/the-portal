# Research branch — persistent evolutionary memory

This branch preserves the consolidated offline release candidate
`ee10297a51262bb9246284e66877942cc8e70907` and the subsequent Phase I–IV
research through `db01c9b6e403f870207106f951932c4032375987`. Main and production are not updated.
Vercel Git deployments are disabled for this exact branch in vercel.json;
do not merge that branch-only configuration or the unvalidated research
into main automatically.

Status as of 2026-12-09:
- Consolidated release: 49 targeted compatibility-harness tests and 22 source
  recovery files verified; full integrated CI and production smoke pending.
- Phase I: 16 native Node tests reported in commissioning record; synthetic
  file-backed persistence is not production durability.
- Phase II: disposable PostgreSQL schema/runner prepared, database tests pending.
- Phase III: 17 synthetic bridge checks passed; actual transactional linkage pending.
- Phase IV: 14 authored paired cases; C/D usable 2/3, failed 11/8, simulated cost
  13/17, inspection pauses 0/2, beneficial changes 2, harmful change 1.
  Current memory policy is NOT approved for production.
- Next: Phase IV-B adaptive validity, replication and cost-aware planning.
- Independent scientific evaluation, authenticated deployment, native integrated
  PostgreSQL testing and browser/client validation remain outstanding.

Commissioning: https://github.com/AndrewLamSingapore/the-portal/issues/151
Research only; no new hosted services, model calls or live data.
