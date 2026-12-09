# Persistent memory Phase II — transactional research contract

This isolated fixture is not a migration, service endpoint, or scientific validation.
It accepts only server-owned synthetic reviewed records. The authenticated review
service must ultimately supply verified actor identity and exact authorized review
receipts; this fixture does not establish that integration. A database owner can
change every record. A digest retained outside the restored database detects changes
relative to one fixture snapshot, not adversarial tampering or a rollback of both
store and checkpoint.

Lock order: scope, actor, receipt; fixture administrative changes take the scope
lock before changing registry or source. Admission atomically checks source,
actor, receipt, expected revision and replay, and appends a unique event. Reads
hold scope/actor/eligible receipt locks and return only eligible scoped records.
No confidence/state mutation, no model execution, no production deployment.

Run only in the existing labelled network-isolated disposable PostgreSQL container:
`node scripts/persistent-memory-postgres-research.mjs`.
No automatic CI hook while the production release is frozen. Native database
execution, concurrent revocation ordering, process crash/rollback recovery,
authenticated service integration, external checkpoint custody, and independent
review are outstanding gates.
