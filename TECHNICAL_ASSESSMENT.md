# Technical assessment and independent reproduction

Repository: `the-portal` · Prepared 2026-12-09 · AI-assisted documentation, source/README inspection only; no fresh execution or independent interview certified.

## Technical description

Evidence-aware discovery and read-only Ethereum Sepolia transaction verification. The verifier normalizes declared expectations, checks supported transaction representations and prepares evidence reports.

## Source and architecture inspection

[lib/ethereum-evidence.js](lib/ethereum-evidence.js): `normalizeDeclaration`, `verifyTransaction`; [canonical digest](lib/evidence-canonical.js); [architecture](ARCHITECTURE.md).

Trace inputs, transformations, outputs, state ownership, dependency boundaries and error handling in the linked implementation. Review the owning README for broader architecture and deployment context.

## Clean-environment reproduction exercise

Use a fresh disposable checkout, no owner secrets or production data. Record OS, architecture, tool versions and exact commit before executing. Use the repository's documented tool versions, lockfiles and setup requirements; if unavailable, record the blocker rather than silently substituting.

```sh
git clone https://github.com/AndrewLamSingapore/the-portal.git
cd the-portal
git rev-parse HEAD
npm ci
node --test tests/ethereum-evidence.test.js tests/evidence-export.test.js tests/evidence-lab-api.test.js
npm run verify
```

Commands are proposed from existing documentation/manifests, not a report of commands executed by the author of this assessment. Record dependency versions, exit codes, test counts and actual outputs. Do not use live accounts or production services for destructive tests.

## Independent challenge and acceptance criteria

Use synthetic transaction declarations only. Pass malformed hashes, unknown expectation keys and negative decimal quantities to normalizeDeclaration; expect EvidenceInputError. Test valid lowercase/uppercase addresses and compare normalized output. With mocked RPC, compare mismatching expectations and unavailable evidence; confirm neither is represented as a verified match. Do not submit or sign transactions.

Pass only the exercised scope if observations match expectations; otherwise record discrepancies and reproduce failures. Preserve sanitized logs or screenshots and link the tested revision.

## Technical interview (suggested 30–45 minutes)

1. Why represent wei quantities with BigInt or decimal strings?
2. How do canonical digests differ from blockchain consensus and trusted provenance?
3. What makes missing RPC evidence different from a mismatch?
4. How does hybrid retrieval fall back when embeddings are unavailable?

Require a live source walkthrough and a small modification in a disposable checkout; rerun relevant tests and explain the result. Score each answer 0 (unsupported), 1 (partial), or 2 (accurate and evidenced). Record the live exercise separately as pass/fail/not attempted. Do not use an AI-generated answer as proof of personal competence.

## Evidence and limitations

Read-only Sepolia evidence does not establish financial authority or transaction ownership. Generated hypotheses are not scientific discoveries; external retrieval evaluation is separate.

[Public CI history](https://github.com/AndrewLamSingapore/the-portal/actions) is separate from this assessment. Existing CI evidence must be tied to the exact tested revision. Owner self-test, AI-assisted review, independently reproduced code and independently assessed personal competency are distinct.

## Reviewer record (not yet completed)

| Field | Result |
| --- | --- |
| Reviewer and independence | Not recorded |
| Commit / OS / dependency versions | Not recorded |
| Commands / actual outcomes / artifact links | Not executed in this assessment |
| Reproduction verdict | Not assessed |
| Interview score / live modification | Not assessed |
| Authorship and AI assistance disclosure | Confirm with candidate and commit evidence |
| Discrepancies and follow-up | Not assessed |

