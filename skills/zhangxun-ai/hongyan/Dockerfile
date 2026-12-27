FROM python:3.12-slim

LABEL io.modelcontextprotocol.server.name="io.github.zhangxun-ai/hongyan-mcp" \
      org.opencontainers.image.title="hongyan-mcp" \
      org.opencontainers.image.description="Zero-dependency local stdio MCP server for Xiaohongshu (RedNote), Douyin, Bilibili, YouTube and TikTok content research" \
      org.opencontainers.image.source="https://github.com/zhangxun-ai/hongyan-mcp" \
      org.opencontainers.image.licenses="MIT"

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PYTHONIOENCODING=utf-8

WORKDIR /app

COPY host.py cli.py mcp_server.py SKILL.md ./

RUN useradd --create-home --shell /usr/sbin/nologin mcp \
    && chown -R mcp:mcp /app

USER mcp

ENTRYPOINT ["python3", "/app/mcp_server.py"]
