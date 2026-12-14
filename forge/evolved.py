"""Evolved attacks within plausible LLM-buyer behaviour (learn/evolve.py --space llm), as buyer families.

The 12 confirmed attacks that cost the seller most, and the 12 where it did most worse than the planner alone.
Each becomes a family whose settings vary by 15% around the found ones, so they can be judged like any other family.
"""
import json
from pathlib import Path

from .redteam import _family

FOUND = Path(__file__).with_name("evolved.json")

if FOUND.exists():
    for _entry in json.loads(FOUND.read_text()):
        globals()[_entry["name"]] = _family(_entry, __name__)
