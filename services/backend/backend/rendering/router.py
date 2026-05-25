"""FastAPI router for the backend `archive-url` renderer.

Exposes `POST /projects/render-url`. The endpoint is **unauthenticated** for
now per the rollout plan — the Supabase Edge Function `archive-url` is the
only intended caller, and it forwards the user's `userId` so the storage
path matches existing RLS prefixes.
"""
from __future__ import annotations

import logging

from fastapi import APIRouter, HTTPException
from playwright.async_api import Error as PlaywrightError
from urllib.parse import urlparse

from backend.rendering.models import RenderUrlRequest, RenderUrlResponse
from backend.rendering.service import ArchiveRenderService

logger = logging.getLogger(__name__)


def build_rendering_router(service: ArchiveRenderService) -> APIRouter:
    router = APIRouter(prefix="/projects", tags=["url-rendering"])

    @router.post(
        "/render-url",
        response_model=RenderUrlResponse,
        response_model_by_alias=True,
    )
    async def render_url_endpoint(body: RenderUrlRequest) -> RenderUrlResponse:
        if not body.url or not body.url.strip():
            raise HTTPException(status_code=400, detail="url is required")
        if not body.user_id or not body.user_id.strip():
            raise HTTPException(status_code=400, detail="userId is required")

        parsed = urlparse(body.url.strip())
        if parsed.scheme not in ("http", "https"):
            raise HTTPException(status_code=400, detail="url must be http(s)")

        try:
            persisted = await service.render_and_persist(
                url=body.url.strip(),
                user_id=body.user_id,
                project_id=body.project_id,
                provided_title=body.title,
                wait_until=body.wait_until,
                timeout_ms=body.timeout_ms,
                persona=body.persona,
                referer=body.referer,
                enable_jina_fallback=body.enable_jina_fallback,
                jina_min_words=body.jina_min_words,
            )
        except PlaywrightError as e:
            logger.warning("Playwright render failed for %s: %s", body.url, e)
            raise HTTPException(status_code=502, detail=f"Render failed: {e}")
        except Exception:
            logger.exception("Render-and-persist failed for %s", body.url)
            raise HTTPException(status_code=500, detail="Failed to archive URL")

        return RenderUrlResponse(
            archive_id=persisted.archive_id,
            title=persisted.title,
            word_count=persisted.word_count,
            archived_at=persisted.archived_at,
            extraction_mode=persisted.extraction_mode,
            html_storage_path=persisted.html_storage_path,
            storage_path=persisted.storage_path,
        )

    return router
