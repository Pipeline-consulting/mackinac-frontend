"""Pydantic models for the backend `archive-url` renderer endpoint.

These mirror the request / response shapes used by the Supabase Edge Function
`archive-url` so the frontend continues to work without changes when the Edge
Function delegates to this backend.
"""
from __future__ import annotations

from typing import Literal, Optional

from pydantic import BaseModel, Field


BrowserPersonaLiteral = Literal["chrome_desktop", "googlebot"]


class RenderUrlRequest(BaseModel):
    """Request body for `POST /projects/render-url`.

    Mirrors the Edge Function's `ArchiveRequest` plus an explicit `userId` so
    the backend (which has no auth context yet) can write under the same
    `${user_id}/...` storage prefix the existing RLS policies expect.
    """

    url: str = Field(..., description="Target page URL to render")
    user_id: str = Field(..., alias="userId", description="Supabase auth user id (for storage path)")
    project_id: Optional[str] = Field(None, alias="projectId")
    title: Optional[str] = Field(None, description="Optional caller-provided title override")
    wait_until: str = Field(
        "domcontentloaded",
        alias="waitUntil",
        description=(
            "Playwright navigation wait condition. `domcontentloaded` is the "
            "default — `networkidle` rarely fires on ad-heavy publisher pages."
        ),
    )
    timeout_ms: int = Field(90_000, alias="timeoutMs", ge=1_000, le=180_000)
    persona: BrowserPersonaLiteral = Field(
        "chrome_desktop",
        description=(
            "Browser persona for headers/UA. `chrome_desktop` is the default; "
            "`googlebot` is opt-in for first-click-free unlocks on metered "
            "news sites."
        ),
    )
    referer: Optional[str] = Field(
        "https://www.google.com/",
        description=(
            "Referer header to send. Defaults to google.com (the most common "
            "'real arrival' signal). Pass null to omit."
        ),
    )
    enable_jina_fallback: bool = Field(
        True,
        alias="enableJinaFallback",
        description=(
            "When true (default), if the Playwright extraction is empty or "
            "shorter than `jinaMinWords`, retry through Jina Reader and use "
            "its result if substantively better. Set false to force the raw "
            "Playwright extraction (debugging / determinism)."
        ),
    )
    jina_min_words: int = Field(
        200,
        alias="jinaMinWords",
        ge=0,
        le=10_000,
        description=(
            "Word-count floor that triggers the Jina fallback. Articles "
            "shorter than this after the Playwright pass are assumed to be "
            "publisher teasers."
        ),
    )

    model_config = {"populate_by_name": True}


class RenderUrlResponse(BaseModel):
    """Response body — mirrors what the Edge Function used to return."""

    archive_id: str = Field(..., alias="archiveId")
    title: str
    word_count: int = Field(..., alias="wordCount")
    archived_at: str = Field(..., alias="archivedAt")
    extraction_mode: str = Field(..., alias="extractionMode")
    html_storage_path: Optional[str] = Field(None, alias="htmlStoragePath")
    storage_path: str = Field(..., alias="storagePath")

    model_config = {"populate_by_name": True}
