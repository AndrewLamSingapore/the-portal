"""Compatibility import for existing offline tests and callers."""
from pathlib import Path
import sys

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from portal_core.evidence_selection import *  # noqa: F401,F403
