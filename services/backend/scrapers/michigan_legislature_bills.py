import asyncio
import json
import logging
import re
import argparse
from datetime import datetime
from pathlib import Path
from typing import Dict, List, Optional, Any
from urllib.parse import urljoin, urlparse

from playwright.async_api import async_playwright, Page, Browser
import hashlib

# Configure logging
logging.basicConfig(level=logging.INFO, format='%(asctime)s - %(levelname)s - %(message)s')
logger = logging.getLogger(__name__)

class MichiganLegislatureBillsScraper:
    """Scraper for Michigan Legislature bills from https://legislature.mi.gov/Search/LegDocSearch"""
    
    def __init__(self, checkbox_name="Bills", date_from=None, date_to=None, max_rows=None):
        self.base_url = "https://legislature.mi.gov"
        self.search_url = f"{self.base_url}/Search/LegDocSearch"
        self.browser = None
        self.page = None
        self.data = []
        self.output_dir = Path("scrapers")
        self.output_dir.mkdir(exist_ok=True)
        
        # Search parameters
        self.checkbox_name = checkbox_name
        self.date_from = date_from
        self.date_to = date_to
        self.max_rows = max_rows
        self.scraped_rows = 0
        
        # Statistics tracking
        self.stats = {
            "start_time": datetime.now(),
            "total_bills": 0,
            "bills_with_summaries": 0,
            "bills_with_descriptions": 0,
            "bills_with_documents": 0,
            "bills_with_history": 0,
            "pages_processed": 0,
            "errors": 0
        }
        
        logger.info(f"Scraper initialized with parameters:")
        logger.info(f"  Checkbox: {self.checkbox_name}")
        logger.info(f"  Date From: {self.date_from}")
        logger.info(f"  Date To: {self.date_to}")
        logger.info(f"  Max Rows: {self.max_rows}")
    
    async def init_browser(self):
        """Initialize the browser and page"""
        self.playwright = await async_playwright().start()
        headless_mode = getattr(self, 'headless', False)
        self.browser = await self.playwright.chromium.launch(headless=headless_mode)
        self.page = await self.browser.new_page()
        logger.info(f"Browser initialized (headless: {headless_mode})")
    
    async def close_browser(self):
        """Close the browser"""
        if self.browser:
            await self.browser.close()
        if self.playwright:
            await self.playwright.stop()
        logger.info("Browser closed")
    
    async def setup_search_for_bills(self):
        """Navigate to search page and set up search with provided parameters"""
        logger.info(f"Setting up search for {self.checkbox_name}...")
        
        await self.page.goto(self.search_url)
        await self.page.wait_for_load_state('networkidle')
        
        # Check the specified checkbox
        try:
            checkbox = self.page.get_by_role('checkbox', name=self.checkbox_name)
            await checkbox.check()
            logger.info(f"{self.checkbox_name} checkbox checked")
        except Exception as e:
            logger.error(f"Failed to check {self.checkbox_name} checkbox: {e}")
            raise
        
        # Set Date From filter if provided
        if self.date_from:
            try:
                date_from_field = self.page.get_by_role('textbox', name='Date From')
                await date_from_field.fill(self.date_from)
                logger.info(f"Date From filter set to {self.date_from}")
            except Exception as e:
                logger.warning(f"Failed to set Date From filter: {e}")
        
        # Set Date To filter if provided
        if self.date_to:
            try:
                date_to_field = self.page.get_by_role('textbox', name='Date To')
                await date_to_field.fill(self.date_to)
                logger.info(f"Date To filter set to {self.date_to}")
            except Exception as e:
                logger.warning(f"Failed to set Date To filter: {e}")
        
        # Submit the search
        submit_button = self.page.get_by_role('button', name='Submit')
        await submit_button.click()
        await self.page.wait_for_load_state('networkidle')
        
        logger.info(f"Search submitted for {self.checkbox_name} with date filters")
    
    async def extract_bills_from_page(self) -> List[Dict[str, Any]]:
        """Extract bill data from the current results page with row limit"""
        bills = []
        
        # Check if we've reached the max rows limit
        if self.max_rows and self.scraped_rows >= self.max_rows:
            logger.info(f"Reached maximum rows limit ({self.max_rows})")
            return bills
        
        # Wait for results table to be present
        try:
            await self.page.wait_for_selector('table', timeout=10000)
        except Exception as e:
            logger.error(f"No results table found: {e}")
            return bills
        
        # Find all result rows (skip header row)
        rows = await self.page.locator('table tbody tr').all()
        
        for row in rows:
            # Check if we've reached the max rows limit
            if self.max_rows and self.scraped_rows >= self.max_rows:
                logger.info(f"Reached maximum rows limit ({self.max_rows}), stopping extraction")
                break
                
            try:
                bill_data = await self.extract_bill_data(row)
                if bill_data:
                    bills.append(bill_data)
                    self.stats["total_bills"] += 1
                    self.scraped_rows += 1
                    
                    logger.info(f"Scraped row {self.scraped_rows}/{self.max_rows if self.max_rows else '∞'}: {bill_data['bill_number']}")
                    
                    if bill_data.get("summary_count") > 0:
                        self.stats["bills_with_summaries"] += 1
                    if bill_data.get("description"):
                        self.stats["bills_with_descriptions"] += 1
                    if bill_data.get("documents_list"):
                        self.stats["bills_with_documents"] += 1
                    if bill_data.get("history_list"):
                        self.stats["bills_with_history"] += 1
                        
            except Exception as e:
                logger.warning(f"Error extracting bill data from row: {e}")
                self.stats["errors"] += 1
                continue
        
        logger.info(f"Extracted {len(bills)} bills from current page (Total scraped: {self.scraped_rows})")
        return bills
    
    async def extract_documents_list(self, page: Page) -> List[Dict[str, Any]]:
        """Extract documents by clicking on each document link (HTML only)"""
        documents_list = []
        
        try:
            # Find all HTML document links in the Documents section (skip PDFs)
            document_links = await page.locator('#BillDocumentSection a[href*="/documents/"][href$=".htm"]').all()
            
            if not document_links:
                # Fallback: look for HTML document links in general (skip PDFs)
                document_links = await page.locator('a[href*="/documents/"][href$=".htm"]').all()
            
            logger.info(f"Found {len(document_links)} HTML document links")
            
            for i, link in enumerate(document_links):
                try:
                    # Get link attributes
                    href = await link.get_attribute('href')
                    title = await link.get_attribute('title') or await link.get_attribute('alt') or ""
                    link_text = await link.inner_text()
                    
                    if href and href.endswith('.htm'):  # Only process HTML documents
                        full_url = urljoin(self.base_url, href)
                        logger.info(f"Processing HTML document {i+1}: {full_url}")
                        
                        # Create a new page for the document
                        doc_page = await self.browser.new_page()
                        
                        try:
                            await doc_page.goto(full_url, timeout=30000)
                            await doc_page.wait_for_load_state('networkidle')
                            
                            # Get the full HTML content
                            html_content = await doc_page.content()
                            
                            document_data = {
                                "url": full_url,
                                "title": title,
                                "link_text": link_text.strip(),
                                "html_content": html_content,
                                "document_type": self._get_document_type(href),
                                "file_extension": "html"
                            }
                            
                            documents_list.append(document_data)
                            logger.info(f"Successfully extracted HTML document: {link_text}")
                            
                        except Exception as e:
                            logger.warning(f"Error extracting document {full_url}: {e}")
                            # Store error info
                            document_data = {
                                "url": full_url,
                                "title": title,
                                "link_text": link_text.strip(),
                                "html_content": None,
                                "error": str(e),
                                "document_type": self._get_document_type(href),
                                "file_extension": "html"
                            }
                            documents_list.append(document_data)
                            
                        finally:
                            await doc_page.close()
                            
                        # Small delay between requests
                        await asyncio.sleep(1)
                        
                except Exception as e:
                    logger.warning(f"Error processing document link {i+1}: {e}")
                    continue
                    
        except Exception as e:
            logger.error(f"Error extracting documents list: {e}")
        
        return documents_list
    
    async def extract_history_list(self, page: Page) -> List[Dict[str, Any]]:
        """Extract history by clicking on each history link"""
        history_list = []
        
        try:
            # Find all history links in the History section
            history_links = await page.locator('#History a[href*="/Home/GetObject"]').all()
            
            if not history_links:
                # Fallback: look for journal links in general
                history_links = await page.locator('a[href*="/Home/GetObject"][href*="SJ"], a[href*="/Home/GetObject"][href*="HJ"]').all()
            
            logger.info(f"Found {len(history_links)} history links")
            
            for i, link in enumerate(history_links):
                try:
                    # Get link attributes
                    href = await link.get_attribute('href')
                    title = await link.get_attribute('title') or ""
                    link_text = await link.inner_text()
                    
                    if href:
                        full_url = urljoin(self.base_url, href)
                        logger.info(f"Processing history item {i+1}: {full_url}")
                        
                        # Create a new page for the history document
                        history_page = await self.browser.new_page()
                        
                        try:
                            await history_page.goto(full_url, timeout=30000)
                            await history_page.wait_for_load_state('networkidle')
                            
                            # Get the full HTML content
                            html_content = await history_page.content()
                            
                            history_data = {
                                "url": full_url,
                                "title": title,
                                "link_text": link_text.strip(),
                                "html_content": html_content,
                                "journal_type": self._get_journal_type(href),
                                "date": self._extract_date_from_link(link_text)
                            }
                            
                            history_list.append(history_data)
                            logger.info(f"Successfully extracted history: {link_text}")
                            
                        except Exception as e:
                            logger.warning(f"Error extracting history {full_url}: {e}")
                            # Store error info
                            history_data = {
                                "url": full_url,
                                "title": title,
                                "link_text": link_text.strip(),
                                "html_content": None,
                                "error": str(e),
                                "journal_type": self._get_journal_type(href),
                                "date": self._extract_date_from_link(link_text)
                            }
                            history_list.append(history_data)
                            
                        finally:
                            await history_page.close()
                            
                        # Small delay between requests
                        await asyncio.sleep(1)
                        
                except Exception as e:
                    logger.warning(f"Error processing history link {i+1}: {e}")
                    continue
                    
        except Exception as e:
            logger.error(f"Error extracting history list: {e}")
        
        return history_list
    
    def _get_document_type(self, href: str) -> str:
        """Extract document type from href"""
        if '/billintroduced/' in href:
            return 'introduced'
        elif '/billengrossed/' in href:
            return 'engrossed'
        elif '/billenrolled/' in href:
            return 'enrolled'
        elif '/billanalysis/' in href:
            return 'analysis'
        else:
            return 'unknown'
    
    def _get_file_extension(self, href: str) -> str:
        """Extract file extension from href"""
        if href.endswith('.pdf'):
            return 'pdf'
        elif href.endswith('.htm') or href.endswith('.html'):
            return 'html'
        else:
            return 'unknown'
    
    def _get_journal_type(self, href: str) -> str:
        """Extract journal type from href"""
        if 'SJ' in href:
            return 'Senate Journal'
        elif 'HJ' in href:
            return 'House Journal'
        else:
            return 'unknown'
    
    def _extract_date_from_link(self, link_text: str) -> Optional[str]:
        """Extract date from link text"""
        import re
        date_match = re.search(r'(\d{1,2}[/-]\d{1,2}[/-]\d{2,4})', link_text)
        return date_match.group(1) if date_match else None
    
    async def extract_sponsors_html(self, page: Page) -> Optional[str]:
        """Extract the Sponsors section HTML"""
        try:
            # Find the Sponsors section
            sponsors_section = page.locator('#SponsorList')
            if await sponsors_section.count() > 0:
                return await sponsors_section.inner_html()
            
            # Fallback: look for h2 with "Sponsors" text
            sponsors_heading = page.locator('h2:has-text("Sponsors")')
            if await sponsors_heading.count() > 0:
                # Get the next sibling div
                next_sibling = sponsors_heading.locator('~ div').first
                if await next_sibling.count() > 0:
                    return await next_sibling.inner_html()
                
        except Exception as e:
            logger.debug(f"Error extracting sponsors HTML: {e}")
        
        return None
    
    async def extract_categories_html(self, page: Page) -> Optional[str]:
        """Extract the Categories section HTML"""
        try:
            # Find the Categories section
            categories_section = page.locator('#CateogryList')
            if await categories_section.count() > 0:
                return await categories_section.inner_html()
            
            # Also get the ObjectSubject div
            object_subject = page.locator('#ObjectSubject')
            if await object_subject.count() > 0:
                categories_html = await categories_section.inner_html() if await categories_section.count() > 0 else ""
                subject_html = await object_subject.inner_html()
                return f"{categories_html}\n{subject_html}"
                
        except Exception as e:
            logger.debug(f"Error extracting categories HTML: {e}")
        
        return None
    
    async def get_bill_detailed_info(self, bill_url: str) -> Dict[str, Any]:
        """Get detailed information from bill page including documents and history"""
        if not bill_url:
            return {}
        
        try:
            # Create a new page for bill details to avoid interfering with main page
            bill_page = await self.browser.new_page()
            detailed_info = {}
            
            try:
                await bill_page.goto(bill_url, timeout=30000)
                await bill_page.wait_for_load_state('networkidle')
                
                # Extract individual documents (HTML only)
                documents_list = await self.extract_documents_list(bill_page)
                if documents_list:
                    detailed_info["documents_list"] = documents_list
                
                # Extract individual history items
                history_list = await self.extract_history_list(bill_page)
                if history_list:
                    detailed_info["history_list"] = history_list
                
                # Extract Sponsors section HTML
                sponsors_html = await self.extract_sponsors_html(bill_page)
                if sponsors_html:
                    detailed_info["sponsors_html"] = sponsors_html
                
                # Extract Categories section HTML
                categories_html = await self.extract_categories_html(bill_page)
                if categories_html:
                    detailed_info["categories_html"] = categories_html
                
                # Get bill summaries from Analysis section
                summaries = await self.get_bill_summary_from_page(bill_page)
                if summaries:
                    detailed_info["summaries"] = summaries
                
                logger.info(f"Extracted detailed info for bill: {bill_url}")
                return detailed_info
                
            finally:
                await bill_page.close()
                
        except Exception as e:
            logger.warning(f"Error getting detailed bill info from {bill_url}: {e}")
            return {}
    
    async def extract_bill_data(self, row) -> Optional[Dict[str, Any]]:
        """Extract data from a single bill row"""
        try:
            # Get all cells in the row
            cells = await row.locator('td').all()
            
            if len(cells) < 2:
                return None
            
            # Extract bill number and title from first cell
            first_cell = cells[0]
            bill_link = first_cell.locator('a').first
            
            if await bill_link.count() == 0:
                return None
            
            bill_number = await bill_link.inner_text()
            bill_href = await bill_link.get_attribute('href')
            bill_url = urljoin(self.base_url, bill_href) if bill_href else None
            
            # Extract description from second cell
            description_cell = cells[1]
            description = await description_cell.inner_text()
            
            # Extract table columns with proper names
            table_columns = {}
            
            # Define column names based on typical Michigan Legislature table structure
            column_names = ["bill_number", "description", "details", "date", "status"]
            
            for i, cell in enumerate(cells):
                cell_text = await cell.inner_text()
                column_name = column_names[i] if i < len(column_names) else f"column_{i}"
                table_columns[column_name] = cell_text.strip()
            
            # Extract type from third cell if available
            bill_type_from_table = None
            if len(cells) > 2:
                type_cell = cells[2]
                bill_type_from_table = await type_cell.inner_text()
            
            # Try to extract additional details from the description
            bill_details = self._parse_bill_description(description)
            
            # Get detailed information from bill page
            detailed_info = await self.get_bill_detailed_info(bill_url) if bill_url else {}
            
            # Extract year and session from bill number
            year_match = re.search(r'(\d{4})', bill_number)
            year = year_match.group(1) if year_match else None
            
            # Extract bill type (HB, SB, etc.) - prefer from table if available
            bill_type = bill_type_from_table if bill_type_from_table else None
            if not bill_type:
                bill_type_match = re.search(r'^([A-Z]{1,3})', bill_number)
                bill_type = bill_type_match.group(1) if bill_type_match else None
            
            # Extract bill number
            bill_num_match = re.search(r'(\d+)', bill_number)
            bill_num = bill_num_match.group(1) if bill_num_match else None
            
            bill_data = {
                "bill_number": bill_number.strip(),
                "bill_type": bill_type.strip() if bill_type else None,
                "bill_num": bill_num,
                "year": year,
                "title": bill_details.get("title", ""),
                "description": description.strip(),
                "table_columns": table_columns,  # Now a dict with proper column names
                "summaries": detailed_info.get("summaries", []),
                "summary_count": len(detailed_info.get("summaries", [])),
                "sponsor": bill_details.get("sponsor"),
                "status": bill_details.get("status"),
                "bill_url": bill_url,
                "documents_list": detailed_info.get("documents_list", []),
                "history_list": detailed_info.get("history_list", []),
                "sponsors_html": detailed_info.get("sponsors_html"),
                "categories_html": detailed_info.get("categories_html"),
                "scraped_at": datetime.now().isoformat(),
                "content_hash": hashlib.sha256(description.encode()).hexdigest()
            }
            
            return bill_data
            
        except Exception as e:
            logger.error(f"Error extracting bill data: {e}")
            return None
    
    def _parse_bill_description(self, description: str) -> Dict[str, Any]:
        """Parse additional details from bill description"""
        details = {}
        
        # Try to extract sponsor information
        sponsor_match = re.search(r'Sponsor:\s*([^;]+)', description, re.IGNORECASE)
        if sponsor_match:
            details["sponsor"] = sponsor_match.group(1).strip()
        
        # Try to extract status
        status_keywords = ["Introduced", "Passed", "Signed", "Vetoed", "Enacted"]
        for keyword in status_keywords:
            if keyword.lower() in description.lower():
                details["status"] = keyword
                break
        
        # Try to extract title (first line or first sentence)
        lines = description.split('\n')
        if lines:
            details["title"] = lines[0].strip()
        
        return details
    
    async def get_bill_summary_from_page(self, page: Page) -> Optional[List[str]]:
        """Get detailed summaries from bill page Analysis section"""
        try:
            # Look specifically for Analysis section
            analysis_summaries = []
            
            # Try different selectors for Analysis section
            analysis_selectors = [
                'div:has-text("Analysis")',
                'section:has-text("Analysis")',
                'h2:has-text("Analysis")',
                'h3:has-text("Analysis")',
                '[id*="analysis"]',
                '[class*="analysis"]'
            ]
            
            for selector in analysis_selectors:
                try:
                    # Find the Analysis heading
                    analysis_heading = await page.locator(selector).first
                    if await analysis_heading.count() > 0:
                        logger.debug(f"Found Analysis section with selector: {selector}")
                        
                        # Get the parent container or next sibling that contains the summaries
                        parent_container = analysis_heading.locator('..')
                        
                        # Look for summary content after the Analysis heading
                        summary_selectors = [
                            'div',
                            'p',
                            'section',
                            '.summary',
                            '.content'
                        ]
                        
                        for sum_selector in summary_selectors:
                            summary_elements = await parent_container.locator(sum_selector).all()
                            
                            for element in summary_elements:
                                try:
                                    text = await element.inner_text()
                                    if text and len(text.strip()) > 50:  # Filter out short/empty text
                                        cleaned_text = re.sub(r'\s+', ' ', text).strip()
                                        if cleaned_text not in analysis_summaries:  # Avoid duplicates
                                            analysis_summaries.append(cleaned_text)
                                except:
                                    continue
                        
                        if analysis_summaries:
                            break
                            
                except Exception as e:
                    logger.debug(f"Error with selector {selector}: {e}")
                    continue
            
            # If no Analysis section found, try to find summary content in general
            if not analysis_summaries:
                logger.debug("No Analysis section found, looking for general summary content")
                
                general_selectors = [
                    '.bill-summary',
                    '.synopsis',
                    '.bill-text',
                    '[id*="summary"]',
                    '[class*="summary"]',
                    'div:has-text("Summary")',
                    'div:has-text("Synopsis")'
                ]
                
                for selector in general_selectors:
                    try:
                        elements = await page.locator(selector).all()
                        for element in elements:
                            text = await element.inner_text()
                            if text and len(text.strip()) > 50:
                                cleaned_text = re.sub(r'\s+', ' ', text).strip()
                                if cleaned_text not in analysis_summaries:
                                    analysis_summaries.append(cleaned_text)
                    except:
                        continue
            
            # Limit summary length for each summary
            final_summaries = []
            for summary in analysis_summaries:
                if len(summary) > 2000:
                    summary = summary[:2000] + "..."
                final_summaries.append(summary)
            
            logger.debug(f"Found {len(final_summaries)} summaries")
            return final_summaries if final_summaries else None
            
        except Exception as e:
            logger.warning(f"Error getting bill summaries: {e}")
            return None
    
    async def get_bill_summary(self, bill_url: str) -> Optional[List[str]]:
        """Get detailed summaries from bill page Analysis section - legacy method"""
        if not bill_url:
            return None
        
        try:
            # Create a new page for bill details to avoid interfering with main page
            bill_page = await self.browser.new_page()
            
            try:
                await bill_page.goto(bill_url, timeout=30000)
                await bill_page.wait_for_load_state('networkidle')
                
                summaries = await self.get_bill_summary_from_page(bill_page)
                return summaries
                
            finally:
                await bill_page.close()
                
        except Exception as e:
            logger.warning(f"Error getting bill summaries from {bill_url}: {e}")
            return None
    
    async def check_for_next_page(self) -> bool:
        """Check if there's a next page of results"""
        try:
            # Look for pagination controls
            next_button = self.page.locator('a:has-text("Next")')
            if await next_button.count() > 0:
                # Check if the next button is disabled
                is_disabled = await next_button.get_attribute('class')
                if is_disabled and 'disabled' in is_disabled:
                    return False
                return True
            
            # Alternative pagination patterns
            next_selectors = [
                'a[title="Next"]',
                'input[value="Next"]',
                '.pagination a:has-text("Next")',
                '.pager a:has-text("Next")'
            ]
            
            for selector in next_selectors:
                element = self.page.locator(selector)
                if await element.count() > 0:
                    is_disabled = await element.get_attribute('disabled')
                    if not is_disabled:
                        return True
            
            return False
            
        except Exception as e:
            logger.error(f"Error checking for next page: {e}")
            return False
    
    async def go_to_next_page(self):
        """Navigate to the next page of results"""
        try:
            # Try different next page selectors
            next_selectors = [
                'a:has-text("Next")',
                'a[title="Next"]',
                'input[value="Next"]',
                '.pagination a:has-text("Next")',
                '.pager a:has-text("Next")'
            ]
            
            for selector in next_selectors:
                element = self.page.locator(selector)
                if await element.count() > 0:
                    is_disabled = await element.get_attribute('disabled')
                    if not is_disabled:
                        await element.click()
                        await self.page.wait_for_load_state('networkidle')
                        logger.info("Navigated to next page")
                        return True
            
            logger.warning("No working next page button found")
            return False
            
        except Exception as e:
            logger.error(f"Error navigating to next page: {e}")
            return False
    
    async def scrape_all_bills(self):
        """Main scraping function to get bills with specified parameters"""
        logger.info("Starting Michigan Legislature Bills scraper...")
        
        try:
            await self.init_browser()
            
            # Set up search with provided parameters
            await self.setup_search_for_bills()
            
            # Process all pages until max_rows is reached or no more pages
            page_num = 1
            while True:
                logger.info(f"Processing page {page_num}")
                
                # Extract bills from current page
                bills = await self.extract_bills_from_page()
                self.data.extend(bills)
                
                self.stats["pages_processed"] += 1
                
                # Check if we've reached the max rows limit
                if self.max_rows and self.scraped_rows >= self.max_rows:
                    logger.info(f"Reached maximum rows limit ({self.max_rows}), stopping scraping")
                    break
                
                # Check if there are no more bills on this page
                if not bills:
                    logger.info("No more bills found on current page")
                    break
                
                # Check if there's a next page
                if await self.check_for_next_page():
                    if await self.go_to_next_page():
                        page_num += 1
                        # Add small delay between pages
                        await asyncio.sleep(2)
                        continue
                    else:
                        logger.info("Could not navigate to next page, stopping")
                        break
                else:
                    logger.info("No more pages found")
                    break
            
            logger.info(f"Scraping completed successfully! Total bills: {len(self.data)}")
            return self.data
            
        except Exception as e:
            logger.error(f"Error during scraping: {e}")
            raise
        finally:
            await self.close_browser()
    
    def save_to_json(self, filename=None):
        """Save scraped data to JSON file"""
        if not filename:
            timestamp = datetime.now().strftime("%Y%m%d_%H%M%S")
            filename = f"michigan_legislature_bills_{timestamp}.json"
        
        filepath = self.output_dir / filename
        
        # Calculate final statistics
        duration = datetime.now() - self.stats["start_time"]
        total_summaries = sum(bill.get("summary_count", 0) for bill in self.data)
        
        output_data = {
            "metadata": {
                "scraper_version": "2.1",
                "scraped_at": datetime.now().isoformat(),
                "source_url": self.search_url,
                "search_parameters": {
                    "checkbox_name": self.checkbox_name,
                    "date_from": self.date_from,
                    "date_to": self.date_to,
                    "max_rows": self.max_rows,
                    "scraped_rows": self.scraped_rows
                },
                "total_bills": len(self.data),
                "total_summaries": total_summaries,
                "pages_processed": self.stats["pages_processed"],
                "bills_with_summaries": self.stats["bills_with_summaries"],
                "bills_with_descriptions": self.stats["bills_with_descriptions"],
                "bills_with_documents": self.stats["bills_with_documents"],
                "bills_with_history": self.stats["bills_with_history"],
                "errors": self.stats["errors"],
                "scraping_duration": str(duration)
            },
            "bills": self.data
        }
        
        with open(filepath, 'w', encoding='utf-8') as f:
            json.dump(output_data, f, indent=2, ensure_ascii=False)
        
        logger.info(f"Data saved to {filepath}")
        
        # Save summary
        summary = {
            "search_parameters": {
                "checkbox_name": self.checkbox_name,
                "date_from": self.date_from,
                "date_to": self.date_to,
                "max_rows": self.max_rows,
                "scraped_rows": self.scraped_rows
            },
            "total_bills": len(self.data),
            "total_summaries": total_summaries,
            "average_summaries_per_bill": total_summaries / len(self.data) if self.data else 0,
            "pages_processed": self.stats["pages_processed"],
            "bills_with_summaries": self.stats["bills_with_summaries"],
            "bills_with_descriptions": self.stats["bills_with_descriptions"],
            "bills_with_documents": self.stats["bills_with_documents"],
            "bills_with_history": self.stats["bills_with_history"],
            "errors": self.stats["errors"],
            "scraping_duration": str(duration),
            "scraped_at": datetime.now().isoformat(),
            "bill_types": self._get_bill_type_summary(),
            "years": self._get_year_summary(),
            "summary_distribution": self._get_summary_distribution()
        }
        
        summary_filepath = self.output_dir / f"michigan_legislature_bills_summary_{timestamp}.json"
        with open(summary_filepath, 'w', encoding='utf-8') as f:
            json.dump(summary, f, indent=2, ensure_ascii=False)
        
        logger.info(f"Summary saved to {summary_filepath}")
        return filepath, summary_filepath
    
    def _get_bill_type_summary(self) -> Dict[str, int]:
        """Get summary of bill types"""
        bill_types = {}
        for bill in self.data:
            bill_type = bill.get("bill_type", "Unknown")
            bill_types[bill_type] = bill_types.get(bill_type, 0) + 1
        return bill_types
    
    def _get_year_summary(self) -> Dict[str, int]:
        """Get summary of bills by year"""
        years = {}
        for bill in self.data:
            year = bill.get("year", "Unknown")
            years[year] = years.get(year, 0) + 1
        return years

    def _get_summary_distribution(self) -> Dict[str, int]:
        """Get distribution of number of summaries per bill"""
        distribution = {}
        for bill in self.data:
            count = bill.get("summary_count", 0)
            distribution[str(count)] = distribution.get(str(count), 0) + 1
        return distribution

def parse_arguments():
    """Parse command line arguments"""
    parser = argparse.ArgumentParser(
        description="Michigan Legislature Bills Scraper",
        formatter_class=argparse.RawDescriptionHelpFormatter,
        epilog="""
Examples:
  # Scrape Bills from 2025-07-14 to 2025-07-20, max 50 rows
  python michigan_legislature_bills.py --checkbox "Bills" --date-from "2025-07-14" --date-to "2025-07-20" --max-rows 50
  
  # Scrape Resolutions from 2025-01-01, max 100 rows
  python michigan_legislature_bills.py --checkbox "Resolutions" --date-from "2025-01-01" --max-rows 100
  
  # Scrape all Bills from 2025-07-14 (no limit)
  python michigan_legislature_bills.py --checkbox "Bills" --date-from "2025-07-14"
        """
    )
    
    parser.add_argument(
        '--checkbox', '--checkbox-name',
        default="Bills",
        help="Checkbox name to select (e.g., 'Bills', 'Resolutions', 'Public Acts'). Default: 'Bills'"
    )
    
    parser.add_argument(
        '--date-from',
        help="Start date for filtering (YYYY-MM-DD format, e.g., '2025-07-14')"
    )
    
    parser.add_argument(
        '--date-to',
        help="End date for filtering (YYYY-MM-DD format, e.g., '2025-07-20')"
    )
    
    parser.add_argument(
        '--max-rows',
        type=int,
        help="Maximum number of table rows to scrape (default: no limit)"
    )
    
    parser.add_argument(
        '--output-file',
        help="Output filename (default: auto-generated with timestamp)"
    )
    
    parser.add_argument(
        '--headless',
        action='store_true',
        help="Run browser in headless mode (default: False)"
    )
    
    parser.add_argument(
        '--verbose', '-v',
        action='store_true',
        help="Enable verbose logging"
    )
    
    return parser.parse_args()

async def main():
    """Main function to run the scraper with command line arguments"""
    args = parse_arguments()
    
    # Set up logging level
    if args.verbose:
        logging.getLogger().setLevel(logging.DEBUG)
    
    # Create scraper with parameters
    scraper = MichiganLegislatureBillsScraper(
        checkbox_name=args.checkbox,
        date_from=args.date_from,
        date_to=args.date_to,
        max_rows=args.max_rows
    )
    
    # Set headless mode if requested
    if args.headless:
        scraper.headless = True
    
    try:
        # Run the scraper
        print(f"Starting scraper with parameters:")
        print(f"  Checkbox: {args.checkbox}")
        print(f"  Date From: {args.date_from}")
        print(f"  Date To: {args.date_to}")
        print(f"  Max Rows: {args.max_rows}")
        print(f"  Headless: {args.headless}")
        print()
        
        data = await scraper.scrape_all_bills()
        
        # Save results
        main_file, summary_file = scraper.save_to_json(args.output_file)
        
        # Calculate statistics
        total_summaries = sum(bill.get("summary_count", 0) for bill in data)
        
        print(f"\nScraping completed!")
        print(f"Main data saved to: {main_file}")
        print(f"Summary saved to: {summary_file}")
        print(f"Total bills scraped: {len(data)}")
        print(f"Rows scraped: {scraper.scraped_rows}")
        print(f"Total summaries extracted: {total_summaries}")
        print(f"Average summaries per bill: {total_summaries / len(data) if data else 0:.2f}")
        print(f"Bills with summaries: {scraper.stats['bills_with_summaries']}")
        print(f"Bills with descriptions: {scraper.stats['bills_with_descriptions']}")
        print(f"Bills with documents list: {scraper.stats['bills_with_documents']}")
        print(f"Bills with history list: {scraper.stats['bills_with_history']}")
        print(f"Pages processed: {scraper.stats['pages_processed']}")
        
        # Show summary distribution
        distribution = scraper._get_summary_distribution()
        print(f"Summary distribution: {distribution}")
        
    except Exception as e:
        print(f"Error: {e}")
        logger.error(f"Scraping failed: {e}")
        return 1
    
    return 0

if __name__ == "__main__":
    exit_code = asyncio.run(main())
    exit(exit_code) 