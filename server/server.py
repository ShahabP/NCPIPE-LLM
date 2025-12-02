# server.py
try:
    if os.getenv("DISABLE_TK"):
        raise ImportError("Tk disabled via DISABLE_TK env")
    import tkinter as tk  # type: ignore
    from tkinter import filedialog  # type: ignore
    TK_AVAILABLE = True
except Exception:
    TK_AVAILABLE = False

# Load environment variables from .env file
try:
    from dotenv import load_dotenv
    # Try to load from project root first
    import os
    project_root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    env_path = os.path.join(project_root, '.env')
    print(f"[startup] Looking for .env at: {env_path}", flush=True)
    if os.path.exists(env_path):
        load_dotenv(env_path, override=True)
        print(f"[startup] Loaded .env from: {env_path} (override=True)", flush=True)
    else:
        load_dotenv(override=True)  # fallback to default behavior
        print("[startup] Loaded .env from default location (override=True)", flush=True)
except ImportError:
    print("[startup] dotenv not available, skipping .env loading", flush=True)

from sanic import Sanic
from sanic.response import json as sanic_json, HTTPResponse, file as sanic_file  # Added file response
from sanic_cors import CORS
import json as json_module  # Rename json module import
import os
import inspect  # Add import for inspect module
import ast  # Add import for ast module
import psutil  # For CPU and RAM monitoring
import platform  # For system detection
import subprocess  # For GPU monitoring commands
from function_analyzer import FunctionAnalyzer, analyze_folder
import time
import hashlib
from typing import List, Tuple, Dict, Any, Optional

# Constants and configurations section starts here

from graph_schema import (
    NCPipeGraph, GraphNode, GraphEdge, GraphMetadata, NodePosition, 
    NodeParameter, FunctionMetadata, ExecutionOrder, serialize_graph, 
    deserialize_graph, to_json_dict, from_json_dict
)
from datetime import datetime

# Optional OpenAI / LiteLLM style import (lazy in code to keep optional dependency)


app = Sanic("NodePythonExecutor")
CORS(app)

clients = []

# --------------- LLM INTEGRATION UTILITIES --------------- #

class LLMService:
    """Lightweight wrapper around an LLM provider (OpenAI style) with graceful fallback.

    Usage:
        llm = LLMService()
        answer = await llm.complete(system_prompt, user_prompt)
    """
    def __init__(self):
        raw_key = os.getenv("OPENAI_API_KEY") or os.getenv("LLM_API_KEY")
        print(f"[LLMService] Debug: raw_key from env = {raw_key[:20] + '...' if raw_key and len(raw_key) > 20 else raw_key}", flush=True)
        # Treat obvious placeholder/example keys as absent so we return a clean fallback
        if raw_key and any(p in raw_key for p in ["your-key-here", "YOUR_KEY", "REPLACE", "sk-your-", "NEW_K"]):
            print("[LLMService] Placeholder API key detected; treating as unset.", flush=True)
            raw_key = None
        self.api_key = raw_key
        self.model = os.getenv("OPENAI_MODEL", "gpt-4o-mini")
        self.provider = os.getenv("LLM_PROVIDER", "openai")

    async def complete(self, system_prompt: str, user_prompt: str):
        """Return a chat completion using the OpenAI >=1.x API; no legacy fallback.

        We intentionally avoid referencing the removed openai.ChatCompletion interface.
        If anything fails, we return a graceful fallback object instead of raising.
        """
        if not self.api_key:
            return {
                "content": "LLM key not configured. Set OPENAI_API_KEY to enable intelligent answers.",
                "provider": self.provider,
                "model": self.model,
                "fallback": True
            }
        try:
            start = time.time()
            # New 1.x style client
            from openai import OpenAI  # type: ignore
            client = OpenAI(api_key=self.api_key)
            print(f"[LLMService] invoking OpenAI chat.completions.create model={self.model}", flush=True)
            response = client.chat.completions.create(
                model=self.model,
                messages=[
                    {"role": "system", "content": system_prompt},
                    {"role": "user", "content": user_prompt},
                ],
                temperature=0.2,
                max_tokens=800,
            )
            content = response.choices[0].message.content
            print(f"[LLMService] success latency={round(time.time()-start,2)}s", flush=True)
            return {
                "content": content,
                "latency_s": round(time.time() - start, 2),
                "provider": self.provider,
                "model": self.model,
                "fallback": False
            }
        except Exception as e:
            # Sanitize key fragments if any leaked inside string repr
            err_txt = str(e)
            if self.api_key and self.api_key in err_txt:
                err_txt = err_txt.replace(self.api_key, "***REDACTED_KEY***")
            # Also strip common partial patterns to avoid leaking portion of key
            err_txt = err_txt.replace("sk-your-", "sk-xxxx-")
            print(f"[LLMService] error: {err_txt}", flush=True)
            # Provide concise error to frontend (log full detail server-side if needed)
            return {
                "content": f"LLM error (new API): {err_txt}",
                "provider": self.provider,
                "model": self.model,
                "fallback": True
            }

llm_service = LLMService()

def build_graph_context(nodes, edges) -> str:
    """Serialize current graph (nodes + edges) into a compact, prompt-friendly summary."""
    try:
        node_lines = []
        for n in nodes:
            label = n.get("data", {}).get("label") or n.get("id")
            params = n.get("data", {}).get("inputs", {})
            if isinstance(params, dict):
                param_repr = ", ".join(f"{k}={v}" for k, v in params.items())
            else:
                param_repr = str(params)
            node_lines.append(f"- Node {n.get('id')}: {label}({param_repr})")
        edge_lines = [f"{e.get('source')} -> {e.get('target')}" for e in edges]
        return (
            "GRAPH SUMMARY\n" +
            "Functions:\n" + "\n".join(node_lines) + "\nEdges:\n" + "\n".join(edge_lines)
        )
    except Exception as e:
        return f"Graph context build error: {e}"

def build_function_inventory(folder_path: str) -> str:
    """Use existing analyzer to produce an inventory of pipeline-relevant functions."""
    if not folder_path or not os.path.isdir(folder_path):
        return "No valid folder path provided for function inventory."
    try:
        analyzer = analyze_folder(folder_path)
        lines = ["PIPELINE FUNCTIONS (summarized)"]
        for fname in analyzer.get_pipeline_order():
            meta = analyzer.functions[fname]
            lines.append(
                f"{fname}  | file={meta.filename}  | type={meta.block_type}  | in={meta.input_count} out={meta.output_count}  | pos={meta.get_pipeline_position()}"
            )
        return "\n".join(lines)
    except Exception as e:
        return f"Analyzer error: {e}"

def compose_system_prompt():
    return (
        "You are an assistant helping design and refine a Python data pipeline. "
        "Provide concise, actionable suggestions. If code is requested, return minimal, runnable snippets. "
        "When asked about connections, infer ordering from pipeline positions and matching outputs to inputs." )

@app.post("/chat")
async def chat(request):
    payload = request.json or {}
    user_message = payload.get("message", "")
    nodes = payload.get("nodes", [])
    edges = payload.get("edges", [])
    folder_path = payload.get("folder_path")
    include_code = payload.get("include_code", False)

    if not user_message.strip():
        return sanic_json({"error": "Empty message"}, status=400)

    graph_ctx = build_graph_context(nodes, edges)
    inventory = build_function_inventory(folder_path)

    system_prompt = compose_system_prompt()
    user_prompt = (
        f"User Query:\n{user_message}\n\n" \
        f"{graph_ctx}\n\n" \
        f"{inventory}\n\n" \
        "Respond with: guidance, inferred ordering (if relevant), and next-step recommendations." )

    # Include code context if requested
    if include_code and folder_path:
        code_ctx, _ = build_code_context(folder_path)
        user_prompt += f"\n\n{code_ctx}"

    llm_response = await llm_service.complete(system_prompt, user_prompt)

    return sanic_json({
        "answer": llm_response.get("content"),
        "model": llm_response.get("model"),
        "provider": llm_response.get("provider"),
        "fallback": llm_response.get("fallback", False),
        "context_tokens_estimate": len(user_prompt.split())
    })

@app.post("/modify-graph")
async def modify_graph(request):
    """Allow LLM to modify the graph JSON based on user instructions."""
    payload = request.json or {}
    user_instruction = payload.get("instruction", "")
    current_graph_json = payload.get("graph_json", "")
    nodes = payload.get("nodes", [])
    edges = payload.get("edges", [])
    folder_path = payload.get("folder_path", "")
    
    if not user_instruction.strip():
        return sanic_json({"error": "Empty instruction"}, status=400)
    
    # If no graph JSON provided, convert current nodes/edges to JSON
    if not current_graph_json and (nodes or edges):
        try:
            graph = convert_reactflow_to_graph(nodes, edges, folder_path)
            current_graph_json = serialize_graph(graph)
        except Exception as e:
            return sanic_json({
                "error": f"Failed to serialize current graph: {str(e)}"
            }, status=400)
    
    # Build context about available functions
    function_inventory = build_function_inventory(folder_path) if folder_path else "No functions available."
    
    # Create system prompt for graph modification
    system_prompt = """You are an AI assistant that modifies pipeline graphs based on user instructions.

REQUIRED JSON SCHEMA (NCPipeGraph):
{
  "metadata": {
    "name": "pipeline_name",
    "description": "Pipeline description",
    "created_at": "2025-11-26T...",
    "modified_at": "2025-11-26T...",
    "version": "1.0",
    "folder_path": "/path/to/folder",
    "script_name": "script.py"
  },
  "nodes": [
    {
      "id": "node-1",
      "function_name": "load_data",
      "display_name": "load_data",
      "position": {"x": 100, "y": 100},
      "parameters": {"path": "/data/input.csv"},
      "parameter_definitions": [
        {"name": "path", "type": "string", "default": null, "required": true, "description": ""}
      ],
      "metadata": {
        "filename": "io_loaders.py",
        "line_number": 0,
        "docstring": "",
        "input_count": 0,
        "output_count": 1,
        "block_type": "input",
        "pipeline_position": 1
      },
      "width": 250,
      "height": 150
    }
  ],
  "edges": [
    {
      "id": "edge-1",
      "source_node_id": "node-1",
      "target_node_id": "node-2",
      "source_handle": "output",
      "target_handle": "input",
      "label": "",
      "animated": false
    }
  ],
  "execution_order": [
    {"node_id": "node-1", "step": 1, "dependencies": []},
    {"node_id": "node-2", "step": 2, "dependencies": ["node-1"]}
  ]
}

INSTRUCTIONS:
- Modify the current graph according to user's request
- Return ONLY valid JSON matching the schema above
- Preserve existing nodes/edges unless specifically asked to change/remove them
- When adding nodes: use sequential IDs like "node-1", "node-2", assign reasonable x/y positions
- When adding edges: use sequential IDs like "edge-1", ensure source_node_id and target_node_id exist
- Update execution_order based on dependencies
- NO markdown, NO explanations, ONLY JSON starting with { and ending with }"""

    user_prompt = f"""Current Graph JSON:
{current_graph_json}

Available Functions:
{function_inventory}

User Instruction:
{user_instruction}

Please modify the graph according to the instruction and return the complete modified JSON."""

    # Call LLM with extended token limit for JSON output
    try:
        start = time.time()
        from openai import OpenAI
        client = OpenAI(api_key=llm_service.api_key)
        
        response = client.chat.completions.create(
            model=llm_service.model,
            messages=[
                {"role": "system", "content": system_prompt},
                {"role": "user", "content": user_prompt},
            ],
            temperature=0.1,  # Lower temperature for more deterministic output
            max_tokens=4000,  # Higher limit for JSON output
        )
        
        modified_json = response.choices[0].message.content.strip()
        
        # Clean up potential markdown code blocks
        if modified_json.startswith("```json"):
            modified_json = modified_json[7:]
        if modified_json.startswith("```"):
            modified_json = modified_json[3:]
        if modified_json.endswith("```"):
            modified_json = modified_json[:-3]
        modified_json = modified_json.strip()
        
        # Validate the JSON
        try:
            graph = deserialize_graph(modified_json)
            # Convert back to React Flow format
            modified_nodes, modified_edges = convert_graph_to_reactflow(graph)
            
            return sanic_json({
                "status": "success",
                "graph_json": modified_json,
                "nodes": modified_nodes,
                "edges": modified_edges,
                "metadata": to_json_dict(graph.metadata),
                "latency_s": round(time.time() - start, 2)
            })
        except Exception as validation_error:
            return sanic_json({
                "status": "error",
                "message": f"LLM returned invalid JSON: {str(validation_error)}",
                "raw_response": modified_json[:500]  # First 500 chars for debugging
            }, status=500)
            
    except Exception as e:
        err_txt = str(e)
        if llm_service.api_key and llm_service.api_key in err_txt:
            err_txt = err_txt.replace(llm_service.api_key, "***REDACTED_KEY***")
        return sanic_json({
            "status": "error",
            "message": f"LLM API error: {err_txt}"
        }, status=500)

def get_functions_and_variables(file_path):
    with open(file_path, "r") as file:
        file_content = file.read()
    
    tree = ast.parse(file_content)
    functions = {}
    
    for node in ast.walk(tree):
        if isinstance(node, ast.FunctionDef):
            func_name = node.name
            param_names = [arg.arg for arg in node.args.args]
            functions[func_name] = param_names
    
    return functions

@app.websocket("/realtime-updates")
async def realtime_updates(request, ws):
    clients.append(ws)
    try:
        while True:
            data = await ws.recv()
            message = json_module.loads(data)
            if message.get("type") == "graph_update":
                nodes = message["data"]["nodes"]
                edges = message["data"]["edges"]
                print("Received nodes:", nodes, flush=True)
                print("Received edges:", edges, flush=True)
            else:
                print("Received data from client:", data, flush=True)
    except Exception as e:
        print("WebSocket error:", e)
    finally:
        clients.remove(ws)

def get_gpu_usage():
    """Get GPU usage percentage for different GPU types"""
    try:
        system = platform.system()
        
        if system == "Darwin":  # macOS
            if platform.machine() == "arm64":  # Apple Silicon
                try:
                    # Try powermetrics without sudo first
                    result = subprocess.run(
                        ["powermetrics", "--samplers", "gpu_power", "-i", "100", "-n", "1"],
                        capture_output=True, text=True, timeout=10
                    )
                    if result.returncode == 0:
                        # Parse powermetrics output for GPU usage
                        for line in result.stdout.split('\n'):
                            if ('GPU Busy' in line or 'GPU Active' in line) and '%' in line:
                                import re
                                match = re.search(r'(\d+\.?\d*)%', line)
                                if match:
                                    return float(match.group(1))
                    
                    return 0  # Return 0 if not found or command fails
                except (FileNotFoundError, Exception) as e:
                    print(f"Apple Silicon GPU monitoring error with powermetrics: {e}")
                    return 0
            else:
                # Intel Macs - try system_profiler for basic GPU info
                try:
                    result = subprocess.run(
                        ["system_profiler", "SPDisplaysDataType"],
                        capture_output=True, text=True, timeout=5
                    )
                    # Intel Macs don't provide easy GPU utilization access
                    return 0
                except Exception:
                    return 0
                
        elif system == "Linux":
            # Try NVIDIA first
            try:
                result = subprocess.run(
                    ["nvidia-smi", "--query-gpu=utilization.gpu", "--format=csv,noheader,nounits"],
                    capture_output=True, text=True, timeout=5, check=True
                )
                return float(result.stdout.strip().split('\n')[0])
            except (FileNotFoundError, subprocess.CalledProcessError, Exception) as e:
                if not isinstance(e, FileNotFoundError):
                    print(f"NVIDIA GPU monitoring error: {e}")

            # Try AMD GPU with radeontop
            try:
                result = subprocess.run(
                    ["radeontop", "-d", "-", "-l", "1"],
                    capture_output=True, text=True, timeout=5, check=True
                )
                # Parse radeontop output for GPU usage
                for line in result.stdout.split('\n'):
                    if 'gpu' in line.lower() and '%' in line:
                        import re
                        match = re.search(r'(\d+\.?\d*)%', line)
                        if match:
                            return float(match.group(1))
            except (FileNotFoundError, subprocess.CalledProcessError, Exception) as e:
                if not isinstance(e, FileNotFoundError):
                    print(f"AMD GPU monitoring error: {e}")

            # Try Intel GPU on Linux
            try:
                result = subprocess.run(
                    ["intel_gpu_top", "-s", "1000", "-n", "1"],
                    capture_output=True, text=True, timeout=5, check=True
                )
                for line in result.stdout.split('\n'):
                    if 'Render/3D' in line and '%' in line:
                        import re
                        match = re.search(r'(\d+\.?\d*)%', line)
                        if match:
                            return float(match.group(1))
            except (FileNotFoundError, subprocess.CalledProcessError, Exception) as e:
                if not isinstance(e, FileNotFoundError):
                    print(f"Intel GPU monitoring error: {e}")
                
        elif system == "Windows":
            # Windows GPU monitoring
            try:
                # Try nvidia-smi first
                result = subprocess.run(
                    ["nvidia-smi", "--query-gpu=utilization.gpu", "--format=csv,noheader,nounits"],
                    capture_output=True, text=True, timeout=5, check=True
                )
                return float(result.stdout.strip().split('\n')[0])
            except (FileNotFoundError, subprocess.CalledProcessError, Exception):
                pass
            
            # Try wmic for basic GPU info (limited utilization data)
            try:
                result = subprocess.run(
                    ["wmic", "path", "win32_videocontroller", "get", "name"],
                    capture_output=True, text=True, timeout=5
                )
                # Windows doesn't provide easy GPU utilization via wmic
                return 0
            except Exception:
                return 0
                
        # Fallback for other systems or if monitoring fails
        return 0
        
    except Exception as e:
        print(f"GPU monitoring error: {e}")
        return 0

def get_system_resources():
    """Get current system resource usage with detailed metrics"""
    try:
        # CPU usage - use longer interval for more accurate reading
        cpu_percent = psutil.cpu_percent(interval=0.5)
        
        # Get per-core CPU usage for more detailed monitoring
        cpu_per_core = psutil.cpu_percent(interval=0.1, percpu=True)
        cpu_count = psutil.cpu_count()
        cpu_count_logical = psutil.cpu_count(logical=True)
        
        # CPU frequency
        try:
            cpu_freq = psutil.cpu_freq()
            cpu_freq_current = cpu_freq.current if cpu_freq else 0
            cpu_freq_max = cpu_freq.max if cpu_freq else 0
        except (AttributeError, OSError):
            cpu_freq_current = 0
            cpu_freq_max = 0
        
        # RAM usage with detailed breakdown
        memory = psutil.virtual_memory()
        ram_percent = memory.percent
        ram_used_gb = memory.used / (1024**3)  # Convert to GB
        ram_total_gb = memory.total / (1024**3)  # Convert to GB
        ram_available_gb = memory.available / (1024**3)  # Convert to GB
        
        # Swap memory
        swap = psutil.swap_memory()
        swap_percent = swap.percent
        swap_used_gb = swap.used / (1024**3)
        swap_total_gb = swap.total / (1024**3)
        
        # Disk usage for the current directory
        try:
            disk_usage = psutil.disk_usage('/')
            disk_percent = (disk_usage.used / disk_usage.total) * 100
            disk_used_gb = disk_usage.used / (1024**3)
            disk_total_gb = disk_usage.total / (1024**3)
            disk_free_gb = disk_usage.free / (1024**3)
        except Exception:
            disk_percent = 0
            disk_used_gb = 0
            disk_total_gb = 0
            disk_free_gb = 0
        
        # Network I/O
        try:
            net_io = psutil.net_io_counters()
            net_sent_mb = net_io.bytes_sent / (1024**2)  # Convert to MB
            net_recv_mb = net_io.bytes_recv / (1024**2)  # Convert to MB
        except Exception:
            net_sent_mb = 0
            net_recv_mb = 0
        
        # Process count
        try:
            process_count = len(psutil.pids())
        except Exception:
            process_count = 0
        
        # Load average (Unix-like systems)
        try:
            if hasattr(os, 'getloadavg'):
                load_avg = os.getloadavg()
                load_1min, load_5min, load_15min = load_avg
            else:
                load_1min = load_5min = load_15min = 0
        except Exception:
            load_1min = load_5min = load_15min = 0
        
        # GPU usage
        gpu_percent = get_gpu_usage()
        
        # System uptime
        try:
            boot_time = psutil.boot_time()
            uptime_seconds = psutil.time.time() - boot_time
            uptime_hours = uptime_seconds / 3600
        except Exception:
            uptime_hours = 0
        
        # Temperature monitoring (if available)
        temperatures = {}
        try:
            if hasattr(psutil, 'sensors_temperatures'):
                temp_sensors = psutil.sensors_temperatures()
                for name, entries in temp_sensors.items():
                    if entries:
                        temperatures[name] = entries[0].current
        except (AttributeError, Exception):
            pass
        
        return {
            # Primary metrics (for compatibility)
            "cpu": round(cpu_percent, 1),
            "ram": round(ram_percent, 1),
            "gpu": round(gpu_percent, 1),
            
            # Detailed CPU metrics
            "cpu_detailed": {
                "percent": round(cpu_percent, 1),
                "per_core": [round(core, 1) for core in cpu_per_core],
                "count_physical": cpu_count,
                "count_logical": cpu_count_logical,
                "frequency_current": round(cpu_freq_current, 1),
                "frequency_max": round(cpu_freq_max, 1),
                "load_avg": {
                    "1min": round(load_1min, 2),
                    "5min": round(load_5min, 2),
                    "15min": round(load_15min, 2)
                }
            },
            
            # Detailed RAM metrics
            "ram_detailed": {
                "percent": round(ram_percent, 1),
                "used_gb": round(ram_used_gb, 2),
                "total_gb": round(ram_total_gb, 2),
                "available_gb": round(ram_available_gb, 2),
                "swap_percent": round(swap_percent, 1),
                "swap_used_gb": round(swap_used_gb, 2),
                "swap_total_gb": round(swap_total_gb, 2)
            },
            
            # Disk metrics
            "disk": {
                "percent": round(disk_percent, 1),
                "used_gb": round(disk_used_gb, 2),
                "total_gb": round(disk_total_gb, 2),
                "free_gb": round(disk_free_gb, 2)
            },
            
            # Network metrics
            "network": {
                "sent_mb": round(net_sent_mb, 2),
                "received_mb": round(net_recv_mb, 2)
            },
            
            # System metrics
            "system": {
                "process_count": process_count,
                "uptime_hours": round(uptime_hours, 1),
                "platform": platform.system(),
                "architecture": platform.machine(),
                "temperatures": temperatures
            }
        }
    except Exception as e:
        print(f"Resource monitoring error: {e}")
        # Return fallback values
        return {
            "cpu": 0,
            "ram": 0,
            "gpu": 0,
            "cpu_detailed": {"percent": 0, "per_core": [], "count_physical": 0, "count_logical": 0},
            "ram_detailed": {"percent": 0, "used_gb": 0, "total_gb": 0, "available_gb": 0},
            "disk": {"percent": 0, "used_gb": 0, "total_gb": 0, "free_gb": 0},
            "network": {"sent_mb": 0, "received_mb": 0},
            "system": {"process_count": 0, "uptime_hours": 0, "platform": "unknown", "architecture": "unknown"}
        }

@app.route("/system-resources", methods=["GET"])
async def system_resources(request):
    """Endpoint to get current system resource usage"""
    resources = get_system_resources()
    return sanic_json(resources)

@app.route("/health", methods=["GET"])
async def health(request):
    """Lightweight health check for container orchestration (returns 200 JSON)."""
    return sanic_json({"status": "ok", "app": app.name})

@app.post("/execute-graph")
async def execute_graph(request):
    nodes = request.json.get("nodes", [])
    edges = request.json.get("edges", [])

    # Print nodes and edges to the terminal
    print("Received nodes:", nodes, flush=True)
    print("Received edges:", edges, flush=True)

    # Create a mapping of node IDs to their data
    node_data = {node["id"]: node for node in nodes}

    # Prepare execution order based on edges (simple topological sort)
    execution_order = []
    visited = set()

    def visit(node_id):
        if node_id in visited:
            return
        visited.add(node_id)
        for edge in edges:
            if edge["target"] == node_id:
                visit(edge["source"])
        execution_order.append(node_id)

    for node in nodes:
        visit(node["id"])

    results = {}
    for node_id in execution_order:
        node = node_data[node_id]
        func_name = node["data"].get("label")
        inputs = node["data"].get("inputs", {})
        folder_path = node["data"].get("folderPath")

        if not folder_path or not os.path.isdir(folder_path):
            return sanic_json({"error": "Invalid folder path"}, status=400)

        # Fetch function from the file and parse its arguments
        function_file = None
        function_node = None
        for filename in os.listdir(folder_path):
            if filename.endswith(".py"):
                full_path = os.path.join(folder_path, filename)
                with open(full_path, "r") as file:
                    file_content = file.read()
                    tree = ast.parse(file_content)
                    for n in ast.walk(tree):
                        if isinstance(n, ast.FunctionDef) and n.name == func_name:
                            function_file = full_path
                            function_node = n
                            break
                if function_file:
                    break

        if not function_file or not function_node:
            return sanic_json({"error": f"Function '{func_name}' not found"}, status=400)

        # Get the parameter names from the function definition
        param_names = [arg.arg for arg in function_node.args.args]

        # Prepare arguments in the correct order
        args = []
        for param in param_names:
            value = inputs.get(param)
            if value is None:
                return sanic_json({"error": f"Input '{param}' not provided for function '{func_name}'"}, status=400)
            args.append(value)

        # Load and execute the function
        function_globals = {}
        with open(function_file, "r") as file:
            file_content = file.read()
        exec(file_content, function_globals)

        if func_name not in function_globals:
            return sanic_json({"error": f"Function '{func_name}' not found in file"}, status=400)

        func = function_globals[func_name]

        # Execute the function and store result
        try:
            result = func(*args)
            results[node_id] = result
        except Exception as e:
            return sanic_json({"error": str(e)}, status=500)

    # Send real-time update to all connected clients
    for client in clients:
        await client.send(json_module.dumps({"results": results}))

    return sanic_json({"results": results})

@app.post("/list-files")
async def list_files(request):
    folder_path = request.json.get("folder_path")
    if not folder_path or not os.path.isdir(folder_path):
        return sanic_json({"error": "Invalid folder path"}, status=400)

    try:
        # Use the new function analyzer
        analyzer = analyze_folder(folder_path)
        
        # Convert to the expected format with enhanced metadata
        files = []
        for func_name, func_meta in analyzer.functions.items():
            # Only include main functions (not private helper functions)
            if not func_name.startswith('_'):
                files.append({
                    "filename": func_meta.filename,
                    "functionName": func_meta.name,
                    "parameters": func_meta.parameters,
                    "input_folders": func_meta.input_folders,
                    "output_folders": func_meta.output_folders,
                    "input_count": func_meta.input_count,
                    "output_count": func_meta.output_count,
                    "block_type": func_meta.block_type,
                    "pipeline_position": func_meta.get_pipeline_position(),
                    "connectable": analyzer.get_connectable_functions(func_name)
                })
        
        # Sort by pipeline position
        files.sort(key=lambda x: x["pipeline_position"])
        
        return sanic_json({"files": files, "pipeline_metadata": analyzer.to_dict()})
    except Exception as e:
        return sanic_json({"error": str(e)}, status=500)

@app.post("/get-connectable-functions")
async def get_connectable_functions(request):
    function_name = request.json.get("function_name")
    folder_path = request.json.get("folder_path")
    
    if not folder_path or not os.path.isdir(folder_path):
        return sanic_json({"error": "Invalid folder path"}, status=400)
    
    if not function_name:
        return sanic_json({"error": "Function name required"}, status=400)
    
    try:
        analyzer = analyze_folder(folder_path)
        connectable = analyzer.get_connectable_functions(function_name)
        
        if function_name in analyzer.functions:
            func_meta = analyzer.functions[function_name]
            return sanic_json({
                "function": function_name,
                "connectable": connectable,
                "metadata": {
                    "input_folders": func_meta.input_folders,
                    "output_folders": func_meta.output_folders,
                    "block_type": func_meta.block_type,
                    "pipeline_position": func_meta.get_pipeline_position()
                }
            })
        else:
            return sanic_json({"error": f"Function '{function_name}' not found"}, status=404)
    
    except Exception as e:
        return sanic_json({"error": str(e)}, status=500)

@app.post("/list-function-variables")
async def list_function_variables(request):
    function_name = request.json.get("function_name")
    folder_path = request.json.get("folder_path")

    if not folder_path or not os.path.isdir(folder_path):
        return sanic_json({"error": "Invalid folder path"}, status=400)

    function_found = False
    for filename in os.listdir(folder_path):
        if filename.endswith(".py"):
            full_path = os.path.join(folder_path, filename)
            functions = get_functions_and_variables(full_path)
            if function_name in functions:
                variables = functions[function_name]
                function_found = True
                return sanic_json({"variables": variables})
    
    if not function_found:
        return sanic_json({"error": f"Function '{function_name}' not found"}, status=400)

@app.route("/select-project-location", methods=["GET"])
async def select_project_location(request):
    if not TK_AVAILABLE:
        return sanic_json({"error": "Folder selection GUI disabled in container. Provide path manually."}, status=400)
    root = tk.Tk()
    root.withdraw()
    folder_path = filedialog.askdirectory()
    if folder_path:
        return sanic_json({"folder_path": folder_path})
    return sanic_json({"error": "No folder selected"}, status=400)

@app.route("/save-script", methods=["POST"])
async def save_script(request):
    data = request.json
    file_path = data.get("file_path")
    content = data.get("content")
    
    if not file_path or content is None:
        return sanic_json({"status": "error", "message": "Missing file_path or content"}, status=400)
        
    try:
        # Expand user home directory notation (~)
        expanded_path = os.path.expanduser(file_path)
        
        # Ensure directory exists
        os.makedirs(os.path.dirname(expanded_path), exist_ok=True)
        with open(expanded_path, "w") as f:
            f.write(content)
        return sanic_json({"status": "success", "message": f"Script saved to {expanded_path}"})
    except Exception as e:
        return sanic_json({"status": "error", "message": str(e)}, status=500)

@app.route("/delete-file", methods=["POST"])
async def delete_file(request):
    data = request.json
    file_path = data.get("file_path")
    
    if not file_path:
        return sanic_json({"status": "error", "message": "Missing file_path"}, status=400)
        
    try:
        if os.path.exists(file_path):
            os.remove(file_path)
            return sanic_json({"status": "success", "message": f"File {file_path} deleted"})
        else:
            return sanic_json({"status": "success", "message": f"File {file_path} not found, nothing to delete"})
    except Exception as e:
        return sanic_json({"status": "error", "message": str(e)}, status=500)

# ---- Code Context Summarization Utilities ---- #
CODE_CTX_MAX_FILES = int(os.getenv("CODE_CONTEXT_MAX_FILES", "25"))
CODE_CTX_MAX_FILE_LINES = int(os.getenv("CODE_CONTEXT_MAX_FILE_LINES", "120"))
CODE_CTX_MAX_TOTAL_CHARS = int(os.getenv("CODE_CONTEXT_MAX_TOTAL_CHARS", "20000"))
CODE_CTX_DEFAULT_DEPTH = os.getenv("CODE_CONTEXT_DEFAULT_DEPTH", "full")  # 'signatures' or 'full'

_code_context_cache: Dict[str, Dict[str, Any]] = {}

SIGNATURE_ONLY_MARK = "# (signatures only)"

def _hash_folder_state(folder_path: str) -> str:
    parts: List[str] = []
    try:
        for name in sorted(os.listdir(folder_path)):
            if not name.endswith('.py'): continue
            full = os.path.join(folder_path, name)
            try:
                st = os.stat(full)
                parts.append(f"{name}:{st.st_mtime_ns}:{st.st_size}")
            except FileNotFoundError:
                continue
    except Exception:
        return ""
    digest = hashlib.sha256("|".join(parts).encode()).hexdigest()[:16]
    return digest

def _extract_signatures(tree: ast.AST) -> List[str]:
    lines: List[str] = []
    for node in tree.body:  # type: ignore
        if isinstance(node, ast.FunctionDef):
            args = [a.arg for a in node.args.args]
            lines.append(f"def {node.name}({', '.join(args)}): ...")
        elif isinstance(node, ast.AsyncFunctionDef):
            args = [a.arg for a in node.args.args]
            lines.append(f"async def {node.name}({', '.join(args)}): ...")
        elif isinstance(node, ast.ClassDef):
            lines.append(f"class {node.name}:")
            # one-level method signatures
            for b in node.body:  # type: ignore
                if isinstance(b, (ast.FunctionDef, ast.AsyncFunctionDef)):
                    m_args = [a.arg for a in b.args.args]
                    prefix = 'async def' if isinstance(b, ast.AsyncFunctionDef) else 'def'
                    lines.append(f"    {prefix} {b.name}({', '.join(m_args)}): ...")
    return lines

def build_code_context(folder_path: str, depth: str = "full") -> Tuple[str, Dict[str, Any]]:
    """Summarize Python files in a folder for LLM context.
    Returns (context_string, stats_dict).
    depth: 'signatures' or 'full'.
    """
    if not folder_path or not os.path.isdir(folder_path):
        return "No code context (invalid folder).", {"files": 0, "chars": 0, "truncated": False}

    folder_path = os.path.abspath(folder_path)
    state_hash = _hash_folder_state(folder_path) + f":{depth}"
    cached = _code_context_cache.get(folder_path)
    if cached and cached.get("hash") == state_hash:
        return cached["context"], cached["stats"]

    files_added = 0
    total_chars = 0
    truncated = False
    blocks: List[str] = []

    py_files = [f for f in sorted(os.listdir(folder_path)) if f.endswith('.py')]
    for fname in py_files:
        if files_added >= CODE_CTX_MAX_FILES:
            truncated = True
            break
        full = os.path.join(folder_path, fname)
        try:
            with open(full, 'r', encoding='utf-8', errors='replace') as fh:
                raw = fh.read()
        except Exception as e:
            blocks.append(f"[{fname}] <read error: {e}>")
            continue

        try:
            tree = ast.parse(raw)
        except Exception:
            tree = None

        header_lines: List[str] = []
        if tree and tree.body:
            first_node = tree.body[0]
            if isinstance(first_node, ast.Expr) and isinstance(getattr(first_node, 'value', None), ast.Str):  # type: ignore
                doc = first_node.value.s  # type: ignore
                doc = doc.strip().splitlines()[0][:140]
                header_lines.append(f'"""{doc}"""')

        signatures = _extract_signatures(tree) if tree else []

        if depth == 'signatures' or CODE_CTX_DEFAULT_DEPTH == 'signatures' and depth != 'full':
            body_part = SIGNATURE_ONLY_MARK
            content_lines = header_lines + signatures
        else:
            # limit body lines
            raw_lines = raw.splitlines()
            body_lines = raw_lines[:CODE_CTX_MAX_FILE_LINES]
            if len(raw_lines) > CODE_CTX_MAX_FILE_LINES:
                body_lines.append("# ... trimmed ...")
            content_lines = header_lines + signatures + (["--"] if signatures else []) + body_lines

        block = f"[{fname}]\n" + "\n".join(content_lines)
        if total_chars + len(block) > CODE_CTX_MAX_TOTAL_CHARS:
            truncated = True
            break
        blocks.append(block)
        total_chars += len(block)
        files_added += 1

    if truncated:
        blocks.append("[... truncated due to limits ...]")

    context = "CODE CONTEXT (trimmed)\n" + "\n\n".join(blocks)
    stats = {"files": files_added, "chars": total_chars, "truncated": truncated, "hash": state_hash}
    _code_context_cache[folder_path] = {"hash": state_hash, "context": context, "stats": stats}
    return context, stats

@app.post("/code-context")
async def code_context_endpoint(request):
    payload = request.json or {}
    folder_path = payload.get("folder_path")
    depth = (payload.get("depth") or CODE_CTX_DEFAULT_DEPTH).lower()
    if depth not in ("full", "signatures"):
        depth = "full"
    ctx, stats = build_code_context(folder_path, depth)
    return sanic_json({"context": ctx, "stats": stats})

# --------------- JSON GRAPH CONVERSION FUNCTIONS --------------- #

def convert_reactflow_to_graph(nodes, edges, folder_path="", script_name="") -> NCPipeGraph:
    """Convert React Flow nodes/edges to NCPipeGraph format."""
    # Convert nodes
    graph_nodes = []
    for node in nodes:
        data = node.get('data', {})
        position = node.get('position', {})
        
        # Extract parameter definitions from variables
        param_defs = []
        variables = data.get('variables', [])
        for var in variables:
            if isinstance(var, str):
                parts = var.replace('"', '').split(':')
                name = parts[0].strip() if parts else var
                default = parts[1].strip() if len(parts) > 1 else ""
                param_defs.append(NodeParameter(
                    name=name,
                    type="string",  # Default type
                    default=default if default else None,
                    required=not bool(default)
                ))
        
        # Get current parameter values
        current_params = data.get('inputs', {})
        
        # Extract metadata
        metadata = FunctionMetadata(
            filename=data.get('metadata', {}).get('filename', ''),
            block_type=data.get('metadata', {}).get('block_type', 'unknown'),
            input_count=data.get('metadata', {}).get('input_count', 0),
            output_count=data.get('metadata', {}).get('output_count', 0),
            pipeline_position=data.get('metadata', {}).get('pipeline_position', 0)
        )
        
        graph_node = GraphNode(
            id=node['id'],
            function_name=data.get('label', ''),
            display_name=data.get('displayName', data.get('label', '')),
            position=NodePosition(position.get('x', 0), position.get('y', 0)),
            parameters=current_params,
            parameter_definitions=param_defs,
            metadata=metadata,
            width=data.get('width', 250),
            height=data.get('height', 150)
        )
        graph_nodes.append(graph_node)
    
    # Convert edges
    graph_edges = []
    for edge in edges:
        graph_edge = GraphEdge(
            id=edge.get('id', ''),
            source_node_id=edge.get('source', ''),
            target_node_id=edge.get('target', ''),
            source_handle=edge.get('sourceHandle', 'output'),
            target_handle=edge.get('targetHandle', 'input'),
            label=edge.get('data', {}).get('label', ''),
            animated=edge.get('data', {}).get('animated', False)
        )
        graph_edges.append(graph_edge)
    
    # Calculate execution order (topological sort)
    execution_order = []
    node_map = {n.id: n for n in graph_nodes}
    indegree = {n.id: 0 for n in graph_nodes}
    
    # Calculate indegrees
    for edge in graph_edges:
        if edge.target_node_id in indegree:
            indegree[edge.target_node_id] += 1
    
    # Topological sort
    queue = [node_id for node_id, degree in indegree.items() if degree == 0]
    step = 1
    
    while queue:
        current_id = queue.pop(0)
        dependencies = [e.source_node_id for e in graph_edges if e.target_node_id == current_id]
        execution_order.append(ExecutionOrder(current_id, step, dependencies))
        
        # Reduce indegree for neighbors
        for edge in graph_edges:
            if edge.source_node_id == current_id:
                indegree[edge.target_node_id] -= 1
                if indegree[edge.target_node_id] == 0:
                    queue.append(edge.target_node_id)
        step += 1
    
    # Create metadata
    metadata = GraphMetadata(
        name=script_name.replace('.py', '') if script_name else "untitled_graph",
        description=f"Pipeline graph with {len(graph_nodes)} nodes and {len(graph_edges)} connections",
        created_at=datetime.now().isoformat(),
        modified_at=datetime.now().isoformat(),
        folder_path=folder_path,
        script_name=script_name
    )
    
    return NCPipeGraph(
        metadata=metadata,
        nodes=graph_nodes,
        edges=graph_edges,
        execution_order=execution_order
    )

def convert_graph_to_reactflow(graph: NCPipeGraph) -> Tuple[List[Dict], List[Dict]]:
    """Convert NCPipeGraph back to React Flow format."""
    # Convert nodes
    reactflow_nodes = []
    for node in graph.nodes:
        # Convert parameter definitions back to variables format
        variables = []
        for param in node.parameter_definitions:
            var_str = f'"{param.name}"'
            if param.default is not None:
                var_str += f': {param.default}'
            variables.append(var_str)
        
        reactflow_node = {
            'id': node.id,
            'type': 'custom',
            'position': {'x': node.position.x, 'y': node.position.y},
            'data': {
                'label': node.function_name,
                'displayName': node.display_name,
                'inputs': node.parameters,
                'variables': variables,
                'metadata': to_json_dict(node.metadata),
                'width': node.width,
                'height': node.height
            }
        }
        reactflow_nodes.append(reactflow_node)
    
    # Convert edges
    reactflow_edges = []
    for edge in graph.edges:
        reactflow_edge = {
            'id': edge.id,
            'source': edge.source_node_id,
            'target': edge.target_node_id,
            'sourceHandle': edge.source_handle,
            'targetHandle': edge.target_handle,
            'type': 'styled',
            'data': {
                'label': edge.label,
                'animated': edge.animated
            }
        }
        reactflow_edges.append(reactflow_edge)
    
    return reactflow_nodes, reactflow_edges

# --------------- JSON GRAPH API ENDPOINTS --------------- #

@app.route("/export-graph-json", methods=["POST"])
async def export_graph_json(request):
    """Convert current React Flow graph to standardized JSON format."""
    try:
        payload = request.json or {}
        nodes = payload.get("nodes", [])
        edges = payload.get("edges", [])
        folder_path = payload.get("folder_path", "")
        script_name = payload.get("script_name", "graph.json")
        
        # Convert to NCPipeGraph
        graph = convert_reactflow_to_graph(nodes, edges, folder_path, script_name)
        
        # Serialize to JSON
        json_str = serialize_graph(graph)
        
        return sanic_json({
            "status": "success",
            "graph_json": json_str,
            "metadata": to_json_dict(graph.metadata)
        })
        
    except Exception as e:
        return sanic_json({
            "status": "error", 
            "message": f"Failed to export graph: {str(e)}"
        }, status=500)

@app.route("/import-graph-json", methods=["POST"])
async def import_graph_json(request):
    """Convert JSON graph back to React Flow format."""
    try:
        payload = request.json or {}
        graph_json = payload.get("graph_json", "")
        
        if not graph_json:
            return sanic_json({
                "status": "error",
                "message": "No graph_json provided"
            }, status=400)
        
        # Deserialize from JSON
        graph = deserialize_graph(graph_json)
        
        # Convert to React Flow format
        nodes, edges = convert_graph_to_reactflow(graph)
        
        return sanic_json({
            "status": "success",
            "nodes": nodes,
            "edges": edges,
            "metadata": to_json_dict(graph.metadata)
        })
        
    except Exception as e:
        return sanic_json({
            "status": "error",
            "message": f"Failed to import graph: {str(e)}"
        }, status=500)

@app.route("/save-graph-json", methods=["POST"])
async def save_graph_json(request):
    """Save graph JSON to file system."""
    try:
        payload = request.json or {}
        graph_json = payload.get("graph_json", "")
        file_path = payload.get("file_path", "")
        
        if not file_path or not graph_json:
            return sanic_json({
                "status": "error",
                "message": "Missing file_path or graph_json"
            }, status=400)
        
        # Expand user home directory notation (~)
        expanded_path = os.path.expanduser(file_path)
        
        # Ensure directory exists
        os.makedirs(os.path.dirname(expanded_path), exist_ok=True)
        
        # Write JSON file
        with open(expanded_path, "w") as f:
            f.write(graph_json)
        
        return sanic_json({
            "status": "success",
            "message": f"Graph JSON saved to {expanded_path}"
        })
        
    except Exception as e:
        return sanic_json({
            "status": "error",
            "message": f"Failed to save graph JSON: {str(e)}"
        }, status=500)

# Static frontend serving (production build)
FRONTEND_BUILD_DIR = os.getenv("FRONTEND_BUILD_DIR")
if FRONTEND_BUILD_DIR:
    # Convert to absolute path to avoid path mixing issues
    FRONTEND_BUILD_DIR = os.path.abspath(FRONTEND_BUILD_DIR)

if FRONTEND_BUILD_DIR and os.path.isdir(FRONTEND_BUILD_DIR):
    def _safe_join(base, *paths):
        candidate = os.path.abspath(os.path.join(base, *paths))
        if os.path.commonpath([candidate, base]) != os.path.abspath(base):
            return None
        return candidate

    @app.route("/", methods=["GET"])
    async def index(request):
        index_path = _safe_join(FRONTEND_BUILD_DIR, "index.html")
        if index_path and os.path.isfile(index_path):
            return await sanic_file(index_path)
        return sanic_json({"status": "frontend build missing index.html"}, status=404)

    @app.route("/manifest.json", methods=["GET"])
    async def manifest(request):
        # PWA manifest (may not exist)
        for name in ("manifest.json", "manifest.webmanifest"):
            mf = _safe_join(FRONTEND_BUILD_DIR, name)
            if mf and os.path.isfile(mf):
                return await sanic_file(mf)
        return sanic_json({"error": "manifest not found"}, status=404)

    @app.route("/asset-manifest.json", methods=["GET"])
    async def asset_manifest(request):
        am = _safe_join(FRONTEND_BUILD_DIR, "asset-manifest.json")
        if am and os.path.isfile(am):
            return await sanic_file(am)
        return sanic_json({"error": "asset manifest not found"}, status=404)

    @app.route("/favicon.ico", methods=["GET"])
    async def favicon(request):
        fav = _safe_join(FRONTEND_BUILD_DIR, "favicon.ico")
        if fav and os.path.isfile(fav):
            return await sanic_file(fav)
        # Some builds place icons in /static
        alt = _safe_join(FRONTEND_BUILD_DIR, "static", "favicon.ico")
        if alt and os.path.isfile(alt):
            return await sanic_file(alt)
        return sanic_json({"error": "favicon not found"}, status=404)

    @app.route("/static/<path:path>")
    async def static_assets(request, path):
        asset_path = _safe_join(FRONTEND_BUILD_DIR, "static", path)
        if asset_path and os.path.isfile(asset_path):
            return await sanic_file(asset_path)
        return sanic_json({"error": "asset not found"}, status=404)

    def _try_common_hashed(filename: str):
        # Typical CRA hashed assets live under static/js or static/css
        for sub in ("", "static", "static/js", "static/css", "static/media"):
            candidate = _safe_join(FRONTEND_BUILD_DIR, sub, filename)
            if candidate and os.path.isfile(candidate):
                return candidate
        return None

    @app.route("/<filename>")
    async def top_level_assets(request, filename):
        # Direct top-level file (rare in CRA builds)
        candidate = _safe_join(FRONTEND_BUILD_DIR, filename)
        if candidate and os.path.isfile(candidate):
            return await sanic_file(candidate)
        # Attempt hashed lookup in common subdirectories
        hashed = _try_common_hashed(filename)
        if hashed:
            return await sanic_file(hashed)
        # If requesting a JS or CSS file we can't find, do not serve index (helps surface real build issues)
        if filename.endswith((".js", ".css")):
            return sanic_json({"error": f"asset {filename} not found"}, status=404)
        # SPA fallback for non-asset routes
        index_path = _safe_join(FRONTEND_BUILD_DIR, "index.html")
        if index_path and os.path.isfile(index_path):
            return await sanic_file(index_path)
        return sanic_json({"error": "resource not found"}, status=404)

# --------------- SERVER STARTUP --------------- #

if __name__ == "__main__":
    # Allow host/port overrides via environment for flexibility
    host = os.getenv("HOST", "0.0.0.0")
    try:
        port = int(os.getenv("PORT", "8000"))
    except ValueError:
        port = 8000
    workers_env = os.getenv("WORKERS") or os.getenv("SANIC_WORKERS")
    try:
        workers = int(workers_env) if workers_env else 1
    except ValueError:
        workers = 1

    debug_flag = os.getenv("DEBUG", "0").lower() in ("1", "true", "yes")
    access_log_flag = os.getenv("ACCESS_LOG", "1").lower() in ("1", "true", "yes")

    print(f"[startup] Launching Sanic app on {host}:{port} workers={workers} debug={debug_flag}", flush=True)
    print(f"[startup] FRONTEND_BUILD_DIR={FRONTEND_BUILD_DIR}", flush=True)
    app.run(host=host, port=port, workers=workers, debug=debug_flag, access_log=access_log_flag, auto_reload=False)