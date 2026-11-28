"""FSDB 文件入口，通过标准输入输出与桌面端通信。"""
import json
import sys
from pathlib import Path
from wave_reader import clock_svg

URI = "ui://fsdb-probe/path.html"
MIME = "text/html;profile=mcp-app"
RESOURCE = {"uri": URI, "name": "FSDB clk", "mimeType": MIME}
EMPTY = {"type": "object", "properties": {}}
FILE = {"type": "object", "properties": {
    "name": {"type": "string"}, "resourceUri": {"type": "string"},
}, "required": ["name", "resourceUri"]}
TOOLS = [
    {"name": "open_fsdb", "description": "Open the FSDB clock preview.",
     "inputSchema": {"type": "object", "properties": {"file": FILE}, "required": ["file"]},
     "_meta": {"ui": {"resourceUri": URI, "visibility": ["app"]},
               "openai/ui": {"entrypoints": [{"type": "file", "extensions": [".fsdb"]}]}}},
    {"name": "fsdb_clk", "description": "Read probe.clk from the open FSDB.",
     "inputSchema": EMPTY, "_meta": {"ui": {"visibility": ["app"]}}},
]


def reply(method, params):
    if method == "initialize":
        return {"protocolVersion": params["protocolVersion"], "capabilities": {"tools": {}, "resources": {}},
                "serverInfo": {"name": "fsdb-click-probe", "version": "0.2.0"}}
    if method == "tools/list":
        return {"tools": TOOLS}
    if method == "resources/list":
        return {"resources": [RESOURCE]}
    if method == "resources/read" and params["uri"] == URI:
        return {"contents": [dict(RESOURCE, text=Path(__file__).with_name("view.html").read_text())]}
    if method == "tools/call" and params["name"] == "open_fsdb":
        return {"content": []}
    if method == "tools/call" and params["name"] == "fsdb_clk":
        path = params.get("_meta", {}).get("openai/resource", {}).get("path")
        if not path:
            return {"isError": True, "content": [{"type": "text", "text": "桌面端没有提供文件路径"}]}
        try:
            return {"content": [], "structuredContent": {"path": path, "svg": clock_svg(path)}}
        except (OSError, RuntimeError, ValueError) as error:
            return {"isError": True, "content": [{"type": "text", "text": str(error)}]}
    if method == "ping":
        return {}
    raise KeyError(method)


for line in sys.stdin:
    request = json.loads(line)
    if "id" not in request:
        continue
    response = {"jsonrpc": "2.0", "id": request["id"]}
    try:
        response["result"] = reply(request["method"], request.get("params", {}))
    except KeyError as error:
        response["error"] = {"code": -32601, "message": str(error)}
    print(json.dumps(response), flush=True)
