# Auto-generated NCPIPE script
# Generated at: 2025-10-29T00:48:29.126Z

# ---- Graph Metadata (Python literals) ----
GRAPH_NODES = [
  {
    "id": "check_zslice_consistency-1",
    "function": "check_zslice_consistency",
    "display_name": "check_zslice_consistency",
    "position": {
      "x": 677,
      "y": 239
    },
    "variables": [
      "rcfpIdx"
    ],
    "inputs": {},
    "block_type": null,
    "width": null,
    "height": null
  },
  {
    "id": "crop3d-2",
    "function": "crop3d",
    "display_name": "crop3d",
    "position": {
      "x": 1129.5075040753932,
      "y": 267.56349470621905
    },
    "variables": [
      "ROI",
      "img",
      "margin",
      "background",
      "returnCoord"
    ],
    "inputs": {},
    "block_type": null,
    "width": null,
    "height": null
  },
  {
    "id": "lin3dinterp-3",
    "function": "lin3dinterp",
    "display_name": "lin3dinterp",
    "position": {
      "x": 1578.8022184946706,
      "y": 276.28766391824394
    },
    "variables": [
      "orgImg",
      "xSample",
      "ySample",
      "zSample"
    ],
    "inputs": {},
    "block_type": null,
    "width": null,
    "height": null
  }
]
GRAPH_EDGES = [
  {
    "id": "echeck_zslice_consistency-1-crop3d-2-1761698690814",
    "source": "check_zslice_consistency-1",
    "target": "crop3d-2"
  },
  {
    "id": "ecrop3d-2-lin3dinterp-3-1761698708231",
    "source": "crop3d-2",
    "target": "lin3dinterp-3"
  }
]

# ---- Imports ----
from check_zslice_consistency import check_zslice_consistency
from crop3d import crop3d
from lin3dinterp import lin3dinterp

# ---- Execution Plan (Topological Order) ----
# Step 1: check_zslice_consistency-1 (depends on: ROOT)
# Step 2: crop3d-2 (depends on: check_zslice_consistency-1)
# Step 3: lin3dinterp-3 (depends on: crop3d-2)

# ---- Function Calls ----
# Step 1 call check_zslice_consistency  [pos=(677,239)]
check_zslice_consistency(rcfpIdx=None)

# Step 2 call crop3d  [pos=(1130,268)]
crop3d(ROI=None, img=None, margin=None, background=None, returnCoord=None)

# Step 3 call lin3dinterp  [pos=(1579,276)]
lin3dinterp(orgImg=None, xSample=None, ySample=None, zSample=None)

# ---- Edge Summary ----
# check_zslice_consistency-1 --> crop3d-2
# crop3d-2 --> lin3dinterp-3
