"""Simple text transformation functions for pipeline experimentation (migrated)."""
from collections import Counter
from typing import Iterable

def tokenize(text: str) -> list[str]:
    """Naive whitespace tokenizer."""
    return [t for t in text.split() if t]

def lowercase(tokens: list[str]) -> list[str]:
    return [t.lower() for t in tokens]

def filter_short(tokens: list[str], min_len: int = 3) -> list[str]:
    return [t for t in tokens if len(t) >= min_len]

def word_frequencies(tokens: Iterable[str]) -> dict[str, int]:
    return dict(Counter(tokens))

def top_n(freqs: dict[str, int], n: int = 10) -> list[tuple[str, int]]:
    return sorted(freqs.items(), key=lambda kv: kv[1], reverse=True)[:n]
