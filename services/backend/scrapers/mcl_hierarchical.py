"""
Michigan Compiled Laws (MCL) scraper using hierarchical table navigation.

Flow:
Chapter -> Statute -> (optional Division) -> Section -> Section leaf page

By default this scraper processes the first 2 chapters but the traversal logic
works for all chapters that follow the same table structure.
"""

import argparse
import asyncio
import hashlib
import logging
import os
import re
from datetime import datetime
from typing import Any, Dict, List, Optional, Set
from urllib.parse import urljoin

from dotenv import load_dotenv
from playwright.async_api import Page, async_playwright
from pymongo import MongoClient

load_dotenv()

logger = logging.getLogger(__name__)


class MCLScraperHierarchical:
    """Scrape MCL by traversing statute/division/section tables."""

    def __init__(
        self,
        max_chapters: int = 2,
        headless: bool = True,
        chapter_filter: Optional[Set[int]] = None,
    ):
        self.base_url = "https://www.legislature.mi.gov"
        self.chapter_index_url = f"{self.base_url}/Laws/ChapterIndex"
        self.max_chapters = max_chapters
        self.headless = headless
        self.chapter_filter = chapter_filter
        self.run_id = datetime.utcnow().strftime("%Y%m%d_%H%M%S")

        # MongoDB for incremental persistence (crash-safe)
        mongo_conn = os.getenv("MONGO_CONN")
        mongo_db = os.getenv("MONGO_DB_NAME", "mackinac")
        if not mongo_conn:
            raise ValueError("Missing MONGO_CONN environment variable.")
        self.mongo_client: Optional[MongoClient] = MongoClient(mongo_conn)
        self.mongo_collection = self.mongo_client[mongo_db]["raw_scrapped_data"]
        logger.info("MongoDB connected: db=%s collection=raw_scrapped_data", mongo_db)

        self.seen_table_urls: set[str] = set()
        self.seen_section_urls: set[str] = set()
        self.stats = {
            "start_time": datetime.now(),
            "chapters_processed": 0,
            "statutes_processed": 0,
            "divisions_processed": 0,
            "sections_listed": 0,
            "section_pages_scraped": 0,
            "failed_pages": 0,
            "mongo_saved_records": 0,
        }

    async def scrape(self) -> None:
        logger.info("Starting hierarchical MCL scraper")
        async with async_playwright() as p:
            browser = await p.chromium.launch(headless=self.headless)
            page = await browser.new_page()
            try:
                chapters = await self._get_chapter_links(page)
                if self.chapter_filter:
                    chapters = [c for c in chapters if c["chapter"] in self.chapter_filter]
                if self.max_chapters > 0:
                    chapters = chapters[: self.max_chapters]
                logger.info(
                    "Selected chapters: count=%s chapters=%s",
                    len(chapters),
                    [c["chapter"] for c in chapters],
                )

                for chapter in chapters:
                    await self._process_chapter(page, chapter)

                await self._log_stats()
            finally:
                await page.close()
                await browser.close()
                if self.mongo_client:
                    self.mongo_client.close()

    async def _get_chapter_links(self, page: Page) -> List[Dict[str, Any]]:
        await self._goto(page, self.chapter_index_url)

        links = page.locator("table tbody tr td:first-child a")
        count = await links.count()
        chapters: List[Dict[str, Any]] = []

        for idx in range(count):
            text = (await links.nth(idx).inner_text()).strip()
            href = await links.nth(idx).get_attribute("href")
            match = re.fullmatch(r"Chapter\s+(\d+)", text)
            if not match or not href:
                continue

            chapter_num = int(match.group(1))
            chapters.append(
                {
                    "chapter": chapter_num,
                    "label": text,
                    "url": self._absolute_url(href),
                }
            )

        chapters.sort(key=lambda item: item["chapter"])
        return chapters

    async def _process_chapter(self, page: Page, chapter: Dict[str, Any]) -> None:
        chapter_num = chapter["chapter"]
        chapter_url = chapter["url"]
        logger.info("Processing chapter %s url=%s", chapter_num, chapter_url)

        if chapter_url in self.seen_table_urls:
            return
        self.seen_table_urls.add(chapter_url)

        await self._goto(page, chapter_url)
        rows = await self._read_table_rows(page)
        statute_rows = [row for row in rows if row["type"].lower() == "statute" and row["url"]]
        if not statute_rows:
            logger.warning("No statutes found in chapter %s url=%s", chapter_num, chapter_url)
            return

        for statute in statute_rows:
            await self._process_statute(page, chapter_num, statute)

        self.stats["chapters_processed"] += 1

    async def _process_statute(self, page: Page, chapter_num: int, statute_row: Dict[str, Any]) -> None:
        statute_url = statute_row["url"]
        if not statute_url:
            return
        if statute_url in self.seen_table_urls:
            return
        self.seen_table_urls.add(statute_url)

        self.stats["statutes_processed"] += 1
        await self._goto(page, statute_url)
        rows = await self._read_table_rows(page)
        if not rows:
            return

        for row in rows:
            if not row["url"]:
                continue
            await self._process_nested_row(
                page=page,
                chapter_num=chapter_num,
                statute_row=statute_row,
                row=row,
                parent_row=None,
            )

    async def _process_division(
        self,
        page: Page,
        chapter_num: int,
        statute_row: Dict[str, Any],
        division_row: Dict[str, Any],
    ) -> None:
        # Backward-compatible wrapper around generic recursive traversal.
        await self._process_nested_row(
            page=page,
            chapter_num=chapter_num,
            statute_row=statute_row,
            row=division_row,
            parent_row=None,
        )

    async def _process_nested_row(
        self,
        page: Page,
        chapter_num: int,
        statute_row: Dict[str, Any],
        row: Dict[str, Any],
        parent_row: Optional[Dict[str, Any]],
    ) -> None:
        row_url = row["url"]
        if not row_url:
            return
        if row_url in self.seen_table_urls or row_url in self.seen_section_urls:
            return

        await self._goto(page, row_url)
        child_rows = await self._read_table_rows(page)

        if child_rows:
            self.seen_table_urls.add(row_url)
            if row["type"].lower() == "division":
                self.stats["divisions_processed"] += 1

            for child in child_rows:
                if not child["url"]:
                    continue
                await self._process_nested_row(
                    page=page,
                    chapter_num=chapter_num,
                    statute_row=statute_row,
                    row=child,
                    parent_row=row,
                )
            return

        await self._scrape_loaded_leaf(
            page=page,
            chapter_num=chapter_num,
            statute_row=statute_row,
            parent_row=parent_row,
            leaf_row=row,
        )

    async def _scrape_loaded_leaf(
        self,
        page: Page,
        chapter_num: int,
        statute_row: Dict[str, Any],
        parent_row: Optional[Dict[str, Any]],
        leaf_row: Dict[str, Any],
    ) -> None:
        leaf_url = leaf_row["url"]
        if not leaf_url:
            return
        if leaf_url in self.seen_section_urls:
            return
        self.seen_section_urls.add(leaf_url)
        self.stats["sections_listed"] += 1

        leaf_content = await self._extract_leaf_content(page)
        text_content = leaf_content["text_content"]
        html_content = leaf_content["html_content"]
        if not text_content:
            logger.warning("Empty section content url=%s", leaf_url)
            return

        section_number = self._extract_section_number(leaf_row["document"])
        title = self._extract_title(text_content, leaf_row["description"], leaf_row["document"])
        content_hash = hashlib.sha256(text_content.encode("utf-8")).hexdigest()

        record = {
            "section_number": section_number,
            "chapter": str(chapter_num),
            "title": title,
            "content": text_content,
            "text_content": text_content,
            "html_content": html_content,
            "source_url": leaf_url,
            "scraped_at": datetime.now().isoformat(),
            "content_hash": content_hash,
            "character_count": len(text_content),
            "classification": self._classify_section_type(text_content),
            "act_info": {
                "act_document": statute_row["document"],
                "act_type": statute_row["type"],
                "act_description": statute_row["description"],
                "act_url": statute_row["url"],
            },
            "division_info": {
                "division_document": parent_row["document"] if parent_row else None,
                "division_description": parent_row["description"] if parent_row else None,
                "division_url": parent_row["url"] if parent_row else None,
            },
            "table_row": {
                "document": leaf_row["document"],
                "type": leaf_row["type"],
                "description": leaf_row["description"],
            },
        }

        self._save_to_mongo(record)
        self.stats["section_pages_scraped"] += 1
        if self.stats["section_pages_scraped"] % 25 == 0:
            logger.info("Scraped section pages=%s", self.stats["section_pages_scraped"])

    async def _scrape_section_leaf(
        self,
        page: Page,
        chapter_num: int,
        statute_row: Dict[str, Any],
        division_row: Optional[Dict[str, Any]],
        section_row: Dict[str, Any],
    ) -> None:
        section_url = section_row["url"]
        if not section_url:
            return
        if section_url in self.seen_section_urls:
            return
        self.seen_section_urls.add(section_url)

        self.stats["sections_listed"] += 1
        await self._goto(page, section_url)

        leaf_content = await self._extract_leaf_content(page)
        text_content = leaf_content["text_content"]
        html_content = leaf_content["html_content"]
        if not text_content:
            logger.warning("Empty section content url=%s", section_url)
            return

        section_number = self._extract_section_number(section_row["document"])
        title = self._extract_title(text_content, section_row["description"], section_row["document"])
        content_hash = hashlib.sha256(text_content.encode("utf-8")).hexdigest()

        record = {
            "section_number": section_number,
            "chapter": str(chapter_num),
            "title": title,
            "content": text_content,
            "text_content": text_content,
            "html_content": html_content,
            "source_url": section_url,
            "scraped_at": datetime.now().isoformat(),
            "content_hash": content_hash,
            "character_count": len(text_content),
            "classification": self._classify_section_type(text_content),
            "act_info": {
                "act_document": statute_row["document"],
                "act_type": statute_row["type"],
                "act_description": statute_row["description"],
                "act_url": statute_row["url"],
            },
            "division_info": {
                "division_document": division_row["document"] if division_row else None,
                "division_description": division_row["description"] if division_row else None,
                "division_url": division_row["url"] if division_row else None,
            },
            "table_row": {
                "document": section_row["document"],
                "type": section_row["type"],
                "description": section_row["description"],
            },
        }

        self._save_to_mongo(record)
        self.stats["section_pages_scraped"] += 1
        if self.stats["section_pages_scraped"] % 25 == 0:
            logger.info("Scraped section pages=%s", self.stats["section_pages_scraped"])

    async def _read_table_rows(self, page: Page) -> List[Dict[str, Any]]:
        if await page.locator("table tbody tr").count() == 0:
            return []

        rows = page.locator("table tbody tr")
        row_count = await rows.count()
        results: List[Dict[str, Any]] = []

        for idx in range(row_count):
            row = rows.nth(idx)
            cells = row.locator("td")
            if await cells.count() < 3:
                continue

            document = (await cells.nth(0).inner_text()).strip()
            row_type = (await cells.nth(1).inner_text()).strip()
            description = (await cells.nth(2).inner_text()).strip()

            link_el = cells.nth(0).locator("a").first
            href = await link_el.get_attribute("href") if await link_el.count() > 0 else None
            url = self._absolute_url(href) if href else None

            results.append(
                {
                    "document": self._normalize_whitespace(document),
                    "type": self._normalize_whitespace(row_type),
                    "description": self._normalize_whitespace(description),
                    "url": url,
                }
            )

        return results

    async def _extract_leaf_content(self, page: Page) -> Dict[str, str]:
        section_wrappers = page.locator("div.sectionWrapper")
        wrapper_count = await section_wrappers.count()
        if wrapper_count > 0:
            html_parts: List[str] = []
            text_parts: List[str] = []
            for idx in range(wrapper_count):
                wrapper = section_wrappers.nth(idx)
                html_parts.append(await wrapper.inner_html())
                text = self._normalize_whitespace(await wrapper.inner_text())
                if text:
                    text_parts.append(text)

            combined_text = self._normalize_whitespace(" ".join(text_parts))
            if len(combined_text) > 20:
                return {
                    "text_content": combined_text,
                    "html_content": "\n".join(html_parts),
                }

        candidates = ["main", ".container", "body"]
        for selector in candidates:
            locator = page.locator(selector)
            if await locator.count() == 0:
                continue
            text = await locator.first.inner_text()
            text = self._normalize_whitespace(text)
            html = await locator.first.inner_html()
            if len(text) > 100:
                return {
                    "text_content": text,
                    "html_content": html,
                }
        return {
            "text_content": "",
            "html_content": "",
        }

    def _extract_title(self, content: str, fallback_description: str, fallback_document: str) -> str:
        lines = [line.strip() for line in content.split("  ") if line.strip()]
        for line in lines[:8]:
            # Skip common header/navigation labels.
            if line.lower().startswith("mcl -"):
                continue
            if line.lower().startswith("download section"):
                continue
            if line.lower().startswith("chapter "):
                continue
            if len(line) > 8:
                return line[:220]
        return fallback_description or fallback_document

    def _extract_section_number(self, document_label: str) -> str:
        patterns = [
            r"Section\s+(\d+\.\d+)",
            r"Article\s+([IVXLC]+)\s+§\s*(\d+)",
            r"§\s*(\d+)",
            r"(\d+\.\d+)",
        ]
        for pattern in patterns:
            match = re.search(pattern, document_label, flags=re.IGNORECASE)
            if not match:
                continue
            if len(match.groups()) > 1:
                return " ".join(group for group in match.groups() if group)
            return match.group(1)
        return document_label

    def _classify_section_type(self, content: str) -> str:
        lower = content.lower()
        if any(word in lower for word in ["definition", "defined", "means"]):
            return "definition"
        if any(word in lower for word in ["penalty", "punish", "fine", "imprisonment"]):
            return "penalty"
        if any(word in lower for word in ["prohibited", "shall not", "unlawful"]):
            return "prohibition"
        if any(word in lower for word in ["procedure", "process", "shall file"]):
            return "procedural"
        return "general"

    async def _goto(self, page: Page, url: str, retries: int = 3) -> None:
        last_error: Optional[Exception] = None
        for _ in range(retries):
            try:
                await page.goto(url, wait_until="domcontentloaded", timeout=30000)
                await page.wait_for_timeout(250)
                return
            except Exception as exc:  # noqa: BLE001
                last_error = exc
                await asyncio.sleep(0.8)

        self.stats["failed_pages"] += 1
        raise RuntimeError(f"Failed to load URL after {retries} retries: {url}") from last_error

    async def _log_stats(self) -> None:
        duration = datetime.now() - self.stats["start_time"]
        logger.info(
            "Scrape complete duration=%s chapters=%s statutes=%s divisions=%s listed=%s scraped=%s failed=%s mongo_saved=%s run_id=%s",
            str(duration),
            self.stats["chapters_processed"],
            self.stats["statutes_processed"],
            self.stats["divisions_processed"],
            self.stats["sections_listed"],
            self.stats["section_pages_scraped"],
            self.stats["failed_pages"],
            self.stats["mongo_saved_records"],
            self.run_id,
        )

    def _save_to_mongo(self, record: Dict[str, Any]) -> None:
        if self.mongo_collection is None:
            return
        try:
            mongo_record = {
                "run_id": self.run_id,
                "source": "michigan_compiled_laws",
                "mongo_saved_at": datetime.utcnow(),
                **record,
            }
            self.mongo_collection.insert_one(mongo_record)
            self.stats["mongo_saved_records"] += 1
        except Exception as exc:  # noqa: BLE001
            logger.warning(
                "Failed to save to MongoDB section=%s err=%s",
                record.get("section_number"),
                exc,
            )

    def _absolute_url(self, href: str) -> str:
        return urljoin(self.base_url, href)

    def _normalize_whitespace(self, text: str) -> str:
        return re.sub(r"\s+", " ", text).strip()


def _parse_chapter_filter(chapters_arg: Optional[str]) -> Optional[Set[int]]:
    if not chapters_arg:
        return None
    values = set()
    for part in chapters_arg.split(","):
        part = part.strip()
        if not part:
            continue
        values.add(int(part))
    return values


async def main(max_chapters: int, headless: bool, chapters: Optional[str]) -> None:
    chapter_filter = _parse_chapter_filter(chapters)
    scraper = MCLScraperHierarchical(
        max_chapters=max_chapters,
        headless=headless,
        chapter_filter=chapter_filter,
    )
    await scraper.scrape()


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Hierarchical MCL scraper")
    parser.add_argument(
        "--max-chapters",
        type=int,
        default=2,
        help="Number of chapters to process (default: 2, use 0 for all)",
    )
    parser.add_argument(
        "--headless",
        action=argparse.BooleanOptionalAction,
        default=True,
        help="Run browser in headless mode (default: true). Use --no-headless to show browser.",
    )
    parser.add_argument(
        "--chapters",
        type=str,
        default=None,
        help="Comma-separated chapter numbers to scrape (example: 2 or 1,2,5)",
    )
    args = parser.parse_args()

    import logging

    logging.basicConfig(level=logging.INFO)
    asyncio.run(
        main(
            max_chapters=args.max_chapters,
            headless=args.headless,
            chapters=args.chapters,
        )
    )
