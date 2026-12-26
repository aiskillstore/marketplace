"""Compatibility entry point for the original standalone module."""
from hongyan_mcp.host import *
# The frozen installer imports these helpers explicitly. Star imports omit them.
from hongyan_mcp.host import _inspect_mcp, _recent_mcp_success


if __name__ == "__main__":
    raise SystemExit(main())
