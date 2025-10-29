"""
JSON Schema for NCPIPE Graph Communication
Defines the standardized format for converting between visual blocks, JSON, and Python code.
"""

from typing import Dict, List, Any, Optional, Union
from dataclasses import dataclass, asdict
import json

@dataclass
class NodePosition:
    """Position of a node in the visual editor."""
    x: float
    y: float

@dataclass
class NodeParameter:
    """Parameter definition for a function node."""
    name: str
    type: str = "any"  # "string", "number", "boolean", "any", "file", "folder"
    default: Optional[Union[str, int, float, bool]] = None
    required: bool = False
    description: str = ""

@dataclass
class FunctionMetadata:
    """Metadata about the function extracted from AST."""
    filename: str = ""
    line_number: int = 0
    docstring: str = ""
    input_count: int = 0
    output_count: int = 0
    block_type: str = "unknown"  # "input", "process", "output", "unknown"
    pipeline_position: int = 0

@dataclass
class GraphNode:
    """Visual node representing a function in the pipeline."""
    id: str
    function_name: str
    display_name: str
    position: NodePosition
    parameters: Dict[str, Any]  # Current parameter values
    parameter_definitions: List[NodeParameter]  # Parameter schema
    metadata: FunctionMetadata
    width: int = 250
    height: int = 150

@dataclass
class GraphEdge:
    """Connection between two nodes."""
    id: str
    source_node_id: str
    target_node_id: str
    source_handle: str = "output"
    target_handle: str = "input"
    label: str = ""
    animated: bool = False

@dataclass
class ExecutionOrder:
    """Topologically sorted execution order."""
    node_id: str
    step: int
    dependencies: List[str]

@dataclass
class GraphMetadata:
    """Metadata about the entire graph."""
    name: str
    description: str = ""
    created_at: str = ""
    modified_at: str = ""
    version: str = "1.0"
    folder_path: str = ""
    script_name: str = ""

@dataclass
class NCPipeGraph:
    """Complete graph representation for JSON serialization."""
    metadata: GraphMetadata
    nodes: List[GraphNode]
    edges: List[GraphEdge]
    execution_order: List[ExecutionOrder]

def to_json_dict(obj) -> Dict[str, Any]:
    """Convert dataclass to JSON-serializable dictionary."""
    if hasattr(obj, '__dataclass_fields__'):
        return asdict(obj)
    return obj

def from_json_dict(data: Dict[str, Any], cls) -> Any:
    """Convert dictionary back to dataclass."""
    if hasattr(cls, '__dataclass_fields__'):
        # Handle nested dataclasses
        field_types = {f.name: f.type for f in cls.__dataclass_fields__.values()}
        kwargs = {}
        
        for field_name, field_type in field_types.items():
            if field_name in data:
                value = data[field_name]
                
                # Handle nested dataclasses
                if hasattr(field_type, '__dataclass_fields__'):
                    kwargs[field_name] = from_json_dict(value, field_type)
                # Handle lists of dataclasses
                elif hasattr(field_type, '__origin__') and field_type.__origin__ is list:
                    inner_type = field_type.__args__[0]
                    if hasattr(inner_type, '__dataclass_fields__'):
                        kwargs[field_name] = [from_json_dict(item, inner_type) for item in value]
                    else:
                        kwargs[field_name] = value
                else:
                    kwargs[field_name] = value
        
        return cls(**kwargs)
    return data

def serialize_graph(graph: NCPipeGraph) -> str:
    """Serialize graph to JSON string."""
    return json.dumps(to_json_dict(graph), indent=2, default=str)

def deserialize_graph(json_str: str) -> NCPipeGraph:
    """Deserialize JSON string to graph object."""
    data = json.loads(json_str)
    return from_json_dict(data, NCPipeGraph)

# Example/template graph structure
def create_example_graph() -> NCPipeGraph:
    """Create an example graph for testing."""
    return NCPipeGraph(
        metadata=GraphMetadata(
            name="example_pipeline",
            description="Example data processing pipeline",
            version="1.0"
        ),
        nodes=[
            GraphNode(
                id="node_1",
                function_name="load_data", 
                display_name="Load Data",
                position=NodePosition(100, 100),
                parameters={"file_path": "data.csv"},
                parameter_definitions=[
                    NodeParameter("file_path", "file", "", True, "Input CSV file")
                ],
                metadata=FunctionMetadata(
                    filename="io_loaders.py",
                    block_type="input",
                    input_count=0,
                    output_count=1
                )
            )
        ],
        edges=[],
        execution_order=[
            ExecutionOrder("node_1", 1, [])
        ]
    )

if __name__ == "__main__":
    # Test serialization
    example = create_example_graph()
    json_str = serialize_graph(example)
    print("Serialized:")
    print(json_str)
    
    # Test deserialization
    restored = deserialize_graph(json_str)
    print("\nDeserialized successfully:", restored.metadata.name)