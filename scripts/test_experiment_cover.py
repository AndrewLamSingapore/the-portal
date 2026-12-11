import itertools
import random
import unittest

from experiment_cover import plan_experiments


class ExperimentCoverTests(unittest.TestCase):
    def test_known_minimum_and_indistinguishable_pair(self):
        predictions = {"a": {"x": "0", "y": "0", "z": "A"},
                       "b": {"x": "0", "y": "1", "z": "B"},
                       "c": {"x": "1", "y": "0", "z": "C"},
                       "d": {"x": "1", "y": "0", "z": "C"}}
        result = plan_experiments(predictions, {"x": 1, "y": 2, "z": 10})
        self.assertEqual(result["optimal_tests"], ["x", "y"])
        self.assertEqual(result["optimal_cost"], 3)
        self.assertEqual(result["indistinguishable_pairs"], [["c", "d"]])
        self.assertEqual(result["distinguishable_pairs"], 5)

    def test_no_possible_distinction(self):
        result = plan_experiments({"a": {"x": "same"}, "b": {"x": "same"}}, {"x": 3})
        self.assertEqual(result["optimal_tests"], [])
        self.assertEqual(result["greedy_cost"], 0)
        self.assertEqual(result["distinguishable_pairs"], 0)

    def test_against_independent_set_oracle(self):
        rng = random.Random(20261211)
        for _ in range(80):
            costs = {str(t): rng.randrange(1, 8) for t in range(6)}
            predictions = {str(h): {t: str(rng.randrange(3)) for t in costs}
                           for h in range(5)}
            pairs = list(itertools.combinations(predictions, 2))
            def distinctions(tests):
                return {(a, b) for a, b in pairs
                        if any(predictions[a][t] != predictions[b][t] for t in tests)}
            target = distinctions(costs)
            choices = [group for size in range(7)
                       for group in itertools.combinations(sorted(costs), size)
                       if distinctions(group) == target]
            expected = min(choices, key=lambda g: (sum(costs[t] for t in g), len(g), g))
            result = plan_experiments(predictions, costs)
            self.assertEqual(result["optimal_tests"], list(expected))
            self.assertEqual(distinctions(result["greedy_tests"]), target)
            self.assertLessEqual(result["optimal_cost"], result["greedy_cost"])

    def test_invalid_contract(self):
        for p, c in [({}, {"x": 1}), ({"a": {"x": "a"}, "b": {}}, {"x": 1}),
                     ({"a": {"x": "a"}, "b": {"x": "b"}}, {"x": True}),
                     ({"a": {"x": "a"}, "b": {"x": "b"}}, {"x": 0}),
                     ({"a": {"x": ""}, "b": {"x": "b"}}, {"x": 1})]:
            with self.subTest(p=p, c=c), self.assertRaises(ValueError):
                plan_experiments(p, c)


if __name__ == "__main__":
    unittest.main()
