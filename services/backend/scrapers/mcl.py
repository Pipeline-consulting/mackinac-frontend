"""
Michigan Compiled Laws (MCL) Scraper - HYBRID VERSION

Phase 1: Extract metadata from chapter navigation pages (status, act info, etc.)
Phase 2: Download content efficiently using HTML download feature  
Phase 3: Combine metadata + content for complete legal data
"""

import asyncio
import re
import hashlib
from datetime import datetime
from typing import Dict, List, Optional, Any, Tuple
from urllib.parse import urljoin

import httpx
from bs4 import BeautifulSoup
from playwright.async_api import async_playwright, Page, Browser
import structlog
from pymongo import MongoClient
import os
from dotenv import load_dotenv

logger = structlog.get_logger()
load_dotenv()

class MCLScraperHybrid:
    """Hybrid MCL scraper with metadata + content extraction"""
    
    def __init__(self):
        self.base_url = "https://www.legislature.mi.gov"
        self.chapter_index_url = f"{self.base_url}/Laws/ChapterIndex"
        self.download_url_pattern = f"{self.base_url}/Home/RenderDoc?objectName=mcl-chap"
        
        # Metadata storage
        self.act_metadata = {}  # act_id -> metadata
        self.section_metadata = {}  # section_number -> metadata

        self.run_id = datetime.utcnow().strftime("%Y%m%d_%H%M%S")
        mongo_conn = os.getenv("MONGO_CONN")
        mongo_db_name = os.getenv("MONGO_DB_NAME", "mackinac")
        if not mongo_conn:
            raise ValueError("Missing MONGO_CONN environment variable.")
        self.mongo_client = MongoClient(mongo_conn)
        self.mongo_db = self.mongo_client[mongo_db_name]
        self.raw_collection = self.mongo_db["raw_scrapped_data"]
        self.mongo_inserted_docs = 0
        self.mongo_inserted_sections = 0
        
        # Statistics tracking
        self.stats = {
            "start_time": datetime.now(),
            "chapters_processed": 0,
            "acts_discovered": 0,
            "sections_extracted": 0,
            "chapters_with_content": 0,
            "total_content_length": 0,
            "repealed_acts": 0,
            "active_acts": 0
        }
    
    async def scrape_all_chapters(self):
        """Main scraping method using hybrid approach"""
        logger.info("🚀 Starting HYBRID MCL scraping (Metadata + Content)...")
        
        async with async_playwright() as p:
            browser = await p.chromium.launch(headless=True)
            
            try:
                # PHASE 1: Extract metadata from chapter navigation pages
                logger.info("📋 PHASE 1: Extracting metadata from chapter pages...")
                chapter_numbers = await self._extract_all_metadata(browser)
                logger.info(f"✅ Metadata extraction complete: {len(self.act_metadata)} acts, {self.stats['repealed_acts']} repealed")
                
                # PHASE 2: Download content efficiently
                logger.info("📥 PHASE 2: Downloading chapter content...")
                
                async with httpx.AsyncClient(timeout=30.0) as http_client:
                    for chapter_num in chapter_numbers:
                        try:
                            sections = await self._download_and_parse_chapter_with_metadata(
                                http_client, chapter_num
                            )
                            
                            self.stats["chapters_processed"] += 1
                            if sections:
                                self.stats["chapters_with_content"] += 1
                                self._save_chapter_to_mongodb(chapter_num, sections)
                            
                            # Progress logging every 10 chapters
                            if self.stats["chapters_processed"] % 10 == 0:
                                logger.info(
                                    f"📈 Progress: {self.stats['chapters_processed']}/{len(chapter_numbers)} chapters, "
                                    f"{self.stats['sections_extracted']} sections extracted"
                                )
                                
                        except Exception as e:
                            logger.error(f"❌ Failed to process chapter {chapter_num}: {e}")
                            continue
                
                logger.info("💾 PHASE 3: MongoDB persistence complete.")
                await self._log_final_stats()
                
            finally:
                await browser.close()
                self.mongo_client.close()
    
    async def _extract_all_metadata(self, browser: Browser) -> List[int]:
        """Phase 1: Extract metadata from all chapter navigation pages"""
        logger.info("🔍 Discovering chapters and extracting metadata...")
        
        # First get all chapter numbers
        page = await browser.new_page()
        try:
            await page.goto(self.chapter_index_url)
            await page.wait_for_load_state("networkidle")
            
            # Scroll to ensure all content loads
            await page.evaluate("() => window.scrollTo(0, document.body.scrollHeight)")
            await page.wait_for_timeout(2000)
            
            # Extract all chapter numbers and their URLs
            chapter_links = await page.locator('table tbody tr td:first-child a').all()
            
            chapter_info = []
            for link in chapter_links:
                href = await link.get_attribute('href')
                text = await link.inner_text()
                
                if href and text.startswith("Chapter "):
                    chapter_part = text.replace("Chapter ", "").strip()
                    
                    # Handle ranges like "Chapters 61-75"
                    if "-" in chapter_part and "Chapters " in text:
                        start, end = map(int, chapter_part.split("-"))
                        for chapter_num in range(start, end + 1):
                            chapter_info.append({
                                "number": chapter_num,
                                "url": urljoin(self.base_url, href)
                            })
                    else:
                        # Single chapter
                        try:
                            chapter_num = int(chapter_part)
                            chapter_info.append({
                                "number": chapter_num,
                                "url": urljoin(self.base_url, href)
                            })
                        except ValueError:
                            continue
            
        finally:
            await page.close()
        
        # Now extract metadata from each chapter page
        unique_chapters = {}
        for info in chapter_info:
            unique_chapters[info["number"]] = info["url"]
        
        logger.info(f"📊 Found {len(unique_chapters)} unique chapters to extract metadata from")
        
        for i, (chapter_num, chapter_url) in enumerate(unique_chapters.items()):
            try:
                await self._extract_chapter_metadata(browser, chapter_num, chapter_url)
                
                # Progress logging every 25 chapters
                if (i + 1) % 25 == 0:
                    logger.info(f"📋 Metadata progress: {i+1}/{len(unique_chapters)} chapters, {len(self.act_metadata)} acts")
                    
            except Exception as e:
                logger.error(f"❌ Failed to extract metadata for Chapter {chapter_num}: {e}")
                continue
        
        return sorted(unique_chapters.keys())
    
    async def _extract_chapter_metadata(self, browser: Browser, chapter_num: int, chapter_url: str):
        """Extract metadata from a single chapter navigation page"""
        page = await browser.new_page()
        try:
            await page.goto(chapter_url)
            await page.wait_for_load_state("networkidle")
            
            # Find the table with act information
            table_rows = await page.locator('table tbody tr').all()
            
            for row in table_rows:
                try:
                    cells = await row.locator('td').all()
                    if len(cells) >= 3:  # Document, Type, Description columns
                        
                        # Extract document/act information
                        doc_cell = cells[0]
                        doc_link = doc_cell.locator('a').first
                        doc_text = await doc_link.inner_text() if await doc_link.count() > 0 else await doc_cell.inner_text()
                        doc_href = await doc_link.get_attribute('href') if await doc_link.count() > 0 else None
                        
                        # Extract type
                        type_text = await cells[1].inner_text()
                        
                        # Extract description (includes status and section ranges)
                        desc_text = await cells[2].inner_text()
                        
                        # Parse metadata
                        metadata = self._parse_act_metadata(
                            chapter_num, doc_text, type_text, desc_text, doc_href
                        )
                        
                        if metadata:
                            act_id = metadata["act_id"]
                            self.act_metadata[act_id] = metadata
                            self.stats["acts_discovered"] += 1
                            
                            if metadata["status"] == "REPEALED":
                                self.stats["repealed_acts"] += 1
                            else:
                                self.stats["active_acts"] += 1
                            
                            # Map sections to this act's metadata
                            self._map_sections_to_act(metadata)
                
                except Exception as e:
                    logger.warning(f"⚠️ Failed to parse row in Chapter {chapter_num}: {e}")
                    continue
                    
        finally:
            await page.close()
    
    def _parse_act_metadata(
        self, 
        chapter_num: int, 
        doc_text: str, 
        type_text: str, 
        desc_text: str, 
        doc_href: Optional[str]
    ) -> Optional[Dict[str, Any]]:
        """Parse metadata from table row"""
        
        # Determine if repealed
        is_repealed = "Repealed" in desc_text
        status = "REPEALED" if is_repealed else "ACTIVE"
        
        # Clean description (remove "Repealed-" prefix)
        clean_description = desc_text.replace("Repealed-", "").strip()
        
        # Extract section range from description
        section_range_match = re.search(r'\((\d+\.\d+(?:\s*-\s*\d+\.\d+)?)\)', clean_description)
        section_range = section_range_match.group(1) if section_range_match else None
        
        # Clean description further (remove section range)
        if section_range_match:
            clean_description = clean_description.replace(section_range_match.group(0), "").strip()
        
        # Create act ID
        act_id = f"chap{chapter_num}_{doc_text.replace(' ', '_').replace('(', '').replace(')', '')}"
        
        # Extract section numbers if range is available
        section_numbers = []
        if section_range:
            section_numbers = self._parse_section_range(section_range)
        
        metadata = {
            "act_id": act_id,
            "chapter": chapter_num,
            "document": doc_text,
            "type": type_text.strip(),
            "status": status,
            "description": clean_description,
            "section_range": section_range,
            "section_numbers": section_numbers,
            "document_url": urljoin(self.base_url, doc_href) if doc_href else None,
            "extracted_at": datetime.now().isoformat()
        }
        
        return metadata
    
    def _parse_section_range(self, section_range: str) -> List[str]:
        """Parse section range like '830.1 - 830.5' or '830.1-830.5' into list of section numbers"""
        section_numbers = []
        
        # Handle both formats: "10.31 - 10.33" (with spaces) and "10.31-10.33" (without spaces)
        if " - " in section_range or "-" in section_range:
            # Try with spaces first, then without
            if " - " in section_range:
                start_str, end_str = section_range.split(" - ")
            else:
                # Handle "10.31-10.33" format (without spaces)
                # Use regex to be safe and avoid issues with multiple dashes
                match = re.match(r'^(\d+\.\d+)-(\d+\.\d+)$', section_range)
                if match:
                    start_str, end_str = match.group(1), match.group(2)
                else:
                    # Can't parse as range, return as-is
                    return [section_range.strip()]
            
            try:
                start_parts = start_str.strip().split(".")
                end_parts = end_str.strip().split(".")
                
                if len(start_parts) == 2 and len(end_parts) == 2:
                    chapter_num = int(start_parts[0])
                    start_section = int(start_parts[1])
                    end_section = int(end_parts[1])
                    
                    # Generate all sections in range
                    for i in range(start_section, end_section + 1):
                        section_numbers.append(f"{chapter_num}.{i}")
                        
            except ValueError:
                # Fallback: just include the start and end
                section_numbers = [start_str.strip(), end_str.strip()]
        else:
            # Single section
            section_numbers = [section_range.strip()]
        
        return section_numbers
    
    def _map_sections_to_act(self, act_metadata: Dict[str, Any]):
        """Map individual sections to their act metadata"""
        for section_num in act_metadata["section_numbers"]:
            self.section_metadata[section_num] = {
                "act_id": act_metadata["act_id"],
                "act_document": act_metadata["document"],
                "act_type": act_metadata["type"],
                "act_status": act_metadata["status"],
                "act_description": act_metadata["description"],
                "chapter": act_metadata["chapter"]
            }
    
    async def _download_and_parse_chapter_with_metadata(
        self, 
        http_client: httpx.AsyncClient, 
        chapter_num: int
    ) -> List[Dict[str, Any]]:
        """Phase 2: Download content and enhance with metadata"""
        logger.info(f"📥 Processing Chapter {chapter_num} (with metadata enhancement)...")
        
        # Construct download URL
        download_url = f"{self.download_url_pattern}{chapter_num}"
        
        try:
            # Download the chapter HTML
            response = await http_client.get(download_url)
            response.raise_for_status()
            
            # Parse with BeautifulSoup
            soup = BeautifulSoup(response.text, 'html.parser')
            
            # Extract sections from the parsed HTML
            sections = self._extract_sections_with_metadata(soup, chapter_num)
            
            logger.info(f"✅ Chapter {chapter_num}: {len(sections)} sections extracted (with metadata)")
            return sections
            
        except Exception as e:
            logger.error(f"❌ Failed to download/parse Chapter {chapter_num}: {e}")
            return []
    
    def _extract_sections_with_metadata(
        self, 
        soup: BeautifulSoup, 
        chapter_num: int
    ) -> List[Dict[str, Any]]:
        """Extract sections and enhance with metadata"""
        sections = []
        
        # First, extract article information if it exists
        articles = self._extract_articles(soup, chapter_num)
        
        # Find all section elements - look in both headers and bold tags
        section_headers = soup.find_all(['h1', 'h2', 'h3', 'h4'], 
                                      string=re.compile(r'\d+\.\d+'))
        
        # Also look for sections in <b> tags (common format) - including ranges
        bold_sections = soup.find_all('b', string=re.compile(r'^\d+\.\d+(?:-\d+\.\d+)?\s+'))
        section_headers.extend(bold_sections)
        
        # Process each section from headers/bold tags
        for element in section_headers:
            try:
                section_data = self._parse_section_with_metadata(element, chapter_num, articles, soup)
                if section_data and self._is_valid_section(section_data):
                    sections.append(section_data)
                    self.stats["sections_extracted"] += 1
                    self.stats["total_content_length"] += len(section_data.get("content", ""))
                    
            except Exception as e:
                logger.warning(f"⚠️ Failed to parse section in Chapter {chapter_num}: {e}")
                continue
        
        # ALWAYS also check for plain text sections (not in bold)
        # These are sections like "10.21 Repealed..." that appear as plain text
        text_sections = self._extract_plain_text_sections(soup, chapter_num, articles)
        if text_sections:
            sections.extend(text_sections)
        
        # If still no sections found, try broader content search
        if not sections:
            sections = self._fallback_section_extraction_with_metadata(soup, chapter_num, articles)
        
        return sections
    
    def _extract_articles(self, soup: BeautifulSoup, chapter_num: int) -> List[Dict[str, Any]]:
        """Extract article information from HTML"""
        articles = []
        
        # Find all center tags
        center_tags = soup.find_all('center')
        
        # First pass: Find all enact text patterns dynamically
        enact_texts = []
        for i, center in enumerate(center_tags):
            center_text = center.get_text().strip()
            # Look for any enact-like text patterns
            if re.search(r'enact', center_text, re.IGNORECASE):
                enact_texts.append({
                    "text": center_text,
                    "index": i
                })
        
        # Find the most common enact text to use as default (if any)
        default_article_name = None
        if enact_texts:
            # Use the first enact text found as default
            default_article_name = enact_texts[0]["text"]
        
        # Find all articles - both with and without enact text
        for i, center in enumerate(center_tags):
            center_text = center.get_text().strip()
            
            # Check if it's an enact text pattern (dynamically detected)
            is_enact_text = re.search(r'enact', center_text, re.IGNORECASE)
            if is_enact_text:
                # The next center tag should be the article number
                if i + 1 < len(center_tags):
                    next_center = center_tags[i + 1]
                    next_text = next_center.get_text().strip()
                    
                    # Check if next center tag contains "Article X"
                    article_match = re.match(r'^Article\s+(\d+[A-Z]?)$', next_text, re.IGNORECASE)
                    if article_match:
                        article_number = article_match.group(1)
                        article_name = center_text
                        
                        # Only add if not already added
                        if not any(a["article_number"] == article_number for a in articles):
                            articles.append({
                                "article_number": article_number,
                                "article_name": article_name,
                                "enact_center_index": i,
                                "article_center_index": i + 1
                            })
            
            # Check for standalone "Article X" patterns (articles without enact text)
            article_match = re.match(r'^Article\s+(\d+[A-Z]?)$', center_text, re.IGNORECASE)
            if article_match:
                article_number = article_match.group(1)
                
                if not any(a["article_number"] == article_number for a in articles):
                    # Check if previous center tag was an enact text
                    article_name = None
                    has_enact_text = False
                    if i > 0:
                        prev_center = center_tags[i - 1]
                        prev_text = prev_center.get_text().strip()
                        if re.search(r'enact', prev_text, re.IGNORECASE):
                            article_name = prev_text
                            has_enact_text = True
                    
                    # If no enact text found, check for article title/name in surrounding elements
                    if not has_enact_text:
                        article_name = self._find_article_name(center, soup)
                        
                        # If still no name found, use default enact text if available
                        if not article_name and default_article_name:
                            article_name = default_article_name
                    
                    articles.append({
                        "article_number": article_number,
                        "article_name": article_name,  # Can be None if no name found
                        "enact_center_index": i - 1 if has_enact_text else None,
                        "article_center_index": i
                    })
        
        # Sort articles by article number (handle numeric and alphanumeric)
        def sort_key(art):
            num = art["article_number"]
            # Extract numeric part and letter part if any
            match = re.match(r'(\d+)([A-Z]?)', num, re.IGNORECASE)
            if match:
                return (int(match.group(1)), match.group(2).upper() if match.group(2) else '')
            return (0, num)
        
        articles.sort(key=sort_key)
        
        if articles:
            logger.info(f"📑 Chapter {chapter_num}: Found {len(articles)} articles")
            for article in articles:
                article_name_display = article['article_name'] if article['article_name'] else "(no name found)"
                logger.info(f"   Article {article['article_number']}: {article_name_display}")
        
        return articles
    
    def _find_article_name(self, article_center_element, soup: BeautifulSoup) -> Optional[str]:
        """Try to find article name/title from surrounding HTML elements"""
        # Check if there's a divisiontitle with content
        divisiontitle = article_center_element.find('divisiontitle')
        if divisiontitle:
            title_text = divisiontitle.get_text().strip()
            if title_text:
                return title_text
        
        # Check next sibling elements for potential article title
        next_elem = article_center_element.find_next_sibling()
        if next_elem:
            # Look for text in the next few elements
            for _ in range(3):  # Check up to 3 next siblings
                if next_elem:
                    text = next_elem.get_text().strip()
                    # Skip if it looks like a section number or is too short
                    if text and len(text) > 10 and not re.match(r'^\d+\.\d+', text):
                        # Check if it's not just whitespace or common HTML noise
                        if not re.match(r'^[\s<br/>]*$', text):
                            return text
                    next_elem = next_elem.find_next_sibling()
        
        # Check parent element's siblings for title
        parent = article_center_element.parent
        if parent:
            next_sibling = parent.find_next_sibling()
            if next_sibling:
                text = next_sibling.get_text().strip()
                if text and len(text) > 10 and not re.match(r'^\d+\.\d+', text):
                    return text
        
        return None
    
    def _get_article_for_element(self, element, articles: List[Dict[str, Any]], soup: BeautifulSoup) -> Optional[Dict[str, Any]]:
        """Determine which article a section element belongs to"""
        if not articles:
            return None
        
        # Get all center tags to find positions
        all_center_tags = soup.find_all('center')
        
        # Get the HTML string position of the element
        try:
            html_str = str(soup)
            element_str = str(element)
            element_pos = html_str.find(element_str)
            
            if element_pos == -1:
                return None
            
            # Helper function to compare article numbers (handles numeric and alphanumeric)
            def article_num_key(art_num):
                match = re.match(r'(\d+)([A-Z]?)', str(art_num), re.IGNORECASE)
                if match:
                    return (int(match.group(1)), match.group(2).upper() if match.group(2) else '')
                return (0, str(art_num))
            
            # Find the most recent article that appears before this element
            current_article = None
            current_article_pos = -1
            
            # Sort articles by position in document for easier processing
            article_positions = []
            for article in articles:
                article_center_index = article.get("article_center_index", 0)
                if article_center_index < len(all_center_tags):
                    article_center = all_center_tags[article_center_index]
                    article_str = str(article_center)
                    article_pos = html_str.find(article_str)
                    
                    if article_pos != -1:
                        article_positions.append({
                            "article": article,
                            "position": article_pos,
                            "article_num_key": article_num_key(article["article_number"])
                        })
            
            # Sort by position in document
            article_positions.sort(key=lambda x: x["position"])
            
            # Find the last article that appears before the element
            for art_info in reversed(article_positions):
                if art_info["position"] < element_pos:
                    # Check if there's a later article between this article and the element
                    is_later_article_between = False
                    for later_art_info in article_positions:
                        if (later_art_info["article_num_key"] > art_info["article_num_key"] and
                            art_info["position"] < later_art_info["position"] < element_pos):
                            is_later_article_between = True
                            break
                    
                    if not is_later_article_between:
                        current_article = art_info["article"]
                        break
            
            return current_article
            
        except Exception as e:
            logger.warning(f"⚠️ Error determining article for element: {e}")
            return None
    
    def _extract_plain_text_sections(self, soup: BeautifulSoup, chapter_num: int, articles: Optional[List[Dict[str, Any]]] = None) -> List[Dict[str, Any]]:
        """Extract sections that appear as plain text (not in bold tags)"""
        sections = []
        
        # Find all text nodes
        all_text = soup.find_all(string=True)
        
        for text_node in all_text:
            # Skip if inside bold tag (already handled by primary method)
            if text_node.parent.name == 'b':
                continue
            # Skip if inside font tag (but we'll collect font tags as content below)
            if text_node.parent.name == 'font':
                continue
            
            text = text_node.strip()
            if text:
                # Match section numbers at the start (including ranges)
                section_match = re.match(r'^(\d+\.\d+(?:-\d+\.\d+)?)\s+', text)
                if section_match:
                    section_number = section_match.group(1)
                    section_title = text
                    
                    # Get article info for this section (if articles exist)
                    article_info = None
                    if articles:
                        element_to_check = text_node.parent if text_node.parent else text_node
                        article_info = self._get_article_for_element(element_to_check, articles, soup)
                    
                    # Look backwards to find category/act headers
                    category_header = None
                    act_header = None
                    
                    # Navigate backwards through siblings
                    prev = text_node.previous_sibling
                    while prev:
                        if hasattr(prev, 'name') and prev.name == 'center':
                            center_text = prev.get_text().strip()
                            # Check if it's an Act header
                            if re.match(r'^Act\s+\d+\s+of\s+\d{4}$', center_text):
                                act_header = center_text
                            # Check if it's a category header (all caps)
                            elif re.match(r'^[A-Z][A-Z\s\']+$', center_text) and len(center_text) > 5:
                                category_header = center_text
                                # Stop after finding category header
                                break
                        prev = prev.previous_sibling
                    
                    # Build content starting with headers
                    content_parts = []
                    if category_header:
                        content_parts.append(category_header)
                    if act_header:
                        content_parts.append(act_header)
                    content_parts.append(text)  # Add the section title
                    
                    # Now collect content AFTER the text node
                    # Use next_sibling to navigate through the DOM
                    next_element = text_node.next_sibling
                    
                    while next_element:
                        # Check if it's an element node (not a text node)
                        if hasattr(next_element, 'name'):
                            # Stop at bold sections
                            if next_element.name == 'b':
                                next_text = next_element.get_text().strip()
                                if re.match(r'^\d+\.\d+(?:-\d+\.\d+)?\s+', next_text):
                                    break
                            
                            # Stop at Act headers or category headers (but not italic centering)
                            elif next_element.name == 'center':
                                center_text = next_element.get_text().strip()
                                # Skip empty center tags or italic tags (used for spacing)
                                if center_text and not next_element.find('i'):
                                    if (re.match(r'^Act\s+\d+\s+of\s+\d{4}', center_text) or
                                        (re.match(r'^[A-Z][A-Z\s\']+$', center_text) and len(center_text) > 5)):
                                        break
                            
                            # Stop at multiple consecutive br tags followed by center tag
                            elif next_element.name == 'br':
                                br_count = 1
                                temp_elem = next_element.next_sibling
                                while temp_elem and hasattr(temp_elem, 'name') and temp_elem.name == 'br':
                                    br_count += 1
                                    temp_elem = temp_elem.next_sibling
                                
                                # Only break if we have many br tags AND a meaningful center tag following
                                if br_count >= 3:
                                    # Find next non-br element
                                    while temp_elem and not hasattr(temp_elem, 'name'):
                                        temp_elem = temp_elem.next_sibling
                                    if temp_elem and hasattr(temp_elem, 'name') and temp_elem.name == 'center':
                                        center_content = temp_elem.get_text().strip()
                                        # Check if it's a real section header, not just an empty italic
                                        if center_content and not temp_elem.find('i'):
                                            break
                            
                            # Collect content from element nodes (including font tags with Compiler's Notes)
                            elem_text = next_element.get_text().strip()
                            if elem_text:
                                content_parts.append(elem_text)
                        
                        else:
                            # It's a text node - check if it's another section
                            text_content = str(next_element).strip()
                            if text_content and re.match(r'^\d+\.\d+(?:-\d+\.\d+)?\s+', text_content):
                                break
                            # Otherwise skip (just whitespace usually)
                        
                        next_element = next_element.next_sibling
                    
                    # Join content
                    content = "\n\n".join(content_parts)
                    
                    # Get metadata for this section (handle ranges by using first number)
                    lookup_section = section_number.split('-')[0] if '-' in section_number else section_number
                    section_metadata = self.section_metadata.get(lookup_section, {})
                    
                    if len(content) > 20:  # Minimum content length
                        section_data = {
                            "section_number": section_number,
                            "chapter": str(chapter_num),
                            "title": self._clean_title(section_title),
                            "content": self._clean_content(content),
                            "source_url": f"{self.download_url_pattern}{chapter_num}",
                            "scraped_at": datetime.now().isoformat(),
                            "content_hash": hashlib.sha256(content.encode()).hexdigest(),
                            "character_count": len(content),
                            "classification": self._classify_section_type(content),
                            
                            # ENHANCED METADATA
                            "act_info": {
                                "act_id": section_metadata.get("act_id"),
                                "act_document": section_metadata.get("act_document"),
                                "act_type": section_metadata.get("act_type"),
                                "act_status": section_metadata.get("act_status"),
                                "act_description": section_metadata.get("act_description")
                            },
                            
                            # Article information (only if articles exist)
                            "article_number": article_info["article_number"] if article_info else None,
                            "article_name": article_info["article_name"] if article_info else None,
                            
                            # Status indicators
                            "is_repealed": section_metadata.get("act_status") == "REPEALED",
                            "is_active": section_metadata.get("act_status") == "ACTIVE"
                        }
                        sections.append(section_data)
                        self.stats["sections_extracted"] += 1
        
        return sections
    
    def _parse_section_with_metadata(self, element, chapter_num: int, articles: Optional[List[Dict[str, Any]]] = None, soup: Optional[BeautifulSoup] = None) -> Optional[Dict[str, Any]]:
        """Parse section and enhance with metadata"""
        # Extract section number from element text (including ranges like 10.31-10.33)
        section_match = re.search(r'(\d+\.\d+(?:-\d+\.\d+)?)', element.get_text())
        if not section_match:
            return None
            
        section_number = section_match.group(1)
        
        # Get the section title
        section_title = element.get_text().strip()
        
        # Get article info for this section (if articles exist)
        article_info = None
        if articles and soup:
            article_info = self._get_article_for_element(element, articles, soup)
        
        # Find the content following this section header
        content_parts = []
        next_element = element.find_next_sibling()
        
        while next_element:
            # Stop if we hit another section header (in h1-h4 or b tags) - including ranges
            if (next_element.name in ['h1', 'h2', 'h3', 'h4', 'b'] and 
                re.search(r'^\d+\.\d+(?:-\d+\.\d+)?\s+', next_element.get_text())):
                break
            
            # Stop if we hit a centered element (Act header or category header)
            if next_element.name == 'center':
                # Check if it's an Act header or category header
                center_text = next_element.get_text().strip()
                # Act headers like "Act 6 of 1901" or category headers in all caps
                if (re.match(r'^Act\s+\d+\s+of\s+\d{4}', center_text) or
                    re.match(r'^[A-Z][A-Z\s]+$', center_text) and len(center_text) > 5):
                    break
            
            # Stop if we hit multiple br tags (often signals section boundary)
            if next_element.name == 'br':
                # Count consecutive br tags
                br_count = 0
                temp_element = next_element
                while temp_element and temp_element.name == 'br':
                    br_count += 1
                    temp_element = temp_element.find_next_sibling()
                
                # If we have 3+ br tags, check if next non-br element is a section boundary
                if br_count >= 3:
                    while temp_element and temp_element.name == 'br':
                        temp_element = temp_element.find_next_sibling()
                    if temp_element and temp_element.name == 'center':
                        break
                
            # Collect content
            if next_element.get_text().strip():
                content_parts.append(next_element.get_text().strip())
                
            next_element = next_element.find_next_sibling()
        
        content = "\n\n".join(content_parts)
        
        # Get metadata for this section (handle ranges by using first number)
        lookup_section = section_number.split('-')[0] if '-' in section_number else section_number
        section_metadata = self.section_metadata.get(lookup_section, {})
        
        # Create enhanced section data
        section_data = {
            "section_number": section_number,
            "chapter": str(chapter_num),
            "title": self._clean_title(section_title),
            "content": self._clean_content(content),
            "source_url": f"{self.download_url_pattern}{chapter_num}",
            "scraped_at": datetime.now().isoformat(),
            "content_hash": hashlib.sha256(content.encode()).hexdigest(),
            "character_count": len(content),
            "classification": self._classify_section_type(content),
            
            # ENHANCED METADATA
            "act_info": {
                "act_id": section_metadata.get("act_id"),
                "act_document": section_metadata.get("act_document"),
                "act_type": section_metadata.get("act_type"),
                "act_status": section_metadata.get("act_status"),
                "act_description": section_metadata.get("act_description")
            },
            
            # Article information (only if articles exist)
            "article_number": article_info["article_number"] if article_info else None,
            "article_name": article_info["article_name"] if article_info else None,
            
            # Status indicators
            "is_repealed": section_metadata.get("act_status") == "REPEALED",
            "is_active": section_metadata.get("act_status") == "ACTIVE"
        }
        
        return section_data
    
    def _fallback_section_extraction_with_metadata(self, soup: BeautifulSoup, chapter_num: int, articles: Optional[List[Dict[str, Any]]] = None) -> List[Dict[str, Any]]:
        """Fallback method with metadata enhancement - uses DOM structure"""
        sections = []
        section_positions = []
        
        # Strategy 1: Find all bold tags that contain section numbers
        all_bold_tags = soup.find_all('b')
        for bold_tag in all_bold_tags:
            bold_text = bold_tag.get_text().strip()
            # Match single sections (10.11) or ranges (10.31-10.33)
            section_match = re.match(r'^(\d+\.\d+(?:-\d+\.\d+)?)\s+', bold_text)
            if section_match:
                section_positions.append(('bold', bold_tag, section_match.group(1), bold_text))
        
        # Strategy 2: Find section numbers in plain text (not in bold tags)
        # These appear as text nodes directly in the HTML
        all_text = soup.find_all(string=True)
        for text_node in all_text:
            # Skip if this text is inside a bold tag (already handled)
            if text_node.parent.name == 'b':
                continue
            # Skip if inside font size=2 (usually History/Compiler notes)
            if text_node.parent.name == 'font':
                continue
            
            text = text_node.strip()
            if text:
                # Match section numbers at the start of text nodes
                section_match = re.match(r'^(\d+\.\d+(?:-\d+\.\d+)?)\s+', text)
                if section_match:
                    section_positions.append(('text', text_node, section_match.group(1), text))
        
        # Sort by document order (approximate)
        # Process each found section
        for source_type, element, section_number, section_title in section_positions:
            # Collect content until we hit a boundary
            content_parts = []
            
            if source_type == 'bold':
                # For bold tags, start with next sibling
                next_element = element.find_next_sibling()
            else:
                # For text nodes, start with parent's next sibling
                # But first, include the rest of the text node if it's long enough
                remaining_text = section_title.strip()
                if len(remaining_text) > len(section_number) + 10:
                    # There's content in the same text node
                    content_parts.append(remaining_text)
                next_element = element.parent.find_next_sibling() if element.parent else None
            
            while next_element:
                # Stop at another section number (in bold or text)
                if next_element.name == 'b':
                    next_text = next_element.get_text().strip()
                    if re.match(r'^\d+\.\d+(?:-\d+\.\d+)?\s+', next_text):
                        break
                
                # Check text content for section numbers
                if hasattr(next_element, 'string') and next_element.string:
                    text_content = next_element.string.strip()
                    if re.match(r'^\d+\.\d+(?:-\d+\.\d+)?\s+', text_content):
                        break
                
                # Stop at Act headers or category headers (centered elements)
                if next_element.name == 'center':
                    center_text = next_element.get_text().strip()
                    # Check for Act headers or all-caps category headers
                    if (re.match(r'^Act\s+\d+\s+of\s+\d{4}', center_text) or
                        (re.match(r'^[A-Z][A-Z\s\']+$', center_text) and len(center_text) > 5)):
                        break
                
                # Stop at multiple consecutive br tags followed by center tag
                if next_element.name == 'br':
                    br_count = 1
                    temp_elem = next_element.find_next_sibling()
                    while temp_elem and temp_elem.name == 'br':
                        br_count += 1
                        temp_elem = temp_elem.find_next_sibling()
                    
                    if br_count >= 3 and temp_elem and temp_elem.name == 'center':
                        break
                
                # Collect content
                text = next_element.get_text().strip()
                if text:
                    content_parts.append(text)
                
                next_element = next_element.find_next_sibling()
            
            # Join content
            content = "\n\n".join(content_parts)
            
            # Get metadata for this section (handle ranges by using first number)
            lookup_section = section_number.split('-')[0] if '-' in section_number else section_number
            section_metadata = self.section_metadata.get(lookup_section, {})
            
            # Get article info for this section (if articles exist)
            article_info = None
            if articles:
                element_to_check = element if source_type == 'bold' else (element.parent if element.parent else element)
                article_info = self._get_article_for_element(element_to_check, articles, soup)
            
            if len(content) > 20:  # Minimum content length
                section_data = {
                    "section_number": section_number,
                    "chapter": str(chapter_num),
                    "title": self._clean_title(section_title),
                    "content": self._clean_content(content),
                    "source_url": f"{self.download_url_pattern}{chapter_num}",
                    "scraped_at": datetime.now().isoformat(),
                    "content_hash": hashlib.sha256(content.encode()).hexdigest(),
                    "character_count": len(content),
                    "classification": self._classify_section_type(content),
                    
                    # ENHANCED METADATA
                    "act_info": {
                        "act_id": section_metadata.get("act_id"),
                        "act_document": section_metadata.get("act_document"),
                        "act_type": section_metadata.get("act_type"),
                        "act_status": section_metadata.get("act_status"),
                        "act_description": section_metadata.get("act_description")
                    },
                    
                    # Article information (only if articles exist)
                    "article_number": article_info["article_number"] if article_info else None,
                    "article_name": article_info["article_name"] if article_info else None,
                    
                    # Status indicators
                    "is_repealed": section_metadata.get("act_status") == "REPEALED",
                    "is_active": section_metadata.get("act_status") == "ACTIVE"
                }
                sections.append(section_data)
                self.stats["sections_extracted"] += 1
        
        return sections
    
    def _clean_title(self, title: str) -> str:
        """Clean and normalize section titles"""
        title = re.sub(r'\s+', ' ', title.strip())
        title = re.sub(r'^Sec\.\s*\d+\.\d+\s*', '', title)  # Remove "Sec. X.Y" prefix
        return title[:200]  # Limit length
    
    def _clean_content(self, content: str) -> str:
        """Clean and normalize section content"""
        # Remove excessive whitespace
        content = re.sub(r'\n\s*\n\s*\n', '\n\n', content)
        content = re.sub(r'\s+', ' ', content)
        
        # Remove common navigation elements
        noise_patterns = [
            r'Skip to Main Content.*?Michigan',
            r'Browse by Popular.*?Topics',
            r'Home\s*›.*?Laws',
            r'Download PDF.*?Version',
            r'Email this Page.*?Print',
        ]
        
        for pattern in noise_patterns:
            content = re.sub(pattern, '', content, flags=re.IGNORECASE | re.DOTALL)
        
        return content.strip()
    
    def _classify_section_type(self, content: str) -> str:
        """Classify section type for better organization"""
        content_lower = content.lower()
        
        if any(word in content_lower for word in ['definition', 'defined', 'means']):
            return 'definition'
        elif any(word in content_lower for word in ['penalty', 'punish', 'fine', 'imprisonment']):
            return 'penalty'
        elif any(word in content_lower for word in ['prohibited', 'shall not', 'unlawful']):
            return 'prohibition'
        elif any(word in content_lower for word in ['procedure', 'process', 'shall file']):
            return 'procedural'
        else:
            return 'general'
    
    def _is_valid_section(self, section_data: Dict[str, Any]) -> bool:
        """Validate if section data is worth keeping"""
        content = section_data.get("content", "")
        
        # Minimum content requirements
        if len(content) < 30:
            return False
            
        # Must contain some legal language indicators
        legal_indicators = [
            'shall', 'may', 'section', 'act', 'law', 'code',
            'penalty', 'fine', 'court', 'person', 'state'
        ]
        
        content_lower = content.lower()
        if not any(word in content_lower for word in legal_indicators):
            return False
        
        return True

    def _save_chapter_to_mongodb(self, chapter_num: int, sections: List[Dict[str, Any]]):
        """Persist chapter sections immediately after scraping."""
        document = {
            "run_id": self.run_id,
            "source": "mcl_hierarchical",
            "scraped_at": datetime.utcnow(),
            "chapter": chapter_num,
            "sections_count": len(sections),
            "sections": sections,
        }
        self.raw_collection.insert_one(document)
        self.mongo_inserted_docs += 1
        self.mongo_inserted_sections += len(sections)
    
    async def _log_final_stats(self):
        """Log final statistics"""
        duration = datetime.now() - self.stats["start_time"]
        
        logger.info("📊 FINAL HYBRID STATISTICS:")
        logger.info(f"   ⏱️  Duration: {duration}")
        logger.info(f"   📚 Chapters Processed: {self.stats['chapters_processed']}")
        logger.info(f"   ✅ Chapters with Content: {self.stats['chapters_with_content']}")
        logger.info(f"   📄 Total Sections: {self.stats['sections_extracted']}")
        logger.info(f"   🎭 Total Acts: {self.stats['acts_discovered']}")
        logger.info(f"   ✅ Active Acts: {self.stats['active_acts']}")
        logger.info(f"   ❌ Repealed Acts: {self.stats['repealed_acts']}")
        logger.info(f"   📝 Total Content Length: {self.stats['total_content_length']:,} chars")
        logger.info(f"   🗄️ MongoDB Docs Inserted: {self.mongo_inserted_docs}")
        logger.info(f"   🧾 MongoDB Sections Inserted: {self.mongo_inserted_sections}")
        logger.info(
            f"   🏷️ Run ID: {self.run_id} (collection: {os.getenv('MONGO_DB_NAME', 'mackinac')}.raw_scrapped_data)"
        )
        
        if self.stats['sections_extracted'] > 0:
            avg_length = self.stats['total_content_length'] // self.stats['sections_extracted']
            logger.info(f"   📊 Average Section Length: {avg_length} chars")

async def main():
    """Main execution function"""
    scraper = MCLScraperHybrid()
    await scraper.scrape_all_chapters()

if __name__ == "__main__":
    # Configure basic logging
    import logging
    logging.basicConfig(level=logging.INFO)
    
    # Run the scraper
    asyncio.run(main())
