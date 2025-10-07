"""Example data loading functions for pipeline testing (migrated to test_functions)."""
from pathlib import Path
import json
import csv

def load_text(file_path: str) -> str:
    """Load a UTF-8 text file and return its contents."""
    with open(file_path, 'r', encoding='utf-8') as f:
        return f.read()

def load_lines(file_path: str) -> list[str]:
    """Return file lines without trailing newlines."""
    return load_text(file_path).splitlines()

def load_json(file_path: str) -> dict:
    """Load JSON document into a dict."""
    with open(file_path, 'r', encoding='utf-8') as f:
        return json.load(f)

def load_csv(file_path: str) -> list[dict]:
    """Load a small CSV file into a list of row dicts."""
    rows: list[dict] = []
    with open(file_path, 'r', encoding='utf-8') as f:
        reader = csv.DictReader(f)
        for row in reader:
            rows.append(dict(row))
    return rows

def ensure_file_exists(file_path: str) -> bool:
    """Utility: returns True if file exists on disk."""
    return Path(file_path).is_file()
