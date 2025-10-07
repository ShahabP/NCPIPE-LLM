"""Composite functions that simulate multi-step pipelines (migrated)."""
from typing import Sequence
from .text_processing import tokenize, lowercase, filter_short, word_frequencies, top_n


def summarize_text_file(file_path: str, top: int = 5) -> list[tuple[str, int]]:
    """Load + tokenize + lowercase + filter + count + top N."""
    with open(file_path, 'r', encoding='utf-8') as f:
        content = f.read()
    tokens = tokenize(content)
    tokens = lowercase(tokens)
    tokens = filter_short(tokens)
    freqs = word_frequencies(tokens)
    return top_n(freqs, n=top)


def join_numbers(a: Sequence[int], b: Sequence[int]) -> list[int]:
    return list(a) + list(b)


def pairwise_sum(a: Sequence[int], b: Sequence[int]) -> list[int]:
    return [x + y for x, y in zip(a, b)]
