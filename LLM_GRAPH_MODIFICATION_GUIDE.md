# LLM Graph Modification Feature Guide

## Overview

NCPIPE now supports **AI-powered graph modification** where you can describe changes in natural language, and the LLM will automatically modify your pipeline graph accordingly.

## How It Works

### Architecture
```
User Natural Language Request
    ↓
Frontend (AssistantPanel)
    ↓
POST /modify-graph
    ↓
LLM Service (OpenAI GPT-4)
    ↓
Modified Graph JSON
    ↓
Validation & Conversion
    ↓
Updated React Flow Graph
```

## Using the Feature

### 1. Enable Modify Mode

1. Open the **Pipeline Assistant** panel (right side of the screen)
2. Click the mode toggle button in the header
   - 💬 **Chat Mode**: Ask questions, get advice
   - 🔧 **Modify Mode**: Make graph changes

### 2. Describe Your Changes

In **Modify Mode**, you can use natural language to describe changes like:

#### Adding Nodes
```
"Add a preprocessing node at position (100, 200)"
"Insert a new data cleaning step between node-1 and node-2"
"Add three nodes for loading, processing, and saving"
```

#### Removing Nodes
```
"Remove the last node"
"Delete node-3"
"Remove all nodes with 'test' in the name"
```

#### Modifying Connections
```
"Connect node-1 to node-3"
"Remove the connection between node-2 and node-4"
"Create a linear pipeline from the first three nodes"
```

#### Changing Parameters
```
"Set the threshold parameter to 0.5 in node-2"
"Change all batch_size parameters to 32"
"Update the input_path in the first node to '/data/input'"
```

#### Rearranging Layout
```
"Arrange all nodes in a vertical line"
"Space out the nodes more evenly"
"Move node-3 to position (500, 300)"
```

### 3. Review & Apply Changes

1. After the LLM processes your request, you'll see:
   - ✅ Success message
   - **"Apply Changes"** button

2. Click **"Apply Changes"** to update your canvas
3. The graph will be instantly updated with the modifications

## Example Workflows

### Workflow 1: Building a Pipeline from Scratch
```
User: "Create a simple pipeline with three nodes: load_data, process_data, and save_results"
LLM: [Creates graph with 3 nodes connected sequentially]
User: Clicks "Apply Changes"
Result: Three-node pipeline appears on canvas
```

### Workflow 2: Modifying Existing Pipeline
```
User: "Add a validation step between process_data and save_results"
LLM: [Inserts new node and reconnects edges]
User: Clicks "Apply Changes"
Result: New validation node inserted in the middle of pipeline
```

### Workflow 3: Parameter Tuning
```
User: "Set all batch_size parameters to 64 and learning_rate to 0.001"
LLM: [Updates parameters across all nodes]
User: Clicks "Apply Changes"
Result: All parameters updated in the graph
```

## Technical Details

### Backend Endpoint

**POST /modify-graph**

Request:
```json
{
  "instruction": "Add a preprocessing node",
  "nodes": [...],  // Current nodes
  "edges": [...],  // Current edges
  "folder_path": "/path/to/functions"
}
```

Response:
```json
{
  "status": "success",
  "graph_json": "{...}",  // Full NCPipeGraph JSON
  "nodes": [...],  // Modified nodes in ReactFlow format
  "edges": [...],  // Modified edges in ReactFlow format
  "metadata": {...},
  "latency_s": 1.2
}
```

### LLM System Prompt

The LLM is instructed to:
- Understand user's natural language modification request
- Analyze current graph structure
- Apply requested changes while preserving valid structure
- Return valid NCPipeGraph JSON format
- Assign appropriate IDs and positions to new elements

### Validation

The system validates:
- ✅ JSON structure is valid NCPipeGraph schema
- ✅ All edge references point to existing nodes
- ✅ Node IDs are unique
- ✅ Positions are numeric and reasonable
- ✅ Parameters follow expected format

## Capabilities & Limitations

### What the LLM Can Do ✅
- Add/remove nodes and edges
- Modify node parameters and properties
- Rearrange node positions
- Create complex pipeline structures
- Understand context from available functions
- Infer reasonable defaults for missing information

### Current Limitations ⚠️
- Cannot execute the pipeline (use "Run Analysis" for that)
- May need clarification for ambiguous requests
- Position calculations are estimates (manual adjustment may be needed)
- Limited to functions available in your selected folder

## Best Practices

### 1. Be Specific
❌ "Add a node"
✅ "Add a preprocessing node named 'clean_data' at position (200, 100)"

### 2. Use Context
❌ "Connect them"
✅ "Connect the output of load_data to the input of process_data"

### 3. Verify Changes
- Always review the LLM's changes before applying
- Use the canvas preview to check layout
- Test the pipeline execution after modifications

### 4. Iterate Gradually
Instead of:
```
"Create a complete 10-node pipeline with all connections and parameters"
```

Try:
```
1. "Create the main 3-node backbone"
2. "Add preprocessing nodes before the first node"
3. "Add validation nodes after processing"
4. "Set the batch size to 32 in all nodes"
```

## Troubleshooting

### "LLM returned invalid JSON"
- **Cause**: The LLM's response couldn't be parsed as valid graph JSON
- **Solution**: Rephrase your request more clearly, or try a simpler modification

### "No compatible functions found"
- **Cause**: The folder you selected doesn't contain matching Python functions
- **Solution**: Select the correct folder with your pipeline functions

### Changes Don't Appear
- **Cause**: You forgot to click "Apply Changes"
- **Solution**: Look for the green "Apply Changes" button and click it

### Positions Overlap
- **Cause**: The LLM estimated positions that overlap
- **Solution**: Manually drag nodes to better positions, or ask the LLM to "spread out the nodes"

## Advanced Usage

### Combining with Chat Mode

You can alternate between modes:

1. **Chat Mode**: "What parameters should I use for image preprocessing?"
2. **Modify Mode**: "Add an image preprocessing node with the recommended parameters"
3. **Chat Mode**: "Is this pipeline efficient?"
4. **Modify Mode**: "Optimize the pipeline based on your suggestions"

### Batch Operations

```
"For all nodes:
- Set batch_size to 64
- Add a timeout parameter with value 300
- Ensure all have proper error handling flags"
```

### Conditional Modifications

```
"If there are more than 3 nodes, add a checkpoint node in the middle.
Otherwise, just add it at the end."
```

## API Reference

### Frontend Integration

```javascript
import AssistantPanel from './AssistantPanel';

<AssistantPanel 
  nodes={currentNodes}
  edges={currentEdges}
  folderPath="/path/to/functions"
  onGraphModified={(newNodes, newEdges) => {
    // Update your graph state
    setNodes(newNodes);
    setEdges(newEdges);
  }}
/>
```

### Backend Integration

See `server.py` for the `/modify-graph` endpoint implementation.

Key functions:
- `convert_reactflow_to_graph()`: Convert UI format to NCPipeGraph
- `serialize_graph()`: Export to JSON string
- `deserialize_graph()`: Parse JSON to NCPipeGraph
- `convert_graph_to_reactflow()`: Convert back to UI format

## Security Considerations

- LLM API key must be configured in `.env`
- Modifications are validated before being applied
- Only operates on graph structure, not file system
- No arbitrary code execution

## Performance

- Average modification time: 1-3 seconds
- Max tokens for response: 4000 (supports complex graphs)
- Temperature: 0.1 (deterministic output)

## Future Enhancements

Planned features:
- [ ] Undo/redo for modifications
- [ ] Modification history log
- [ ] Pre-defined modification templates
- [ ] Batch modification queue
- [ ] Visual diff preview before applying

---

## Quick Start Example

1. Switch to Modify Mode (click toggle button)
2. Type: `"Create a data pipeline with load, transform, and save nodes"`
3. Wait for LLM response
4. Click "Apply Changes"
5. Your pipeline appears on the canvas! 🎉

**Generated:** ${new Date().toISOString()}
**Version:** NCPIPE v1.0
