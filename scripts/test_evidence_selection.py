"""Differential tests for the bounded, synthetic Python simulation."""
import copy
import json
from pathlib import Path
import subprocess
import unittest

from evidence_selection import FITNESS_KEYS, evidence_selection_round


def candidate(identifier, score, confidence, falsifiers=None):
    return dict(id=identifier, confidence=confidence, state="EMERGING",
                fitness={key: score for key in FITNESS_KEYS},
                predictions=["synthetic support"], falsifiers=falsifiers or [],
                evidence=[], history=[])


class SelectionParity(unittest.TestCase):
    def test_full_round_matches_javascript(self):
        population = [candidate(f"HYP-{i}", i / 7, (7-i) / 7,
                                ["synthetic contradiction"] if i % 2 else [])
                      for i in range(8)]
        population.extend([candidate("水🌊", .5, .55), candidate("alpha", 0, .12)])
        original = copy.deepcopy(population)
        fixtures = [{"population": population, "generation": g} for g in range(1, 15)]
        fixtures.append({"population": [], "generation": 1})
        js = subprocess.run(
            ["node", "--input-type=module", "-e", """
import fs from 'node:fs';
import { evidenceSelectionRound } from './lib/evidence-selection.js';
const cases = JSON.parse(fs.readFileSync(0, 'utf8'));
console.log(JSON.stringify(cases.map(x=>evidenceSelectionRound(x.population,x.generation))));
"""],
            cwd=Path(__file__).resolve().parents[1], input=json.dumps(fixtures),
            text=True, capture_output=True, check=True, timeout=30,
        )
        actual = [evidence_selection_round(**fixture) for fixture in fixtures]
        self.assertEqual(actual, json.loads(js.stdout))
        self.assertEqual(population, original)
        self.assertEqual({r["outcome"]["polarity"] for a in actual for r in a["evaluated"]},
                         {"SUPPORTS", "CONTRADICTS", "NEUTRAL"})
        self.assertTrue(any(a["surprises"] for a in actual))
        self.assertTrue(any(r["candidate"]["state"] == "DEAD" for a in actual for r in a["evaluated"]))

    def test_invalid_inputs_fail_closed(self):
        c = candidate("a", .5, .5)
        for generation in (0, -1, True, 1.5, 1_000_001):
            with self.assertRaises(ValueError):
                evidence_selection_round([c], generation)
        for population in ([c, c], [candidate("bad", float("nan"), .5)],
                           [candidate("bad", .5, True)], [{}], None):
            with self.assertRaises(ValueError):
                evidence_selection_round(population)


if __name__ == "__main__":
    unittest.main()
