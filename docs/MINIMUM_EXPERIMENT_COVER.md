# Minimum-cost synthetic experiment cover — candidate

The existing competing-hypotheses diagnostic ranks individual pending tests by unresolved pair distinctions. This isolated Python experiment instead selects a complete set of tests before observations, minimizing stipulated additive cost while covering every pair distinguishable by the supplied categorical predictions. It preserves pairs that no test can distinguish. A greedy distinctions-per-cost comparator is reported alongside the exact solution. The deterministic tie-break is total cost, then number of tests, then lexicographic test IDs. The search is bounded to eight candidates and sixteen tests (65,536 subsets); all costs are positive integer teaching units. No actual expenses or test execution.

Run from repository root:
```sh
python -m unittest discover -s scripts -p test_experiment_cover.py -v
```

The test suite includes an independent set-based oracle on 80 fixed-seed synthetic plans. The planner is not an observation reviewer, posterior, information-gain estimator, feasibility checker or hypothesis lifecycle engine. Differing predictions do not imply an observation will match either; matching neither is not a contrast. The cost assumptions omit dependencies, sequencing, uncertainty, capacity, and ethical or safety constraints. Before claiming operational value, preregister a held-out planning evaluation with independent reviewers under [estate outcome validation #82](https://github.com/AndrewLamSingapore/AndrewLamSingapore/issues/82). No live API, model, storage, external calls or deployment changes.
