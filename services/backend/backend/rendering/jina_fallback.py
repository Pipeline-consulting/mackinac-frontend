"""Jina Reader (`https://r.jina.ai`) text-content fallback.

When the Playwright-rendered page yields too little article text — typically
because the publisher SSR'd a paywall teaser instead of the full body — we
re-fetch the URL through Jina Reader. Jina runs its own headless Chrome +
Mozilla Readability extraction, and (importantly) often serves cached
content for popular URLs, so it sometimes returns the full article even when
our origin fetch is truncated.

Notes:
- The free `https://r.jina.ai/<url>` endpoint works without auth but is
  rate-limited. Pass a `JINA_API_KEY` (Bearer token) for production use.
- We ask for `Accept: application/json` and `X-Return-Format: text` so the
  response gives us plain article text (no markdown noise) plus title /
  description metadata in one round-trip.
- The fallback never replaces the rendered HTML — that's still the source
  of truth for visual archives. It only swaps `textContent`, `wordCount`,
  and `description` when the upgrade is substantive.
"""
from __future__ import annotations

import logging
import re
from dataclasses import dataclass
from typing import Optional
from urllib.parse import quote

import httpx

logger = logging.getLogger(__name__)

JINA_READER_BASE = "https://r.jina.ai/"


@dataclass
class JinaResult:
    """Subset of Jina Reader's JSON envelope we actually use."""

    text: str
    word_count: int
    title: Optional[str] = None
    description: Optional[str] = None


def _count_words(text: str) -> int:
    return len([w for w in re.split(r"\s+", text.strip()) if w])


async def fetch_jina_reader(
    url: str,
    *,
    timeout_s: float = 30.0,
    api_key: Optional[str] = None,
) -> Optional[JinaResult]:
    """Fetch `url` via Jina Reader and return article text + metadata.

    Returns `None` on any error (network, non-2xx, malformed JSON, empty body)
    so callers can silently fall through to the original Playwright result.
    """
    headers = {
        "Accept": "application/json",
        "X-Return-Format": "text",
        # Skip Jina's stale cache when we know the origin is paywalled — but
        # leave the default behaviour (cache enabled) on, since cache hits
        # are exactly what makes this fallback useful.
    }
    if api_key:
        headers["Authorization"] = f"Bearer {api_key}"

    target = f"{JINA_READER_BASE}{quote(url, safe=':/?&=#%')}"

    try:
        async with httpx.AsyncClient(timeout=timeout_s, follow_redirects=True) as client:
            resp = await client.get(target, headers=headers)
    except httpx.HTTPError as exc:
        logger.warning("Jina Reader request failed for %s: %s", url, exc)
        return None

    if resp.status_code != 200:
        logger.warning(
            "Jina Reader returned HTTP %d for %s (body: %s)",
            resp.status_code,
            url,
            resp.text[:200],
        )
        return None

    try:
        envelope = resp.json()
    except ValueError:
        logger.warning("Jina Reader returned non-JSON for %s", url)
        return None

    # Jina envelope shape (Reader API v1): { code, status, data: { content,
    # title, description, url, ... }, meta }. When `X-Return-Format: text`
    # is set, `data.content` is plain text. Older free-tier responses
    # sometimes use `data` as a string directly — handle both.
    data = envelope.get("data") if isinstance(envelope, dict) else None
    if isinstance(data, str):
        text = data
        title = None
        description = None
    elif isinstance(data, dict):
        text = data.get("content") or data.get("text") or ""
        title = data.get("title")
        description = data.get("description")
    else:
        logger.warning("Jina Reader envelope missing `data` for %s", url)
        return None

    text = (text or "").strip()
    if not text:
        logger.info("Jina Reader returned empty content for %s", url)
        return None

    return JinaResult(
        text=text,
        word_count=_count_words(text),
        title=title.strip() if isinstance(title, str) and title.strip() else None,
        description=description.strip()
        if isinstance(description, str) and description.strip()
        else None,
    )
