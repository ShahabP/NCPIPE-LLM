# NCPIPE Software Connection Diagram

## System Architecture Overview

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                              USER BROWSER                                   │
│                           (http://localhost:3000)                           │
└──────────────────────────────────┬──────────────────────────────────────────┘
                                   │
                                   │ HTTP/WebSocket
                                   │
┌──────────────────────────────────▼──────────────────────────────────────────┐
│                         REACT FRONTEND (CRA)                                │
│                              Port 3000                                       │
│  ┌───────────────────────────────────────────────────────────────────────┐  │
│  │  Components:                                                          │  │
│  │  • App.js (Main orchestrator)                                         │  │
│  │  • ReactFlow (Visual graph editor)                                    │  │
│  │  • CustomNode.js (Node UI with handles)                               │  │
│  │  • StyledEdge.js (Custom edge rendering)                              │  │
│  │  • AssistantPanel.js (AI chat interface)                              │  │
│  │  • FloatingDashboard (Function browser)                               │  │
│  │  • TopToolbar (Controls & resource monitors)                          │  │
│  └───────────────────────────────────────────────────────────────────────┘  │
│  ┌───────────────────────────────────────────────────────────────────────┐  │
│  │  State Management (Zustand):                                          │  │
│  │  • store.js - Global graph state (nodes, edges, connections)          │  │
│  │  • LocalStorage persistence                                           │  │
│  └───────────────────────────────────────────────────────────────────────┘  │
└──────────────────────────────────┬──────────────────────────────────────────┘
                                   │
                                   │ Axios HTTP + WebSocket
                                   │
┌──────────────────────────────────▼──────────────────────────────────────────┐
│                        PYTHON BACKEND (Sanic)                               │
│                              Port 8000                                       │
│  ┌───────────────────────────────────────────────────────────────────────┐  │
│  │  Core Modules:                                                        │  │
│  │  • server.py - Main Sanic application                                 │  │
│  │  • function_analyzer.py - Python code analysis                        │  │
│  │  • graph_schema.py - Graph data structures                            │  │
│  └───────────────────────────────────────────────────────────────────────┘  │
│  ┌───────────────────────────────────────────────────────────────────────┐  │
│  │  API Endpoints:                                                       │  │
│  │  ├── HTTP REST:                                                       │  │
│  │  │   • POST /execute-graph - Execute pipeline nodes                   │  │
│  │  │   • POST /list-files - Scan folder for Python functions            │  │
│  │  │   • POST /chat - LLM assistant queries                             │  │
│  │  │   • POST /save-script - Save generated Python scripts              │  │
│  │  │   • POST /export-graph-json - Export graph to JSON                 │  │
│  │  │   • POST /import-graph-json - Import graph from JSON               │  │
│  │  │   • GET /system-resources - CPU/RAM/GPU monitoring                 │  │
│  │  │   • GET /health - Health check endpoint                            │  │
│  │  └── WebSocket:                                                       │  │
│  │      • /realtime-updates - Live execution updates                     │  │
│  └───────────────────────────────────────────────────────────────────────┘  │
└──────────────────┬────────────────────┬──────────────────┬─────────────────┘
                   │                    │                  │
                   ▼                    ▼                  ▼
    ┌──────────────────────┐  ┌──────────────────┐  ┌──────────────────┐
    │  OpenAI API          │  │  File System     │  │  System Monitor  │
    │  (LLM Service)       │  │  Operations      │  │  (psutil)        │
    │                      │  │                  │  │                  │
    │  • gpt-4o-mini       │  │  • Read/Write    │  │  • CPU usage     │
    │  • Chat completions  │  │  • Python files  │  │  • RAM usage     │
    │  • Graph assistance  │  │  • JSON graphs   │  │  • GPU usage     │
    │  • Code context      │  │  • User folders  │  │  • Disk/Network  │
    └──────────────────────┘  └──────────────────┘  └──────────────────┘
```

## Data Flow Diagrams

### 1. Graph Creation Flow
```
User Browser
    │
    ├─1─► Select Folder (FloatingDashboard)
    │        │
    │        └─2─► POST /list-files
    │                    │
    │                    └─3─► function_analyzer.py
    │                            │
    │                            └─4─► Returns function metadata
    │                                      │
    ├─5─◄──────────────────────────────────┘
    │
    ├─6─► Drag & Drop Function → ReactFlow Canvas
    │        │
    │        └─7─► Creates CustomNode
    │                    │
    │                    └─8─► Store in Zustand + LocalStorage
    │
    └─9─► Connect Nodes (StyledEdge)
             │
             └─10─► Updates edges in state
```

### 2. Graph Execution Flow
```
User clicks "Run Analysis"
    │
    └─1─► POST /execute-graph
            │  (sends nodes + edges)
            │
            └─2─► server.py processes
                    │
                    ├─3─► Topological sort (execution order)
                    │
                    ├─4─► Load Python functions dynamically
                    │
                    ├─5─► Execute in order with parameters
                    │         │
                    │         └─6─► Store intermediate results
                    │
                    └─7─► WebSocket /realtime-updates
                            │  (broadcasts progress)
                            │
                            └─8─► Frontend receives updates
                                    │
                                    └─9─► Display results
```

### 3. Save/Load Flow
```
Save Operation:
    User → Save Button → generatePythonScript()
        │
        ├─► POST /save-script (Python file)
        │       │
        │       └─► ~/Desktop/script.py
        │
        └─► POST /export-graph-json
                │
                ├─► graph_schema.py (serialization)
                │
                └─► POST /save-graph-json
                        │
                        └─► ~/Desktop/script.json

Load Operation:
    User → Import JSON → File picker
        │
        └─► POST /import-graph-json
                │
                ├─► graph_schema.py (deserialization)
                │
                └─► Returns nodes + edges
                        │
                        └─► setNodes() + setEdges()
                                │
                                └─► ReactFlow renders graph
```

### 4. AI Assistant Flow
```
User → AssistantPanel → Types question
    │
    └─► POST /chat
            │  (sends: message, nodes, edges, folder_path)
            │
            ├─► build_graph_context()
            │       │
            │       └─► Analyzes current graph structure
            │
            ├─► build_function_inventory()
            │       │
            │       └─► Scans available functions
            │
            ├─► build_code_context() (optional)
            │       │
            │       └─► Extracts Python signatures
            │
            └─► LLMService.complete()
                    │  (OpenAI API call)
                    │
                    └─► Returns AI response
                            │
                            └─► Display in chat panel
```

## Component Communication

### Frontend ↔ Backend Communications

| Frontend Component | Backend Endpoint | Purpose | Protocol |
|-------------------|-----------------|---------|----------|
| FloatingDashboard | POST /list-files | Discover Python functions | HTTP |
| App.js | POST /execute-graph | Run pipeline | HTTP |
| AssistantPanel | POST /chat | AI assistance | HTTP |
| TopToolbar | POST /save-script | Save Python file | HTTP |
| TopToolbar | POST /export-graph-json | Export graph | HTTP |
| TopToolbar | POST /import-graph-json | Import graph | HTTP |
| App.js | GET /system-resources | Monitor resources | HTTP (polling) |
| App.js | WS /realtime-updates | Live updates | WebSocket |

### State Management Flow
```
User Action
    │
    ├─► Local State (React.useState)
    │       • UI-specific state
    │       • Temporary data
    │
    ├─► Zustand Store (store.js)
    │       • nodes (graph nodes)
    │       • edges (graph connections)
    │       • setNodes, setEdges
    │       • onNodesChange, onEdgesChange
    │       • addConnection
    │       │
    │       └─► persist middleware
    │               │
    │               └─► LocalStorage
    │                       • Key: 'ncpipe_graph_store'
    │                       • Auto-saves state
    │
    └─► Backend Persistence
            • POST /save-script (desktop)
            • POST /save-graph-json (desktop)
            • Auto-save (every 3s)
```

## Technology Stack

### Frontend Technologies
- **React 18.3.1** - UI framework
- **ReactFlow 10.3.17** - Visual graph editor
- **Zustand 4.5.2** - State management
- **Axios 1.12.2** - HTTP client
- **file-saver 2.0.5** - File downloads
- **react-icons 5.5.0** - Icon library

### Backend Technologies
- **Python 3.9.6** - Runtime
- **Sanic 25.3.0** - Async web framework
- **sanic-cors 2.2.0** - CORS support
- **OpenAI 1.x** - LLM integration
- **psutil 5.9+** - System monitoring
- **aiofiles 24.1.0** - Async file I/O

## Port Configuration
```
Frontend (React):  http://localhost:3000
Backend (Sanic):   http://localhost:8000
WebSocket:         ws://localhost:8000/realtime-updates
```

## Security Considerations
- CORS enabled for localhost:3000
- API key stored in .env file
- File paths validated (no directory traversal)
- Desktop saves use server-side path resolution

## Development vs Production
```
Development:
    • Frontend: npm start (webpack-dev-server)
    • Backend: python server.py (single worker)
    • Hot reload enabled

Production (Docker):
    • Frontend: Served from /client/build
    • Backend: Multiple workers, production mode
    • Environment variables from .env
    • Exposed on port 8000
```

## Key Design Patterns

1. **Client-Server Architecture**: Clear separation between React UI and Python backend
2. **WebSocket for Real-time**: Bidirectional communication for execution updates
3. **State Management**: Zustand for predictable global state
4. **AST Analysis**: Python code introspection for function discovery
5. **Topological Sort**: Dependency-based execution ordering
6. **LLM Integration**: Context-aware AI assistance
7. **Auto-save**: Debounced persistence (3s delay)

## File Structure Mapping
```
ncpipe/
├── client/                  → React Frontend
│   ├── src/
│   │   ├── App.js          → Main application logic
│   │   ├── store.js        → Zustand state management
│   │   ├── CustomNode.js   → Node component
│   │   ├── StyledEdge.js   → Edge component
│   │   └── AssistantPanel.js → AI chat UI
│   └── build/              → Production build
│
├── server/                  → Python Backend
│   ├── server.py           → Sanic app & endpoints
│   ├── function_analyzer.py → Code analysis
│   └── graph_schema.py     → Data structures
│
├── sample_functions/        → Example pipeline functions
├── test_functions/          → Test pipeline functions
└── .env                     → Configuration (API keys)
```

---

**Generated:** ${new Date().toISOString()}
**Version:** NCPIPE v1.0
