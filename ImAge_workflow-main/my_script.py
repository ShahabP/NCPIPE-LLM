# Auto-generated NCPIPE script
# Generated at: 2025-10-27T07:01:50.133Z

# ---- Graph Metadata (Python literals) ----
GRAPH_NODES = [
  {
    "id": "analyze-1",
    "function": "analyze",
    "display_name": "analyze",
    "position": {
      "x": 370.2307864194644,
      "y": 4.017601816252608
    },
    "variables": [
      "data"
    ],
    "inputs": {},
    "block_type": null,
    "width": null,
    "height": null
  },
  {
    "id": "feature_extract-2",
    "function": "feature_extract",
    "display_name": "feature_extract",
    "position": {
      "x": 944.8021192253059,
      "y": 285.50161176428304
    },
    "variables": [
      "data",
      "threshold"
    ],
    "inputs": {},
    "block_type": null,
    "width": null,
    "height": null
  }
]
GRAPH_EDGES = [
  {
    "id": "eanalyze-1-feature_extract-2-1761542481104",
    "source": "analyze-1",
    "target": "feature_extract-2"
  }
]

# ---- Imports ----
from analyze import analyze
from feature_extract import feature_extract

# ---- Execution Plan (Topological Order) ----
# Step 1: analyze-1 (depends on: ROOT)
# Step 2: feature_extract-2 (depends on: analyze-1)

# ---- Function Calls ----
# Step 1 call analyze  [pos=(370,4)]
analyze(data=None)

# Step 2 call feature_extract  [pos=(945,286)]
feature_extract(data=None, threshold=None)

# ---- Edge Summary ----
# analyze-1 --> feature_extract-2
