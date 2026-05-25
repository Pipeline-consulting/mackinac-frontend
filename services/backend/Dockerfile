FROM python:3.11-slim as builder

# Install system dependencies
RUN apt-get update && apt-get install -y \
    build-essential \
    curl \
    && rm -rf /var/lib/apt/lists/*

# Install Poetry
RUN pip install poetry

# Configure Poetry
ENV POETRY_NO_INTERACTION=1 \
    POETRY_VENV_IN_PROJECT=1 \
    POETRY_CACHE_DIR=/opt/poetry_cache

WORKDIR /app

# Copy Poetry files
COPY pyproject.toml poetry.lock* ./


# Create virtual environment and install dependencies
RUN python -m venv .venv && \
    . .venv/bin/activate && \
    poetry install --only=main && \
    rm -rf $POETRY_CACHE_DIR

# Production stage
FROM python:3.11-slim as runtime

# Install runtime dependencies for Playwright
RUN apt-get update && apt-get install -y \
    curl \
    wget \
    gnupg \
    ca-certificates \
    fonts-liberation \
    fonts-unifont \
    libasound2 \
    libatk-bridge2.0-0 \
    libatk1.0-0 \
    libdrm2 \
    libgbm1 \
    libgtk-3-0 \
    libnspr4 \
    libnss3 \
    libx11-xcb1 \
    libxcomposite1 \
    libxdamage1 \
    libxfixes3 \
    libxkbcommon0 \
    libxrandr2 \
    libxss1 \
    libxtst6 \
    xdg-utils \
    && rm -rf /var/lib/apt/lists/*

# Create non-root user
RUN groupadd -r appuser && useradd -r -g appuser -m -d /home/appuser appuser

WORKDIR /app

# Copy virtual environment from builder stage
ENV VIRTUAL_ENV=/app/.venv
COPY --from=builder ${VIRTUAL_ENV} ${VIRTUAL_ENV}
ENV PATH="$VIRTUAL_ENV/bin:$PATH"

# Install Playwright browser into a neutral system path so it's readable by
# the non-root `appuser` at runtime. Without `PLAYWRIGHT_BROWSERS_PATH` the
# install lands under `/root/.cache/ms-playwright` and Playwright fails at
# runtime with "Executable doesn't exist at /home/appuser/.cache/ms-playwright/...".
ENV PLAYWRIGHT_BROWSERS_PATH=/ms-playwright
RUN playwright install chromium && \
    chmod -R a+rX /ms-playwright

# Copy application code
COPY backend/ ./backend/
COPY websocket_streaming_demo.html ./
COPY simple_chat_stream_demo.html ./
# COPY alembic/ ./alembic/
# COPY alembic.ini ./

# Create cache directory for dspy and change ownership
RUN mkdir -p /home/appuser/.dspy_cache && \
    chown -R appuser:appuser /app /home/appuser

USER appuser

# Health check
HEALTHCHECK --interval=30s --timeout=30s --start-period=5s --retries=3 \
    CMD curl -f http://localhost:8000/health || exit 1

EXPOSE 8000

CMD ["uvicorn", "backend.api:app", "--host", "0.0.0.0", "--port", "8000"] 