#!/bin/bash

echo "Testing /modify-graph endpoint..."
echo ""

# Test 1: Add a node
echo "Test 1: Adding a preprocessing node"
curl -s -X POST http://localhost:8000/modify-graph \
  -H 'Content-Type: application/json' \
  -d '{
    "instruction": "Add a preprocessing node named clean_data",
    "nodes": [
      {
        "id": "load-1",
        "type": "custom",
        "data": {
          "label": "load_data",
          "inputs": {},
          "variables": []
        },
        "position": {"x": 100, "y": 100}
      }
    ],
    "edges": [],
    "folder_path": "/Users/shahabpasha/Sonnet/ncpipe/sample_functions"
  }' | jq '{status: .status, node_count: (.nodes | length), edge_count: (.edges | length)}'

echo ""
echo "---"
echo ""

# Test 2: Simple health check
echo "Test 2: Health check"
curl -s -X GET http://localhost:8000/health | jq '.'

echo ""
echo "---"
echo ""

# Test 3: Check endpoint exists
echo "Test 3: Checking if endpoint exists (should get 400 for empty instruction, not 404)"
curl -s -X POST http://localhost:8000/modify-graph \
  -H 'Content-Type: application/json' \
  -d '{"instruction": ""}' | jq '{error: .error, status: .status}'

echo ""
echo "Tests complete!"
