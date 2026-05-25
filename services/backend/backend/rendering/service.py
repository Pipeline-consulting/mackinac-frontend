"""Glue between the Playwright renderer and Supabase persistence.

Mirrors what `mackinaw-center/supabase/functions/archive-url/index.ts` does
after rendering: writes `${user_id}/${archiveId}.html` and
`${user_id}/${archiveId}.json` into the `archives` Storage bucket and inserts
a row into `public.url_archives`.
"""
from __future__ import annotations

import asyncio
import json
import logging
import os
import uuid
from dataclasses import dataclass
from typing import Optional

from supabase import Client

from backend.rendering.archive_renderer import (
    JINA_MIN_WORDS_FALLBACK,
    BrowserPersona,
    RenderArtifacts,
    render_url,
)

logger = logging.getLogger(__name__)

ARCHIVES_BUCKET = "archives"


@dataclass
class PersistedArchive:
    archive_id: str
    title: str
    word_count: int
    archived_at: str
    extraction_mode: str
    storage_path: str
    html_storage_path: Optional[str]


class ArchiveRenderService:
    """Renders a URL via Playwright, then uploads + records the archive."""

    def __init__(self, supabase: Client) -> None:
        self._supabase = supabase
        # Optional. The free `r.jina.ai` endpoint works without auth but is
        # heavily rate-limited; provide a key in production to make the
        # paywall fallback reliable.
        self._jina_api_key = os.getenv("JINA_API_KEY") or None

    async def render_and_persist(
        self,
        *,
        url: str,
        user_id: str,
        project_id: Optional[str],
        provided_title: Optional[str],
        wait_until: str,
        timeout_ms: int,
        persona: BrowserPersona = "chrome_desktop",
        referer: Optional[str] = "https://www.google.com/",
        enable_jina_fallback: bool = True,
        jina_min_words: int = JINA_MIN_WORDS_FALLBACK,
    ) -> PersistedArchive:
        archive_id = str(uuid.uuid4())
        html_storage_path = f"{user_id}/{archive_id}.html"
        json_storage_path = f"{user_id}/{archive_id}.json"

        artifacts = await render_url(
            url,
            archive_id=archive_id,
            html_storage_path=html_storage_path,
            wait_until=wait_until,
            timeout_ms=timeout_ms,
            persona=persona,
            referer=referer,
            enable_jina_fallback=enable_jina_fallback,
            jina_min_words=jina_min_words,
            jina_api_key=self._jina_api_key,
        )

        if provided_title:
            artifacts.archive_content["title"] = provided_title
            artifacts.title = provided_title

        # Storage uploads: run in a worker thread because supabase-py's storage
        # client is sync and we're in an async handler.
        saved_html_path = await asyncio.to_thread(
            self._upload_html, html_storage_path, artifacts
        )
        saved_json_path = await asyncio.to_thread(
            self._upload_json, json_storage_path, saved_html_path, artifacts
        )

        # Insert DB row (also sync supabase-py call → offload).
        try:
            await asyncio.to_thread(
                self._insert_url_archive_row,
                archive_id=archive_id,
                user_id=user_id,
                project_id=project_id,
                url=url,
                title=artifacts.archive_content["title"],
                description=artifacts.archive_content["metadata"].get("description"),
                author=artifacts.archive_content["metadata"].get("author"),
                published_date=artifacts.archive_content["metadata"].get("publishedDate"),
                storage_path=saved_json_path,
            )
        except Exception:
            logger.exception("Failed to insert url_archives row; cleaning up storage")
            await asyncio.to_thread(self._cleanup_storage, [saved_json_path, saved_html_path])
            raise

        return PersistedArchive(
            archive_id=archive_id,
            title=artifacts.archive_content["title"],
            word_count=artifacts.word_count,
            archived_at=artifacts.archive_content["archivedAt"],
            extraction_mode=artifacts.extraction_mode,
            storage_path=saved_json_path,
            html_storage_path=saved_html_path,
        )

    def _upload_html(self, path: str, artifacts: RenderArtifacts) -> Optional[str]:
        try:
            self._supabase.storage.from_(ARCHIVES_BUCKET).upload(
                path,
                artifacts.html.encode("utf-8"),
                {"content-type": "text/html; charset=utf-8", "upsert": "false"},
            )
            logger.info("HTML stored: %s (%d bytes)", path, len(artifacts.html))
            return path
        except Exception:
            logger.exception("HTML upload failed for %s", path)
            return None

    def _upload_json(
        self,
        path: str,
        saved_html_path: Optional[str],
        artifacts: RenderArtifacts,
    ) -> str:
        if saved_html_path is None:
            artifacts.archive_content.pop("htmlStoragePath", None)

        body = json.dumps(
            artifacts.archive_content, indent=2, ensure_ascii=False
        ).encode("utf-8")
        try:
            self._supabase.storage.from_(ARCHIVES_BUCKET).upload(
                path,
                body,
                {"content-type": "application/json; charset=utf-8", "upsert": "false"},
            )
            logger.info("JSON stored: %s (%d bytes)", path, len(body))
            return path
        except Exception:
            logger.exception("JSON upload failed for %s", path)
            if saved_html_path:
                self._cleanup_storage([saved_html_path])
            raise

    def _insert_url_archive_row(
        self,
        *,
        archive_id: str,
        user_id: str,
        project_id: Optional[str],
        url: str,
        title: str,
        description: Optional[str],
        author: Optional[str],
        published_date: Optional[str],
        storage_path: str,
    ) -> None:
        payload = {
            "id": archive_id,
            "user_id": user_id,
            "project_id": project_id,
            "original_url": url,
            "title": title,
            "description": description,
            "author": author,
            "published_date": published_date,
            "storage_path": storage_path,
        }
        self._supabase.from_("url_archives").insert(payload).execute()
        logger.info("Inserted url_archives row %s for user %s", archive_id, user_id)

    def _cleanup_storage(self, paths: list[Optional[str]]) -> None:
        to_remove = [p for p in paths if p]
        if not to_remove:
            return
        try:
            self._supabase.storage.from_(ARCHIVES_BUCKET).remove(to_remove)
        except Exception:
            logger.warning("Failed to clean up storage paths: %s", to_remove, exc_info=True)
