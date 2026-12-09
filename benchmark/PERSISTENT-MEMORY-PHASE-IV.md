# Phase IV — cross-cycle development evaluation

Paired synthetic C (empty memory) versus D (qualified reopened memory) using the
same existing planner, task, predictions and budget. Outcomes are authored
evaluator labels, withheld from the planner. History is admitted to a synthetic
registry, serialized, reopened, and read at the locked cutoff. Only the memory
input differs. One prospective choice per case; inspection pauses execution.
No real experiments, model calls, live data, or independent evaluation.

Results: 14 paired cases. C {"usable":2,"failed":11,"inspection":0,"executed":13,"cost":13}; D {"usable":3,"failed":8,"inspection":2,"executed":11,"cost":17}.
Beneficial changes 2; harmful changes 1; any change 7.
A usable outcome is a stipulated operationally usable discriminating observation,
not scientific correctness. Cost is simulated test units, excluding inspection
and memory infrastructure. Report all negatives. Selection sensitivity is not
proof of general improvement. Historic failure can be resolved, and an alternative
can be worse. Do not promote current memory policy on this development suite.

Next: distinguish operational failure expiry/resolution from enduring scientific
knowledge; compare no-memory, simple failure-avoidance and governed-memory
policies under prospective independently reviewed outcomes, explicit inspection
cost and replication rules. Preregister held-out tasks and acceptance thresholds
before examining outcomes. Real transactional integration remains unverified.
Run: node --test benchmark/cross-cycle-evaluation-research.test.mjs
