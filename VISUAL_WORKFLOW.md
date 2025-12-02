# LLM Graph Modification - Visual Workflow

## User Interface Flow

```
┌─────────────────────────────────────────────────────────────────────┐
│                      NCPIPE Application                             │
│                                                                     │
│  ┌──────────────────────┐              ┌────────────────────────┐  │
│  │   ReactFlow Canvas   │              │  Pipeline Assistant    │  │
│  │                      │              │                        │  │
│  │  ┌────┐   ┌────┐    │              │  ┌──────────────────┐  │  │
│  │  │ N1 │──▶│ N2 │    │              │  │ 💬 Chat  🔧 Modify│  │  │
│  │  └────┘   └────┘    │              │  └──────────────────┘  │  │
│  │     │                │              │                        │  │
│  │  ┌─▼──┐             │              │  Mode Banner:          │  │
│  │  │ N3 │             │   ◀─────────▶│  🔧 Modification Mode  │  │
│  │  └────┘             │   Updates    │                        │  │
│  │                      │              │  User Input:           │  │
│  └──────────────────────┘              │  ┌──────────────────┐  │  │
│                                         │  │"Add preprocessing││  │
│                                         │  │node between N1   ││  │
│                                         │  │and N2"           ││  │
│                                         │  └──────────────────┘  │  │
│                                         │  [Modify] button       │  │
│                                         │                        │  │
│                                         │  ✅ Graph modified!    │  │
│                                         │  [Apply Changes]       │  │
│                                         └────────────────────────┘  │
└─────────────────────────────────────────────────────────────────────┘
```

## Backend Processing Pipeline

```
┌─────────────────────────────────────────────────────────────────────────┐
│                    POST /modify-graph Endpoint                          │
└─────────────────────────────────────────────────────────────────────────┘
                                    │
                                    ▼
┌─────────────────────────────────────────────────────────────────────────┐
│  Step 1: Receive Request                                               │
│  ┌───────────────────────────────────────────────────────────────────┐ │
│  │ {                                                                  │ │
│  │   "instruction": "Add preprocessing node",                        │ │
│  │   "nodes": [...],                                                 │ │
│  │   "edges": [...],                                                 │ │
│  │   "folder_path": "/path/to/functions"                             │ │
│  │ }                                                                  │ │
│  └───────────────────────────────────────────────────────────────────┘ │
└─────────────────────────────────────────────────────────────────────────┘
                                    │
                                    ▼
┌─────────────────────────────────────────────────────────────────────────┐
│  Step 2: Convert to NCPipeGraph                                        │
│  ┌───────────────────────────────────────────────────────────────────┐ │
│  │ convert_reactflow_to_graph(nodes, edges, folder_path)             │ │
│  │    ↓                                                               │ │
│  │ NCPipeGraph object with metadata, nodes, edges, execution_order   │ │
│  └───────────────────────────────────────────────────────────────────┘ │
└─────────────────────────────────────────────────────────────────────────┘
                                    │
                                    ▼
┌─────────────────────────────────────────────────────────────────────────┐
│  Step 3: Serialize to JSON                                             │
│  ┌───────────────────────────────────────────────────────────────────┐ │
│  │ serialize_graph(graph)                                             │ │
│  │    ↓                                                               │ │
│  │ Complete JSON string representation                                │ │
│  └───────────────────────────────────────────────────────────────────┘ │
└─────────────────────────────────────────────────────────────────────────┘
                                    │
                                    ▼
┌─────────────────────────────────────────────────────────────────────────┐
│  Step 4: Build Context for LLM                                         │
│  ┌───────────────────────────────────────────────────────────────────┐ │
│  │ System Prompt:                                                     │ │
│  │ "You are an AI that modifies pipeline graphs..."                  │ │
│  │                                                                    │ │
│  │ User Prompt:                                                       │ │
│  │ - Current Graph JSON                                               │ │
│  │ - Available Functions Inventory                                    │ │
│  │ - User Instruction                                                 │ │
│  └───────────────────────────────────────────────────────────────────┘ │
└─────────────────────────────────────────────────────────────────────────┘
                                    │
                                    ▼
┌─────────────────────────────────────────────────────────────────────────┐
│  Step 5: Call OpenAI API                                               │
│  ┌───────────────────────────────────────────────────────────────────┐ │
│  │ client.chat.completions.create(                                    │ │
│  │   model="gpt-4o-mini",                                             │ │
│  │   temperature=0.1,                                                 │ │
│  │   max_tokens=4000,                                                 │ │
│  │   messages=[system_prompt, user_prompt]                            │ │
│  │ )                                                                  │ │
│  └───────────────────────────────────────────────────────────────────┘ │
└─────────────────────────────────────────────────────────────────────────┘
                                    │
                                    ▼
┌─────────────────────────────────────────────────────────────────────────┐
│  Step 6: Clean & Validate Response                                     │
│  ┌───────────────────────────────────────────────────────────────────┐ │
│  │ 1. Strip markdown code blocks (```json, ```)                       │ │
│  │ 2. Validate JSON syntax                                            │ │
│  │ 3. Deserialize to NCPipeGraph                                      │ │
│  │ 4. Validate schema compliance                                      │ │
│  │ 5. Check node IDs, edge references                                 │ │
│  └───────────────────────────────────────────────────────────────────┘ │
└─────────────────────────────────────────────────────────────────────────┘
                                    │
                                    ▼
┌─────────────────────────────────────────────────────────────────────────┐
│  Step 7: Convert Back to ReactFlow                                     │
│  ┌───────────────────────────────────────────────────────────────────┐ │
│  │ convert_graph_to_reactflow(graph)                                  │ │
│  │    ↓                                                               │ │
│  │ Returns: (reactflow_nodes, reactflow_edges)                        │ │
│  └───────────────────────────────────────────────────────────────────┘ │
└─────────────────────────────────────────────────────────────────────────┘
                                    │
                                    ▼
┌─────────────────────────────────────────────────────────────────────────┐
│  Step 8: Return Success Response                                       │
│  ┌───────────────────────────────────────────────────────────────────┐ │
│  │ {                                                                  │ │
│  │   "status": "success",                                             │ │
│  │   "graph_json": "{...}",                                           │ │
│  │   "nodes": [...],                                                  │ │
│  │   "edges": [...],                                                  │ │
│  │   "metadata": {...},                                               │ │
│  │   "latency_s": 1.5                                                 │ │
│  │ }                                                                  │ │
│  └───────────────────────────────────────────────────────────────────┘ │
└─────────────────────────────────────────────────────────────────────────┘
```

## Frontend State Update Flow

```
┌─────────────────────────────────────────────────────────────────────────┐
│  AssistantPanel Component                                              │
└─────────────────────────────────────────────────────────────────────────┘
                    │
                    │ User clicks "Modify" button
                    ▼
┌─────────────────────────────────────────────────────────────────────────┐
│  sendMessage() Function                                                │
│  ┌───────────────────────────────────────────────────────────────────┐ │
│  │ if (modifyMode) {                                                  │ │
│  │   POST /modify-graph                                               │ │
│  │ } else {                                                           │ │
│  │   POST /chat                                                       │ │
│  │ }                                                                  │ │
│  └───────────────────────────────────────────────────────────────────┘ │
└─────────────────────────────────────────────────────────────────────────┘
                    │
                    │ Response received
                    ▼
┌─────────────────────────────────────────────────────────────────────────┐
│  Store Modified Graph in Message                                       │
│  ┌───────────────────────────────────────────────────────────────────┐ │
│  │ assistantMsg = {                                                   │ │
│  │   role: 'assistant',                                               │ │
│  │   content: '✅ Graph modified successfully!',                      │ │
│  │   modifiedGraph: {                                                 │ │
│  │     nodes: [...],                                                  │ │
│  │     edges: [...],                                                  │ │
│  │     metadata: {...}                                                │ │
│  │   }                                                                │ │
│  │ }                                                                  │ │
│  └───────────────────────────────────────────────────────────────────┘ │
└─────────────────────────────────────────────────────────────────────────┘
                    │
                    │ Display message with "Apply Changes" button
                    ▼
┌─────────────────────────────────────────────────────────────────────────┐
│  User Reviews Changes                                                  │
│  ┌───────────────────────────────────────────────────────────────────┐ │
│  │ Message: "✅ Graph modified successfully!"                         │ │
│  │ [Apply Changes] button visible                                     │ │
│  └───────────────────────────────────────────────────────────────────┘ │
└─────────────────────────────────────────────────────────────────────────┘
                    │
                    │ User clicks "Apply Changes"
                    ▼
┌─────────────────────────────────────────────────────────────────────────┐
│  applyGraphChanges() Function                                          │
│  ┌───────────────────────────────────────────────────────────────────┐ │
│  │ onGraphModified(modifiedGraph.nodes, modifiedGraph.edges)          │ │
│  │    ↓                                                               │ │
│  │ Calls parent callback in App.js                                    │ │
│  └───────────────────────────────────────────────────────────────────┘ │
└─────────────────────────────────────────────────────────────────────────┘
                    │
                    │ Parent updates state
                    ▼
┌─────────────────────────────────────────────────────────────────────────┐
│  App.js State Update                                                   │
│  ┌───────────────────────────────────────────────────────────────────┐ │
│  │ setNodes(newNodes)                                                 │ │
│  │ setEdges(newEdges)                                                 │ │
│  │    ↓                                                               │ │
│  │ Zustand store updates                                              │ │
│  │    ↓                                                               │ │
│  │ LocalStorage persists changes                                      │ │
│  └───────────────────────────────────────────────────────────────────┘ │
└─────────────────────────────────────────────────────────────────────────┘
                    │
                    │ React re-renders
                    ▼
┌─────────────────────────────────────────────────────────────────────────┐
│  ReactFlow Canvas Updates                                              │
│  ┌───────────────────────────────────────────────────────────────────┐ │
│  │ New nodes and edges visible on canvas                             │ │
│  │ Graph reflects LLM modifications                                   │ │
│  │ ✓ Complete!                                                        │ │
│  └───────────────────────────────────────────────────────────────────┘ │
└─────────────────────────────────────────────────────────────────────────┘
```

## Error Handling Flow

```
┌─────────────────────────────────────────────────────────────────────────┐
│  Error Cases & Handling                                                │
└─────────────────────────────────────────────────────────────────────────┘
                    │
                    ├─── Empty Instruction
                    │         ↓
                    │    Return 400: "Empty instruction"
                    │
                    ├─── Invalid Graph JSON
                    │         ↓
                    │    Return 400: "Failed to serialize current graph"
                    │
                    ├─── LLM API Error
                    │         ↓
                    │    Return 500: "LLM API error: [sanitized message]"
                    │
                    ├─── Invalid Response JSON
                    │         ↓
                    │    Return 500: "LLM returned invalid JSON"
                    │         + raw_response preview (500 chars)
                    │
                    └─── Network Error
                              ↓
                         Display error message in UI
                         User can retry or switch modes
```

## Mode Toggle Visual State

```
Chat Mode (💬):
┌────────────────────────────────┐
│ Pipeline Assistant   [💬 Chat] │
├────────────────────────────────┤
│ Ask anything about ordering,  │
│ parameters, or next steps...   │
│                                │
│ [Include code context] ☐       │
│ ┌────────────────────────────┐ │
│ │ Your question here...      │ │
│ └────────────────────────────┘ │
│              [Send]            │
└────────────────────────────────┘

Modify Mode (🔧):
┌────────────────────────────────┐
│ Pipeline Assistant  [🔧 Modify]│
├────────────────────────────────┤
│ 🔧 Graph Modification Mode:   │
│ Describe changes you want...   │
├────────────────────────────────┤
│ Tell me how to modify your    │
│ graph (e.g., "add a node")     │
│ ┌────────────────────────────┐ │
│ │ Modification request...    │ │
│ └────────────────────────────┘ │
│              [Modify]          │
└────────────────────────────────┘
```

## Success Flow Visualization

```
Time: 0s
User types: "Add preprocessing node"
├─ UI: Input captured
└─ State: modifyMode = true

Time: 0.1s
User clicks [Modify]
├─ UI: Button disabled, "Modifying graph..." shown
└─ Network: POST /modify-graph sent

Time: 0.2s - 2.5s
Backend processing
├─ Convert graph to JSON
├─ Build LLM prompt
├─ Call OpenAI API
├─ Validate response
└─ Convert back to ReactFlow

Time: 2.5s
Response received
├─ UI: Success message shown
│   "✅ Graph modified successfully!"
│   [Apply Changes] button appears
└─ State: modifiedGraph stored in message

Time: 2.6s - ?
User reviews changes
└─ UI: Message visible, waiting for user action

Time: ?
User clicks [Apply Changes]
├─ Callback: onGraphModified() called
├─ State: setNodes(), setEdges() executed
├─ Storage: Zustand + LocalStorage updated
└─ UI: Canvas re-renders with new graph

Time: ? + 0.1s
Complete!
├─ UI: "✓ Changes applied to canvas!" shown
└─ Canvas: New nodes/edges visible
```

---

**Legend:**
- ┌─┐ : Process box
- │   : Connection
- ▼   : Flow direction
- ✅  : Success indicator
- ⚠️  : Warning indicator
- 🔧  : Modify mode
- 💬  : Chat mode

