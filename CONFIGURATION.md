# Portal deployment configuration

The Portal owns its public archive, discovery graph and Evidence Lab. ORQEVIA is an optional integration; public use does not depend on it. Existing protocol identifiers containing `PRIME` remain compatibility identifiers, not current product names. Historical records remain intact.

## Living Engine

The Living Engine executes the deterministic discovery cycle through a durable,
leased, idempotent job queue with an append-only audit trail and a
database-backed kill switch. It is disabled by default and fails closed:

- `PORTAL_LIVING_ENGINE_ENABLED=1` enables it (requires `DATABASE_URL`).
- `POST /api/engine/run` and `POST /api/engine/kill` require the server-side
  `PORTAL_ENGINE_TOKEN`.
- `POST /api/engine/tick` is authorized by `CRON_SECRET` (daily Vercel Cron on
  the Hobby plan) or by the every-four-hours GitHub Actions trigger using
  `PORTAL_ENGINE_TOKEN` as a repository secret.
- `GET /api/engine/runs` is public and sanitised; it never exposes lease owners,
  job payloads or operational detail.

Every run is `DETERMINISTIC_FALLBACK` with zero model calls, no external
actuation, no production source or deployment mutation, and no database writes
beyond the engine's own job and audit tables. Do not claim continuous autonomous
intelligence unless the cron is actually running and its recorded runs are
visible in the public feed.

`GET /api/observatory` is public and read-only. It surfaces recorded runs, the
hypothesis arena and the fossil record, and it marks the benchmark centre as
pending independent validation rather than inventing a score.

## Retired commercial generation

The former paid model cycle, artifact generation, room model facilitator and remote embeddings are retired in this source candidate. The public replacement is Local Discovery, a deterministic conceptual draft with visitor-controlled JSON export. The engine uses its existing deterministic cycle and rooms use their deterministic facilitator. Search retains lexical ranking. The historical paid admission and living model ledger records, migrations and audit history are not deleted, reset or reclassified. Legacy provider credentials and enable flags cannot reactivate retired generation. The model-run and artifact write endpoints return retirement responses; shared evidence ingestion and authorization remain in place. The source candidate does not commission a local generative model or certify equivalent model quality.

## Search protections

Graph search accepts a single query of at most 256 characters and 1024 bytes, and an optional integer limit from 1 through 24. PostgreSQL atomically enforces 20 searches per client per minute and 100 globally per minute across function instances. Client addresses are hashed, never persisted raw. Admission failure returns 503; exhausted budgets return 429 with Retry-After. Ranking is lexical; remote embeddings are retired.

## Optional pathways and schedules

The declared daily autonomy and portfolio outbox schedules are **inactive operational pathways** until their credentials and intended consumers are commissioned. They presently fail closed; their existence in vercel.json does not establish successful execution. Autonomy additionally requires PORTAL_AUTONOMY_ENABLED=1. Keep it disabled until an owner-authorized workflow and downstream delivery are tested. Set CRON_SECRET for authenticated Vercel Cron, or PORTFOLIO_OUTBOX_TOKEN for an independently scheduled outbox caller. Do not claim readiness from public health alone: its health_scope is public_portal and integrations describes optional configuration separately.

Stable Spine needs PORTAL_SPINE_TOKEN installed on both caller and Portal. The encrypted relay needs two distinct role credentials, one for ABEX consumption and one for VELYQUA production. VELYQUA remains parked. Missing credentials are not a reason to mint unconsumed keys. Both revoked private-report publishers must remain revoked. Commission a replacement only with the authorized producer runtime and verify an authenticated publication and authorized read; this cannot be completed from the Portal alone.

## Environment isolation

Production retains the existing Neon main database. Preview uses the separate portal-preview-isolated Neon branch, including database connection aliases. Shared production Neon Auth URLs are no longer exposed to Preview; Portal identity remains its existing Supabase integration. Existing deployments retain their deployment-time variables; redeploy previews before treating them as isolated. Never perform preview write tests against a deployment created before the isolation change.

The .env.example file lists application runtime variables. Values are server-only except the already-public Supabase URL and publishable key. Keep all secrets out of Git, logs and browser bundles.

## Account controls requiring administrative access

Require pull requests, one independent approval, successful verify/verify-v2/status checks, resolved conversations, and no force pushes or deletion on main. A policy document is not enforcement; verify the actual GitHub ruleset after applying it. The connected GitHub installation does not expose administration writes.

Enable Supabase leaked-password protection for password-based identity access using the owning Supabase project's Auth security settings, then verify the security advisor clears. Do not disable password access or unrelated project services to remove the warning. Public health does not inspect that Auth setting.

## Public health and optional integrations

GET /api/health observes existing schema; reading outbox status does not create
tables or indexes. Missing optional outbox or encrypted-relay schema is reported
without making the public Portal unavailable. An optional probe failure reports
available=false and schema=null (unknown); schema=false means the probe succeeded
and the table is absent. These fields do not claim integration delivery is verified.
Core archive, evidence schema, public participation and
authenticated result-writing gates continue to determine public health.

## Evidence display and historical spending

Historical generated objects remain labelled speculative; no source or historic date becomes verified through retirement. The historical spending contract is retained only as auditable history in the database and Git revisions. No new paid generation is admitted by the application routes.
