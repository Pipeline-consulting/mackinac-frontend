"""Playwright-driven page capture + paragraph-based article extraction.

Ported from `scrapers/archive_url_playwright.py` (sync) to `async_playwright` so
it integrates cleanly with FastAPI's event loop. Output shape matches the
Supabase Edge Function `archive-url`:

  - rendered HTML with a `<base href>` tag injected, and
  - a JSON `ArchiveContent` (originalUrl, archivedAt, title, textContent,
    htmlStoragePath, metadata{author, publishedDate, wordCount, description}).
"""
from __future__ import annotations

import logging
import re
from dataclasses import dataclass, field
from datetime import datetime, timezone
from typing import Any, Dict, Literal, Optional, Tuple

from bs4 import BeautifulSoup
from playwright.async_api import async_playwright

from backend.rendering.jina_fallback import fetch_jina_reader

logger = logging.getLogger(__name__)


# Mirrors edge function thresholds (archive-url/index.ts)
RAW_PARAGRAPH_FALLBACK_MIN_WORDS = 50
LINK_ONLY_LINE_RE = re.compile(
    r"^([-*+]\s+|\d+\.\s+)?\[[^\]]+\]\((https?://|/|#)[^)]+\)\s*$"
)
PLACEHOLDER_TEXT = "(Website content available in rendered view)"

# Jina Reader fallback thresholds.
#
# We only invoke Jina when the Playwright extraction looks suspiciously
# thin — i.e. publisher truncation. Two triggers:
#  1. `extraction_mode == "html-only"` — no article paragraphs found at all.
#  2. `word_count < JINA_MIN_WORDS_FALLBACK` — short enough that a paywall
#     teaser is more likely than a real article.
#
# To avoid swapping a thin teaser for a *slightly less thin* teaser, the
# Jina result must clear both an absolute floor (`JINA_MIN_WORDS_USABLE`)
# and a relative improvement bar (`JINA_IMPROVEMENT_RATIO` × current).
JINA_MIN_WORDS_FALLBACK = 200
JINA_MIN_WORDS_USABLE = 100
JINA_IMPROVEMENT_RATIO = 1.5
JINA_TIMEOUT_S = 30.0

# --- Browser personas -------------------------------------------------------
#
# Real desktop Chrome on Win11 + a `google.com` referer is the safe default:
# many naive bot filters reject Playwright's bare default headers, and a
# Google referer is the single biggest "looks like a real arrival" signal.
# `googlebot` is opt-in for paywalled news sites that honour first-click-free
# (Gannett etc.) — gray-area legally, so don't make it the default.
BrowserPersona = Literal["chrome_desktop", "googlebot"]

_CHROME_DESKTOP_UA = (
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) "
    "AppleWebKit/537.36 (KHTML, like Gecko) "
    "Chrome/126.0.0.0 Safari/537.36"
)
_GOOGLEBOT_UA = (
    "Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)"
)

# Backwards-compat for any external imports.
USER_AGENT = _CHROME_DESKTOP_UA


def _persona_headers(
    persona: BrowserPersona, referer: Optional[str]
) -> Tuple[str, Dict[str, str], str]:
    """Return `(user_agent, extra_http_headers, locale)` for a persona.

    - `chrome_desktop`: full sec-ch-ua / sec-fetch / accept-language set so
      we don't look like a stripped Playwright client to WAFs.
    - `googlebot`: minimal headers; real Googlebot doesn't send sec-ch-ua /
      sec-fetch, so adding them would actually be a fingerprint mismatch.
    """
    if persona == "googlebot":
        ua = _GOOGLEBOT_UA
        headers = {
            "Accept": (
                "text/html,application/xhtml+xml,application/xml;q=0.9,"
                "image/avif,image/webp,*/*;q=0.8"
            ),
            "Accept-Encoding": "gzip, deflate, br",
            "Accept-Language": "en-US,en;q=0.9",
            "From": "googlebot(at)googlebot.com",
        }
        if referer:
            headers["Referer"] = referer
        return ua, headers, "en-US"

    headers = {
        "Accept": (
            "text/html,application/xhtml+xml,application/xml;q=0.9,"
            "image/avif,image/webp,image/apng,*/*;q=0.8,"
            "application/signed-exchange;v=b3;q=0.7"
        ),
        "Accept-Language": "en-US,en;q=0.9",
        "Accept-Encoding": "gzip, deflate, br, zstd",
        "Sec-Ch-Ua": (
            '"Not/A)Brand";v="8", "Chromium";v="126", "Google Chrome";v="126"'
        ),
        "Sec-Ch-Ua-Mobile": "?0",
        "Sec-Ch-Ua-Platform": '"Windows"',
        "Sec-Fetch-Dest": "document",
        "Sec-Fetch-Mode": "navigate",
        "Sec-Fetch-Site": "cross-site" if referer else "none",
        "Sec-Fetch-User": "?1",
        "Upgrade-Insecure-Requests": "1",
    }
    if referer:
        headers["Referer"] = referer
    return _CHROME_DESKTOP_UA, headers, "en-US"


@dataclass
class RenderArtifacts:
    """In-memory artifacts produced by `render_url`.

    The service layer takes these and uploads them to Supabase Storage; nothing
    is written to disk.
    """

    html: str
    archive_content: Dict[str, Any]
    title: str
    text_content: str
    word_count: int
    extraction_mode: str
    diagnostics: Dict[str, Any] = field(default_factory=dict)


def _normalize_text(text: str) -> str:
    """Aligns with edge `normalizeText`: NBSP, whitespace collapse, trim."""
    t = text.replace("\xa0", " ")
    t = re.sub(r"[ \t]{2,}", " ", t)
    t = re.sub(r"\s+\n", "\n", t)
    return t.strip()


def _count_words(text: str) -> int:
    return len([w for w in re.split(r"\s+", text.strip()) if w])


def inject_base_tag(html: str, url: str) -> str:
    """Same rules as `injectBaseTag` in archive-url/index.ts."""
    base_tag = f'<base href="{url}">'
    lowered = html.lower()
    if "<head>" in lowered:
        idx = lowered.index("<head>")
        # preserve original casing from first <head>
        return html[: idx + len("<head>")] + base_tag + html[idx + len("<head>") :]
    m = re.search(r"<html([^>]*)>", html, re.I)
    if m:
        insert_at = m.end()
        return html[:insert_at] + f"<head>{base_tag}</head>" + html[insert_at:]
    return f"<head>{base_tag}</head>{html}"


def _light_normalize_body(raw: str) -> str:
    """Light analogue of `normalizeExtractedContent` for merged paragraphs."""
    lines = raw.split("\n")
    cleaned: list[str] = []
    consec_link = 0
    for line in lines:
        trimmed = line.strip()
        if not trimmed:
            if cleaned and cleaned[-1] != "":
                cleaned.append("")
            consec_link = 0
            continue
        if LINK_ONLY_LINE_RE.match(trimmed):
            consec_link += 1
        else:
            consec_link = 0
        if consec_link >= 3:
            continue
        cleaned.append(trimmed)
    joined = "\n".join(cleaned)
    joined = re.sub(r"\n{3,}", "\n\n", joined).strip()
    return joined


def _extract_article_paragraphs_raw_fallback(
    soup: BeautifulSoup,
) -> Optional[tuple[str, int]]:
    """Port of `extractArticleParagraphRawFallback` selector / filter logic."""
    selectors = [
        "article p.gnt_ar_b_p",
        "article .gnt_ar_b_p",
        ".gnt_ar_b article p.gnt_ar_b_p",
        "article [itemprop='articleBody'] p",
        "article [data-module='ArticleBody'] p",
    ]
    nodes: list[Any] = []
    for sel in selectors:
        found = soup.select(sel)
        if len(found) >= 2:
            nodes = list(found)
            break

    if len(nodes) < 2:
        fallback_ps = []
        for p in soup.select("article p"):
            t = _normalize_text(p.get_text(" ", strip=True))
            wc = _count_words(t)
            if wc >= 12 and not LINK_ONLY_LINE_RE.match(t):
                fallback_ps.append(p)
        if len(fallback_ps) >= 2:
            nodes = fallback_ps

    if len(nodes) < 2:
        return None

    paragraphs: list[str] = []
    for p in nodes:
        t = _normalize_text(p.get_text(" ", strip=True))
        if t and _count_words(t) >= 8:
            paragraphs.append(t)

    if len(paragraphs) < 2:
        return None

    raw_block = "\n\n".join(paragraphs)
    content = _light_normalize_body(raw_block) or raw_block
    words = _count_words(content)
    if words < RAW_PARAGRAPH_FALLBACK_MIN_WORDS:
        return None
    return content, len(paragraphs)


def _guess_title(soup: BeautifulSoup, page_title: str) -> str:
    og = soup.find("meta", property="og:title")
    if og and og.get("content"):
        return str(og["content"]).strip()
    h1 = soup.find("h1")
    if h1:
        t = _normalize_text(h1.get_text(" ", strip=True))
        if t:
            return t
    return page_title.strip() or "Untitled"


def _guess_author(soup: BeautifulSoup) -> Optional[str]:
    for sel in (
        "[itemprop='author']",
        ".gnt_ar_by",
        'a[rel="author"]',
        ".byline",
    ):
        el = soup.select_one(sel)
        if el:
            t = _normalize_text(el.get_text(" ", strip=True))
            if t and len(t) < 200:
                return t
    meta = soup.find("meta", attrs={"name": re.compile(r"author", re.I)})
    if meta and meta.get("content"):
        return str(meta["content"]).strip()
    return None


def _guess_published(soup: BeautifulSoup) -> Optional[str]:
    for prop in ("article:published_time", "og:published_time", "datePublished"):
        m = soup.find("meta", property=prop) or soup.find("meta", attrs={"name": prop})
        if m and m.get("content"):
            return str(m["content"]).strip()
    t = soup.find("time", datetime=True)
    if t and t.get("datetime"):
        return str(t["datetime"]).strip()
    return None


async def render_url(
    url: str,
    *,
    archive_id: str,
    html_storage_path: str,
    wait_until: str = "domcontentloaded",
    timeout_ms: int = 90_000,
    persona: BrowserPersona = "chrome_desktop",
    referer: Optional[str] = "https://www.google.com/",
    enable_jina_fallback: bool = True,
    jina_min_words: int = JINA_MIN_WORDS_FALLBACK,
    jina_api_key: Optional[str] = None,
) -> RenderArtifacts:
    """Render `url` with Playwright, inject `<base>`, extract article body.

    Default `wait_until="domcontentloaded"` because publisher pages (Gannett /
    Detroit News in particular) keep the network busy with analytics/ads, so
    Playwright's stricter `networkidle` (0 in-flight connections for 500ms)
    routinely never fires. The article body is server-side rendered, so DOM
    content load is sufficient; the soft `wait_for_selector` below catches
    cases where critical paragraphs hydrate slightly later.

    `persona` selects the UA + header set (`chrome_desktop` by default;
    `googlebot` is opt-in for first-click-free unlocks). `referer` defaults to
    `https://www.google.com/` since that's the most common "real arrival"
    signal — pass `None` to drop it.

    When `enable_jina_fallback=True` (default) and the Playwright extraction
    looks truncated (no article paragraphs, or word count below
    `jina_min_words`), the URL is re-fetched through Jina Reader. Jina runs
    its own headless extraction and frequently serves cached copies, so it
    sometimes returns the full article when the publisher SSR'd a teaser.
    The Jina result only replaces `text_content` / `word_count` / description
    when it is substantively better — the rendered HTML is never replaced.

    Returns the in-memory artifacts (HTML string + ArchiveContent dict).
    """
    raw_html: str
    window_title: str

    user_agent, extra_headers, locale = _persona_headers(persona, referer)

    async with async_playwright() as p:
        browser = await p.chromium.launch(headless=True)
        try:
            context = await browser.new_context(
                user_agent=user_agent,
                locale=locale,
                viewport={"width": 1280, "height": 720},
                extra_http_headers=extra_headers,
            )
            page = await context.new_page()
            logger.info(
                "Render start: url=%s persona=%s referer=%s",
                url,
                persona,
                referer or "-",
            )
            await page.goto(url, wait_until=wait_until, timeout=timeout_ms)
            # Soft waits — capture HTML even if neither resolves.
            #  1. Wait for any `article` element (covers most SSR sites).
            #  2. Wait for Gannett body copy if it appears later.
            for selector, sel_timeout in (
                ("article", 8_000),
                ("article p.gnt_ar_b_p", 8_000),
            ):
                try:
                    await page.wait_for_selector(selector, timeout=sel_timeout)
                except Exception:
                    pass
            raw_html = await page.content()
            window_title = await page.title()
        finally:
            await browser.close()

    html_with_base = inject_base_tag(raw_html, url)

    soup = BeautifulSoup(html_with_base, "lxml")
    title = _guess_title(soup, window_title)
    extracted = _extract_article_paragraphs_raw_fallback(soup)

    if extracted:
        text_content, paragraph_hits = extracted
        extraction_mode = "dom-raw-article-paragraphs"
        diagnostics: Dict[str, Any] = {"paragraphHits": paragraph_hits}
    else:
        text_content = PLACEHOLDER_TEXT
        extraction_mode = "html-only"
        diagnostics = {"paragraphHits": 0}

    word_count = _count_words(text_content)

    # Jina Reader fallback for paywall teasers / failed extractions. Only
    # trigger when our own extraction was empty (`html-only`) or short
    # enough that publisher truncation is the most likely explanation.
    fallback_triggered = enable_jina_fallback and (
        extraction_mode == "html-only" or word_count < jina_min_words
    )
    diagnostics["jinaAttempted"] = fallback_triggered
    if fallback_triggered:
        jina_result = await fetch_jina_reader(
            url, timeout_s=JINA_TIMEOUT_S, api_key=jina_api_key
        )
        diagnostics["jinaSucceeded"] = jina_result is not None
        if jina_result is not None:
            diagnostics["jinaWordCount"] = jina_result.word_count
            usable = (
                jina_result.word_count >= JINA_MIN_WORDS_USABLE
                and jina_result.word_count
                >= max(1, int(word_count * JINA_IMPROVEMENT_RATIO))
            )
            diagnostics["jinaUsed"] = usable
            if usable:
                logger.info(
                    "Jina fallback accepted for %s: words %d → %d (was %s)",
                    url,
                    word_count,
                    jina_result.word_count,
                    extraction_mode,
                )
                text_content = jina_result.text
                word_count = jina_result.word_count
                extraction_mode = "jina-fallback"
            else:
                logger.info(
                    "Jina fallback rejected for %s: words %d (current %d, "
                    "needed ≥%d and ≥%.1fx)",
                    url,
                    jina_result.word_count,
                    word_count,
                    JINA_MIN_WORDS_USABLE,
                    JINA_IMPROVEMENT_RATIO,
                )
        else:
            diagnostics["jinaUsed"] = False

    description = (text_content[:200] + "...") if len(text_content) > 200 else text_content

    metadata: Dict[str, Any] = {
        "author": _guess_author(soup),
        "publishedDate": _guess_published(soup),
        "wordCount": word_count,
        "description": description,
    }
    metadata = {k: v for k, v in metadata.items() if v is not None}

    archive_content: Dict[str, Any] = {
        "originalUrl": url,
        "archivedAt": datetime.now(timezone.utc).isoformat().replace("+00:00", "Z"),
        "title": title,
        "textContent": text_content,
        "htmlStoragePath": html_storage_path,
        "metadata": metadata,
    }

    diagnostics.update(
        {
            "htmlBytes": len(html_with_base),
            "extractionMode": extraction_mode,
            "wordCount": word_count,
            "archiveId": archive_id,
        }
    )
    logger.info(
        "Rendered %s: htmlBytes=%d wordCount=%d mode=%s",
        url,
        len(html_with_base),
        word_count,
        extraction_mode,
    )

    return RenderArtifacts(
        html=html_with_base,
        archive_content=archive_content,
        title=title,
        text_content=text_content,
        word_count=word_count,
        extraction_mode=extraction_mode,
        diagnostics=diagnostics,
    )
