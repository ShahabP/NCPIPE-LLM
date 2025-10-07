"""Test functions package for ncpipe pipeline experimentation.

This mirrors the previously named sample_functions package.
"""
from .io_loaders import load_text, load_lines, load_json, load_csv, ensure_file_exists
from .text_processing import tokenize, lowercase, filter_short, word_frequencies, top_n
from .math_stats import to_ints, running_sum, average, midpoint, normalize
from .pipeline_examples import summarize_text_file, join_numbers, pairwise_sum

__all__ = [
    'load_text', 'load_lines', 'load_json', 'load_csv', 'ensure_file_exists',
    'tokenize', 'lowercase', 'filter_short', 'word_frequencies', 'top_n',
    'to_ints', 'running_sum', 'average', 'midpoint', 'normalize',
    'summarize_text_file', 'join_numbers', 'pairwise_sum'
]
