FROM python:3.12-slim
WORKDIR /workspace
COPY --from=ghcr.io/astral-sh/uv:0.14 /uv /usr/local/bin/uv
COPY app/business-api/shared app/business-api/shared
COPY app/agent app/agent
WORKDIR /workspace/app/agent
RUN uv sync --frozen --no-dev
ENV PATH="/workspace/app/agent/.venv/bin:$PATH"
EXPOSE 8088
CMD ["uvicorn", "app.runtime.server:create_app", "--factory", "--host", "0.0.0.0", "--port", "8088"]
