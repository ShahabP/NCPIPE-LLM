"""Math & stats helper functions for test pipelines (migrated)."""
from statistics import mean, median
from typing import Sequence

def to_ints(values: list[str]) -> list[int]:
    return [int(v) for v in values]

def running_sum(values: Sequence[int]) -> list[int]:
    total = 0
    out: list[int] = []
    for v in values:
        total += v
        out.append(total)
    return out

def average(values: Sequence[float]) -> float:
    return float(mean(values)) if values else 0.0

def midpoint(values: Sequence[float]) -> float:
    return float(median(values)) if values else 0.0

def normalize(values: Sequence[float]) -> list[float]:
    if not values:
        return []
    mx = max(values)
    if mx == 0:
        return [0.0 for _ in values]
    return [v / mx for v in values]
