"""Offline deterministic research computations, not a scientific authority."""
from .evidence_selection import evidence_selection_round
from .experiment_cover import plan_experiments

__all__ = ["evidence_selection_round", "plan_experiments"]
