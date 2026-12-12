"""Synthetic categorical experiment planning; never scientific or execution authority."""
from itertools import combinations
from fractions import Fraction


def _label(value):
    return isinstance(value, str) and 0 < len(value.strip()) <= 128 and len(value) <= 128


def plan_experiments(predictions, costs):
    """Exact minimum-cost cover of distinguishable pairs, versus greedy cover.

    Costs are stipulated positive integer units, not actual money or feasibility.
    Every hypothesis predicts one categorical outcome for each planned test.
    """
    if not isinstance(predictions, dict) or not 2 <= len(predictions) <= 8:
        raise ValueError("Expected 2–8 synthetic hypotheses")
    if not isinstance(costs, dict) or not 1 <= len(costs) <= 16:
        raise ValueError("Expected 1–16 planned tests")
    if any(not _label(k) or type(v) is not int or not 1 <= v <= 10000
           for k, v in costs.items()):
        raise ValueError("Invalid test identifier or cost")
    for name, rows in predictions.items():
        if not _label(name) or not isinstance(rows, dict) or set(rows) != set(costs):
            raise ValueError("Unmatched prediction plan")
        if not all(_label(v) for v in rows.values()):
            raise ValueError("Invalid categorical prediction")
    tests = sorted(costs)
    pairs = list(combinations(sorted(predictions), 2))
    masks = {t: sum(1 << i for i, (a, b) in enumerate(pairs)
                    if predictions[a][t] != predictions[b][t]) for t in tests}
    target = 0
    for mask in masks.values():
        target |= mask
    # Exact exhaustive search with bounded 2**16 subsets. No runtime actions.
    best = (0, 0, ()) if target == 0 else None
    for size in range(1, len(tests)+1):
        for group in combinations(tests, size):
            cost = sum(costs[t] for t in group)
            key = (cost, size, group)
            if best is not None and key >= best:
                continue
            cover = 0
            for t in group:
                cover |= masks[t]
            if cover == target:
                best = key
    remaining = target
    greedy = []
    while remaining:
        eligible = [t for t in tests if masks[t] & remaining]
        chosen = min(eligible, key=lambda t: (
            -Fraction((masks[t] & remaining).bit_count(), costs[t]), costs[t], t))
        greedy.append(chosen)
        remaining &= ~masks[chosen]
    return {"synthetic_only": True,
            "total_pairs": len(pairs),
            "distinguishable_pairs": target.bit_count(),
            "indistinguishable_pairs": [list(pair) for i, pair in enumerate(pairs)
                                        if not target & (1 << i)],
            "optimal_tests": list(best[2]), "optimal_cost": best[0],
            "greedy_tests": greedy, "greedy_cost": sum(costs[t] for t in greedy),
            "test_pair_counts": {t: masks[t].bit_count() for t in tests},
            "limitations": "Exact only for stipulated categorical predictions and additive costs; "
                           "no evidence, probability, scientific truth, feasibility or execution authority."}
