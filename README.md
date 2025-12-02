<a id="top"></a>

# ncpipe 🧪 Visual Python Function Pipeline + AI Assistant

ncpipe lets you visually compose, execute, and iterate on pipelines made of plain Python functions—then exports a runnable script and (optionally) assists you with an integrated LLM.

> Status: Active development (alpha). Expect breaking changes. Contributions & feedback welcome.

---
## ✨ Core Features
* Drag‑and‑drop function graph (React Flow)
* Click‑to‑connect custom styled edges
* Live parameter editing per node
* Deterministic topological execution ordering
* Auto‑generated Python script with embedded graph metadata
* Execution + system resource monitoring (CPU / RAM via backend)
* AI Assistant panel (context‑aware suggestions, ordering help, docstring drafting)
* **🆕 LLM Graph Modification** – Describe changes in natural language, AI modifies your pipeline automatically
* Folder‑scoped static function analysis (AST; zero execution)
* Optional in‑prompt summarized code context (signatures or trimmed bodies) for richer LLM answers
* Import/Export pipeline graphs as JSON

---
## 📦 Repository Layout

```
orgImpulse/
  server.py              # Sanic backend (API + LLM + execution)
  function_analyzer.py   # AST inspection & metadata extraction
  requirements.txt       # Python dependencies (incl. openai)
  reactflow-frontend/    # React UI (graph editor + assistant panel)
NCPIPE_demo.mp4          # Demo asset
README.md                # (You are here)
```

> Note: Historical naming retained (`orgImpulse/`)—planned future rename to `server/` and `client/` layout.

---
## 🚀 Quick Start (Minimal Path – No Docker Required)

Terminal 1 – Backend:
```bash
python -m venv venv
source venv/bin/activate          # Windows: venv\Scripts\activate
pip install -r orgImpulse/requirements.txt
export OPENAI_API_KEY=sk-xxxxx    # (optional) enables assistant
python orgImpulse/server.py       # Starts on http://localhost:8000
```

Terminal 2 – Frontend:
```bash
cd orgImpulse/reactflow-frontend
npm install
npm start                         # Opens http://localhost:3000
```

Open browser: http://localhost:3000

You now have a fully working setup without Docker. Docker is only needed for a single‑port, self‑contained deployment that serves the built React UI from Sanic.

### One‑Shot Combined (Dev) Command (macOS/Linux)
Create & activate venv, install backend deps, install/start frontend in background, and launch backend (adjust paths if you move folders):

```bash
python -m venv venv && \
source venv/bin/activate && \
pip install -r server/requirements.txt && \
(cd server/reactflow-frontend && npm install && npm start &) && \
OPENAI_API_KEY=${OPENAI_API_KEY:-sk-your-key} python server/server.py
```

> Tip: If you don't want the assistant (no key), omit the `OPENAI_API_KEY=...` prefix.

---
## 🧭 Workflow Overview
1. Select Folder → choose a directory containing top‑level `.py` files.
2. Drag functions from sidebar → onto canvas.
3. Connect nodes → define data / execution flow.
4. Edit parameters inline → per node table.
5. (Optional) Enter script name + Create Script → live Python file generated in selected folder.
6. Execute / iterate → monitor results + resource metrics.
7. Ask assistant → refine ordering, detect gaps, draft docs.

---
## 🛠 Function & Graph Internals
Backend parses functions with Python `ast` (no import execution). For each function it collects:
* Name & source file
* Parameter names & defaults
* Simple classification hints (e.g. input/output path patterns)

The generated script includes arrays like:
```python
GRAPH_NODES = [ {"id": "node_1", "function": "load_data", ...}, ... ]
GRAPH_EDGES = [ {"source": "node_1", "target": "node_2"}, ... ]
```
And emits an ordered call block after computing a topological ordering (error if cycles detected).

---
## 🧪 Script Generation & Execution
When you click Create Script:
* A file `<name>.py` is written in the selected folder
* Existing content is replaced each update (idempotent regeneration)
* Sections: imports, node metadata, edge metadata, execution plan comments, ordered calls

Run it manually later:
```bash
python /abs/path/to/your/folder/<name>.py
```

Edge cases handled:
* Missing dependencies → normal Python stack trace
* Cycles → script embeds a comment + backend warning
* Parameter left blank → passes placeholder (you may need to edit script)

---
## 🤖 Assistant (LLM Panel)
Located on the right side. Provides two modes:

### 💬 Chat Mode (Default)
* Ordering suggestions
* Gap analysis ("what's missing between preprocess and model?")
* Docstring / summary drafting
* Refactoring hints for long linear chains

### 🔧 Modify Mode (NEW!)
**AI-powered graph modification** – Describe changes in natural language and the LLM will modify your pipeline automatically.

**Examples:**
* "Add a preprocessing node between load_data and process_data"
* "Remove the last two nodes"
* "Set the batch_size parameter to 64 in all nodes"
* "Create a linear pipeline with load, transform, and save nodes"
* "Rearrange nodes in a vertical layout"

**How to use:**
1. Click the mode toggle button in the assistant header (💬 → 🔧)
2. Type your modification request in natural language
3. Wait for the LLM to generate the modified graph
4. Click **"Apply Changes"** to update your canvas

See [LLM_GRAPH_MODIFICATION_GUIDE.md](./LLM_GRAPH_MODIFICATION_GUIDE.md) for detailed documentation.

### Data sent to model
* Node list (IDs, function names, parameter keys/values)
* Edge list (source→target)
* Optional function inventory summary (from selected folder)
* (Optional) Summarized code context (signatures or truncated bodies) when Include Code Context is checked
* Your prompt

No full raw source is sent unless you extend the context builder.

### Enabling
```bash
export OPENAI_API_KEY=sk-xxxxx
export OPENAI_MODEL=gpt-4o-mini   # optional override
python orgImpulse/server.py
```
If unset: assistant responds in fallback mode (informative placeholder).

### Endpoint Contract
POST /chat
```json
{
  "message": "Suggest ordering",
  "nodes": [ { "id": "n1", "data": {"function": "load_data"} } ],
  "edges": [ { "source": "n1", "target": "n2" } ],
  "folder_path": "/abs/path"  
}
```
Response fields: `answer`, `model`, `provider`, `fallback`, `context_tokens_estimate`.

### Modify Endpoint
POST /modify-graph
```json
{
  "instruction": "Add a preprocessing node between node-1 and node-2",
  "nodes": [...],  // Current graph nodes
  "edges": [...],  // Current graph edges
  "folder_path": "/abs/path"
}
```
Response fields: `status`, `graph_json`, `nodes`, `edges`, `metadata`, `latency_s`.

---
## ⚙️ Environment Variables
| Name | Purpose | Default |
|------|---------|---------|
| OPENAI_API_KEY | Enable LLM calls | (unset) |
| OPENAI_MODEL | Model selection | gpt-4o-mini |
| LLM_PROVIDER | Provider tag (future multi-provider) | openai |
| HOST | Bind address for backend | 0.0.0.0 |
| PORT | Port backend listens on | 8000 |
| WORKERS | Sanic worker processes | 1 |
| DEBUG | Enable Sanic debug mode (1/0) | 0 |
| ACCESS_LOG | Enable access log (1/0) | 1 |

Optional shell helper (macOS/Linux):
```bash
cat <<'EOF' > .env.local
OPENAI_API_KEY=sk-xxxxx
OPENAI_MODEL=gpt-4o-mini
EOF
```
(Then `source .env.local` before running backend.)

### Docker / .env usage

Run with a local `.env` file (recommended; keeps key out of shell history):
```bash
cp .env.example .env
edit .env   # or nano/vi to paste your key
docker build -t ncpipe:latest .
docker run --rm --env-file .env -p 8000:8000 ncpipe:latest
```

Verify LLM active (fallback false):
```bash
curl -s -X POST http://localhost:8000/chat \
  -H 'Content-Type: application/json' \
  -d '{"message":"Ping","nodes":[],"edges":[],"folder_path":"/app/server"}' | jq '.answer, .fallback'
```
If you see `fallback: true`, check that `OPENAI_API_KEY` is present inside the container:
```bash
docker exec $(docker ps --filter ancestor=ncpipe:latest -q | head -n1) env | grep OPENAI_API_KEY
```

---
## 🔍 Troubleshooting
| Symptom | Likely Cause | Fix |
|---------|--------------|-----|
| Connection refused from frontend | Backend not running / wrong port | Start backend: `python orgImpulse/server.py` (default :8000) |
| Assistant fallback message | Missing or invalid API key | Export OPENAI_API_KEY and restart backend |
| High latency answers | Large model / network lag | Use lighter model or reduce graph size |
| Empty function list | Folder has nested modules only | Choose folder with top-level .py files |
| CSS panel broken | Corrupt cached build | Stop dev server, delete `node_modules`, reinstall |
| Sanic startup crash (state mismatch) | Multiprocess or prior crash | Ensure single instance; kill stray processes (lsof -i:8000) |
| Script missing node | Node not yet committed in UI | Ensure node added & parameters set; recreate script |

Log insight: backend prints LLM request summaries (model + token estimate) in debug mode.

---
## 🧹 Repo Hygiene (Planned)
Tasks under consideration:
* Prune historical large artifacts (accidentally committed caches)
* Rename `orgImpulse/` → `server/` and `reactflow-frontend/` → `client/`
* Add pre-commit config (black/ruff/eslint)
* Add unit tests for analyzer + topological sort

---
## 🗺 Roadmap (Indicative)
Near term:
* Streaming assistant responses (SSE or WebSocket)
* Parameter inference suggestions from code defaults
* Edge conditional execution (branching)
* Persist graphs (reload after refresh)

Mid term:
* Multiple model providers (Anthropic, local, etc.)
* Type-aware parameter validation
* Script diff view before overwrite

Stretch:
* Dataset lineage graph export (JSON-LD)
* Run history + artifact tracking
* Fine-tuned small local model for structural suggestions

---
## 🧪 Contributing
1. Fork & branch (`feat/<short-name>`)
2. Keep patches minimal & focused
3. Include before/after behavior notes
4. Run lint/build locally
5. Open PR with clear screenshots (UI) or sample output (backend)

---
## 📜 License
Currently unlicensed (all rights reserved by repository owner) unless a LICENSE file is later added.

---
## 🙋 FAQ
**Does it execute my functions during analysis?** No—pure AST parsing.

**Why are some functions missing?** Likely nested inside classes or dynamic constructs; only top-level defs are parsed.

**Can I run the generated script elsewhere?** Yes; it is standalone if imports resolve in that environment.

**Will assistant leak my code?** Only summarized metadata is sent; extend cautiously if you add raw source.
**How do I enable code context?** Check the "Include code context" box in the assistant panel; it will append a bounded summary of files in the selected folder.
**Can I run without Docker?** Yes—use the Quick Start (No Docker) section; Docker is for bundled deployment only.
**How do I change code context size?** Set `CODE_CONTEXT_MAX_FILES`, `CODE_CONTEXT_MAX_FILE_LINES`, or `CODE_CONTEXT_MAX_TOTAL_CHARS` environment variables.

---
## 🧩 Code Context Summarization
When you enable "Include code context", the backend builds a lightweight textual summary of the selected folder:

* Gathers top‑level `.py` files (non‑recursive)
* Extracts function signatures (always)
* Optionally includes the (trimmed) function body depending on depth
* Enforces global caps: number of files, lines per file, total characters
* Caches using an mtime + size hash so repeated requests are fast

### Endpoint
`POST /code-context`
```json
{ "folder_path": "/abs/path/to/folder", "depth": "signatures" }
```
`depth` can be `signatures` (default) or `full`.

### Chat Integration
`POST /chat` accepts `include_code: true`. If set, the summarized context is appended to the user prompt.

### Environment Controls
| Variable | Default | Meaning |
|----------|---------|---------|
| CODE_CONTEXT_MAX_FILES | 25 | Max files scanned |
| CODE_CONTEXT_MAX_FILE_LINES | 300 | Max lines per file body captured |
| CODE_CONTEXT_MAX_TOTAL_CHARS | 20000 | Hard cap on total collected characters |
| CODE_CONTEXT_DEFAULT_DEPTH | signatures | Default depth when none specified |

Set them just like other env vars:
```bash
export CODE_CONTEXT_MAX_FILES=40
export CODE_CONTEXT_MAX_FILE_LINES=400
export CODE_CONTEXT_MAX_TOTAL_CHARS=25000
```

### Example Curl
```bash
curl -s -X POST http://localhost:8000/code-context \
  -H 'Content-Type: application/json' \
  -d '{"folder_path":"/absolute/path/to/test_functions","depth":"signatures"}' | jq '.stats'
```

---
## 🐳 Docker vs. Local Dev
Local dev (two ports) gives hot reload for the React app, while Docker bundles a prebuilt frontend served by Sanic at a single port (8000). Use Docker when you want a portable artifact or to avoid installing Node system‑wide.

**Local (dev)**: `npm start` (port 3000) + `python server/server.py` (port 8000)

**Docker (prod‑like)**: build React → copy build → serve via Sanic static routes.

---

**How do I reset the graph?** Refresh browser (current state not persisted yet).

---
## 🎬 Demo
If `NCPIPE_demo.mp4` is present, open it locally or convert for sharing:
```bash
open NCPIPE_demo.mp4   # macOS quick view
```

---
Return to top ↑ ([back to top](#top))


