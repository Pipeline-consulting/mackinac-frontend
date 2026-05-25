from bs4 import BeautifulSoup
import re
from typing import Any

_INDEXING_BOILERPLATE_PATTERNS = [
    re.compile(r"^page\s+\d+$", re.IGNORECASE),
    re.compile(r"^courtesy of\b", re.IGNORECASE),
]


def remove_embedded_fonts(html_content: Any) -> Any:
    """Remove embedded base64 font definitions and related styles from HTML."""
    if isinstance(html_content, bytes):
        html_content = html_content.decode("utf-8", errors="ignore")

    # Some records may carry non-string payloads in html_content.
    # Skip HTML parsing in those cases instead of failing.
    if not isinstance(html_content, str):
        return html_content

    soup = BeautifulSoup(html_content, "html.parser")

    # Remove ALL base64 font sources
    for style in soup.find_all("style"):
        if not style.string:
            continue

        css = style.string

        # remove any src:url(data:....)
        css = re.sub(
            r'src\s*:\s*url\(["\']?data:[^;]+;base64,[^)]+["\']?\)\s*;',
            "",
            css,
            flags=re.IGNORECASE | re.DOTALL,
        )

        # remove entire @font-face blocks
        css = re.sub(
            r"@font-face\s*{[^}]*}", "", css, flags=re.IGNORECASE | re.DOTALL
        )

        style.string.replace_with(css)

    # ALSO remove inline styles containing base64 fonts
    for tag in soup.find_all(style=True):
        style_value = tag.get("style", "")
        if isinstance(style_value, str) and "data:" in style_value:
            del tag["style"]

    return str(soup)


def clean_pdf_html(html_content: Any) -> Any:
    """Clean HTML content extracted from PDF-derived pages."""
    if not html_content:
        return html_content

    cleaned = remove_embedded_fonts(html_content)

    # Strip leading/trailing whitespace-only content
    if isinstance(cleaned, str):
        return cleaned.strip()

    return cleaned


def clean_text_for_indexing(text_content: Any) -> str:
    """Normalize extracted OCR/PDF text into clean plain text for vector indexing."""
    if text_content is None:
        return ""

    if isinstance(text_content, bytes):
        text_content = text_content.decode("utf-8", errors="ignore")

    if not isinstance(text_content, str):
        text_content = str(text_content)

    cleaned = text_content.replace("\xa0", " ")
    cleaned = cleaned.replace("\r\n", "\n").replace("\r", "\n")

    # Some pipelines serialize content with wrapper quote + trailing semicolon.
    cleaned = cleaned.strip()
    if len(cleaned) >= 2 and cleaned[0] == cleaned[-1] and cleaned[0] in {"'", '"'}:
        cleaned = cleaned[1:-1]
    cleaned = cleaned.rstrip(" ;")

    normalized_lines = []
    for raw_line in cleaned.split("\n"):
        line = re.sub(r"\s+", " ", raw_line).strip()
        if not line:
            continue

        if any(pattern.match(line) for pattern in _INDEXING_BOILERPLATE_PATTERNS):
            continue

        normalized_lines.append(line)

    cleaned = " ".join(normalized_lines)
    cleaned = re.sub(r"\s+", " ", cleaned).strip()

    # Remove spacing artifacts before punctuation.
    cleaned = re.sub(r"\s+([,.;:!?])", r"\1", cleaned)
    return cleaned
