"""Bounded JSON interface for explicitly synthetic offline research."""
import argparse
import json
import sys

from . import evidence_selection_round, plan_experiments


def unique_object(pairs):
    result = {}
    for key, value in pairs:
        if key in result:
            raise ValueError("Duplicate JSON field")
        result[key] = value
    return result


def reject_constant(value):
    raise ValueError("Non-finite JSON number")


def execute(request):
    if not isinstance(request, dict) or request.get("synthetic_only") is not True:
        raise ValueError("Explicit synthetic_only=true required")
    operation = request.get("operation")
    if operation == "selection" and set(request) == {
        "synthetic_only", "operation", "population", "generation"
    }:
        result = evidence_selection_round(request["population"], request["generation"])
    elif operation == "experiment-cover" and set(request) == {
        "synthetic_only", "operation", "predictions", "costs"
    }:
        result = plan_experiments(request["predictions"], request["costs"])
    else:
        raise ValueError("Unsupported operation or request fields")
    return {"schema": "portal.offline-research.v1", "operation": operation,
            "synthetic_only": True, "authoritative": False, "performed": False,
            "model_calls": 0, "result": result}


def main():
    argparse.ArgumentParser(description=__doc__).parse_args()
    try:
        raw = sys.stdin.buffer.read(131073)
        if len(raw) > 131072:
            raise ValueError("Input exceeds byte limit")
        request = json.loads(raw.decode("utf-8"), object_pairs_hook=unique_object,
                             parse_constant=reject_constant)
        response = json.dumps(execute(request), ensure_ascii=True, allow_nan=False)
        print(response)
    except (ValueError, UnicodeError, TypeError, RecursionError, OverflowError) as exc:
        print("Invalid synthetic request: " + type(exc).__name__, file=sys.stderr)
        return 2
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
