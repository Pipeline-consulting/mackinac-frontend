from bs4 import BeautifulSoup
import re


def remove_embedded_fonts(html_content: str) -> str:
    """Remove embedded base64 font definitions and related styles from HTML."""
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
        if "data:" in tag["style"]:
            del tag["style"]

    return str(soup)


def clean_pdf_html(html_content: str) -> str:
    """Clean HTML content extracted from PDF-derived pages."""
    if not html_content:
        return html_content

    cleaned = remove_embedded_fonts(html_content)

    # Strip leading/trailing whitespace-only content
    return cleaned.strip()
