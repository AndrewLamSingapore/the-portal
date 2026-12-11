"""End-to-end acceptance for the Python-owned offline research entrypoint."""
import json
from pathlib import Path
import subprocess
import sys
import unittest

ROOT = Path(__file__).resolve().parents[1]


def invoke(raw):
    return subprocess.run([sys.executable, "-m", "portal_core"], cwd=ROOT,
                          input=raw, text=True, capture_output=True, timeout=15)


class OfflineCoreTests(unittest.TestCase):
    def test_selection(self):
        keys = ("accuracy", "evidence", "novelty", "utility", "robustness",
                "efficiency", "calibration", "constraint_compliance")
        population = [{"id":"A", "confidence":.5, "state":"EMERGING",
                       "fitness":dict.fromkeys(keys,.5)}]
        request = {"synthetic_only":True, "operation":"selection",
                   "population":population, "generation":1}
        result = invoke(json.dumps(request))
        self.assertEqual(result.returncode,0,result.stderr)
        output = json.loads(result.stdout)
        self.assertFalse(output["authoritative"])
        self.assertFalse(output["performed"])
        self.assertEqual(output["model_calls"],0)
        self.assertEqual(output["result"]["evaluated"][0]["candidate"]["evidence"][0]["basis"],"SIMULATION")

    def test_experiment_cover(self):
        request = {"synthetic_only":True, "operation":"experiment-cover",
                   "predictions":{"a":{"x":"0","y":"0"},"b":{"x":"1","y":"1"}},
                   "costs":{"x":1,"y":2}}
        result = invoke(json.dumps(request))
        self.assertEqual(result.returncode,0,result.stderr)
        self.assertEqual(json.loads(result.stdout)["result"]["optimal_tests"],["x"])

    def test_invalid_requests(self):
        for raw in ('{}','{"synthetic_only":false}', '{"synthetic_only":true,"synthetic_only":true}',
                    '{"synthetic_only":true,"operation":"selection","population":[],"generation":NaN}',
                    '{"synthetic_only":true,"operation":"selection","population":[],"generation":1,"extra":1}',
                    ' '*131073):
            result = invoke(raw)
            self.assertEqual(result.returncode,2,result.stderr)
            self.assertEqual(result.stdout,"")


if __name__ == "__main__":
    unittest.main()
