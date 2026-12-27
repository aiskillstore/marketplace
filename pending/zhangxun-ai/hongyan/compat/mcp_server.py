"""Compatibility entry point for the original standalone module."""
from hongyan_mcp.mcp_server import *


if __name__ == "__main__":
    raise SystemExit(run_mcp_server())
