"""Bounded Python candidate for the Portal's deterministic evidence simulation.

This is a simulation-only reference, not scientific evidence or a live engine.
Only well-formed synthetic candidates are accepted; no network or persistence.
"""
import math

FITNESS_KEYS = ("accuracy", "evidence", "novelty", "utility", "robustness",
                "efficiency", "calibration", "constraint_compliance")


def _unit(value):
    if type(value) not in (int, float) or not 0 <= value <= 1 or not math.isfinite(value):
        raise ValueError("Expected a finite unit-interval score")
    return value


def _clamp(value):
    return max(0, min(1, value))


def _validate(population, generation):
    if type(generation) is not int or not 1 <= generation <= 1_000_000:
        raise ValueError("Invalid generation")
    if not isinstance(population, list) or len(population) > 128:
        raise ValueError("Invalid bounded population")
    seen = set()
    for item in population:
        if not isinstance(item, dict):
            raise ValueError("Expected a candidate object")
        identifier = item.get("id")
        if not isinstance(identifier, str) or not 1 <= len(identifier) <= 128 or identifier in seen:
            raise ValueError("Invalid or duplicate candidate identifier")
        seen.add(identifier)
        _unit(item.get("confidence"))
        if item.get("state") not in ("EMERGING", "LIVING", "CONTESTED", "DORMANT", "DEAD", "REBORN"):
            raise ValueError("Invalid candidate state")
        fitness = item.get("fitness")
        if not isinstance(fitness, dict):
            raise ValueError("Missing fitness")
        for key in FITNESS_KEYS:
            _unit(fitness.get(key))
        for key in ("predictions", "falsifiers"):
            values = item.get(key, [])
            if not isinstance(values, list) or any(not isinstance(v, str) for v in values):
                raise ValueError("Expected text list")
        for key in ("evidence", "history"):
            if not isinstance(item.get(key, []), list):
                raise ValueError("Expected history list")
        if "discriminating_test" in item and not isinstance(item["discriminating_test"], str):
            raise ValueError("Expected test text")


def propose_experiment(candidate, population):
    identifier = candidate["id"]
    rival = next((other["id"] for other in population if other["id"] != identifier), None)
    predictions = candidate.get("predictions", [])
    falsifiers = candidate.get("falsifiers", [])
    return {
        "id": f"EXP-{identifier}", "target_id": identifier, "rival_id": rival,
        "question": candidate.get("discriminating_test") or
        f"What observation would separate {identifier} from its strongest alternative?",
        "predicted_support": (predictions[0] if predictions else None) or
        "The target-specific predicted observation occurs.",
        "predicted_failure": (falsifiers[0] if falsifiers else None) or
        "The target-specific falsifying observation occurs.",
        "execution": "SANDBOX_SIMULATION", "risk": "GREEN",
    }


def deterministic_outcome(experiment, candidate, generation):
    # JS spreads by code point but charCodeAt(0) returns its first UTF-16 unit.
    signature = generation * 31 + sum(
        ord(c) if ord(c) <= 0xFFFF else 0xD800 + ((ord(c) - 0x10000) >> 10)
        for c in candidate["id"]
    )
    bucket = signature % 7
    if bucket <= 1:
        return dict(polarity="CONTRADICTS", magnitude=.22,
                    observation=experiment["predicted_failure"], surprise=bucket == 0)
    if bucket <= 4:
        return dict(polarity="SUPPORTS", magnitude=.14,
                    observation=experiment["predicted_support"], surprise=False)
    return dict(polarity="NEUTRAL", magnitude=.04,
                observation="The experiment is non-discriminating at current resolution.",
                surprise=bucket == 6)


def apply_selection(candidate, outcome, generation):
    polarity = outcome["polarity"]
    direction = 1 if polarity == "SUPPORTS" else -1 if polarity == "CONTRADICTS" else 0
    delta = direction * outcome["magnitude"]
    confidence = _clamp(candidate["confidence"] + delta)
    fitness = dict(candidate["fitness"])
    fitness["evidence"] = _clamp(fitness["evidence"] + delta)
    fitness["accuracy"] = _clamp(fitness["accuracy"] + delta * .7)
    fitness["calibration"] = _clamp(fitness["calibration"] + (.02 if polarity == "NEUTRAL" else .04))
    fitness["robustness"] = _clamp(fitness["robustness"] +
                                  (.04 if polarity == "SUPPORTS" else -.06 if polarity == "CONTRADICTS" else 0))
    falsified = polarity == "CONTRADICTS" and outcome["observation"] in candidate.get("falsifiers", [])
    state = ("DEAD" if falsified or confidence <= .12 else
             "CONTESTED" if polarity == "CONTRADICTS" and confidence < .4 else
             "LIVING" if confidence >= .55 else candidate["state"])
    return {**candidate, "confidence": confidence, "fitness": fitness, "state": state,
            "evidence": [*candidate.get("evidence", []), {
                "id": f"E-G{generation}-{candidate['id']}", "polarity": polarity,
                "basis": "SIMULATION", "summary": outcome["observation"]}],
            "history": [*candidate.get("history", []), {
                "at": f"GENERATION_{generation}_EXPERIMENT", "event": polarity,
                "confidence": confidence, "state": state}]}


def _dominates(a, b):
    return (all(a["fitness"][key] >= b["fitness"][key] for key in FITNESS_KEYS)
            and any(a["fitness"][key] > b["fitness"][key] for key in FITNESS_KEYS))


def evidence_selection_round(population, generation=1):
    _validate(population, generation)
    evaluated = []
    for candidate in population:
        experiment = propose_experiment(candidate, population)
        outcome = deterministic_outcome(experiment, candidate, generation)
        evaluated.append(dict(candidate=apply_selection(candidate, outcome, generation),
                              experiment=experiment, outcome=outcome))
    survivors = [row["candidate"] for row in evaluated if row["candidate"]["state"] != "DEAD"]
    frontier = [a for a in survivors if not any(b is not a and _dominates(b, a) for b in survivors)]
    surprises = [dict(parent_id=row["candidate"]["id"], observation=row["outcome"]["observation"],
                      polarity=row["outcome"]["polarity"])
                 for row in evaluated if row["outcome"]["surprise"]]
    return dict(evaluated=evaluated, survivors=survivors, frontier=frontier, surprises=surprises)
