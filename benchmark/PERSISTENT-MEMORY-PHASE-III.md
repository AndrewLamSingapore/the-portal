# Phase III — authenticated review to memory bridge (research only)

The existing hypothesis-review service authenticates and commits synthetic
review receipts; its results do not attest an operational test failure. The
bridge requires a separate server-owned synthetic failure assessment tied to
the exact review receipt, evidence row, raw reference, generation and source.
It recomputes the review and rejects mismatches or excluded evidence.

The request contains only scope, binding, request ID and expected revision.
Actor identity is supplied by an injected authenticator. The fixture adapter
rechecks the entire binding at commit. This is NOT the PostgreSQL adapter:
the real adapter must lock the memory scope, authorized review source, reviewer
registry, stored receipt, failure-assessment binding and memory actor, then
recheck them atomically before calling the Phase II admission procedure.
Reads must revalidate these links too, not merely the copied reviewed_records
row. Revocation must serialize with commits; define and test a global lock
order across review and memory administration before integration. Authenticated
identity must remain server-owned, with no browser write privileges.

Run `node --test benchmark/memory-review-bridge-research.test.mjs`.
No live route, hosted migration, actual identity provider, independent reviewer,
external checkpoint or scientific verdict. The synthetic adapter does not prove
database concurrency or persistence. Existing release remains frozen.
