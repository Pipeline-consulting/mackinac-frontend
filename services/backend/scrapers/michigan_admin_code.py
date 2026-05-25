import asyncio
import argparse
import logging
from urllib.parse import urlencode, quote
from playwright.async_api import async_playwright
from datetime import datetime
import os
from pymongo import MongoClient
from utils import clean_pdf_html
from dotenv import load_dotenv

# Configure logging
logging.basicConfig(
    level=logging.INFO, format="%(asctime)s - %(levelname)s - %(message)s"
)
logger = logging.getLogger(__name__)

load_dotenv()


class MichiganAdminCodeScraper:
    def __init__(self, headless: bool = True):
        self.base_url = "https://ars.apps.lara.state.mi.us"
        self.main_page = f"{self.base_url}/AdminCode/AdminCode"
        self.browser = None
        self.page = None
        self.data = []
        self.headless = headless
        self.run_id = datetime.utcnow().strftime("%Y%m%d_%H%M%S")
        self.total_pages_scraped = 0
        self.total_admin_codes = 0

        mongo_conn = os.getenv("MONGO_CONN")
        mongo_db_name = os.getenv("MONGO_DB_NAME", "mackinac")
        if not mongo_conn:
            raise ValueError("Missing MONGO_CONN environment variable.")
        self.mongo_client = MongoClient(mongo_conn)
        self.mongo_db = self.mongo_client[mongo_db_name]
        self.raw_collection = self.mongo_db["raw_scrapped_data"]

    async def init_browser(self):
        """Initialize the browser and page"""
        self.playwright = await async_playwright().start()
        self.browser = await self.playwright.chromium.launch(headless=self.headless)
        self.page = await self.browser.new_page()
        logger.info("Browser initialized")

    async def close_browser(self):
        """Close the browser"""
        if self.browser:
            await self.browser.close()
        if self.playwright:
            await self.playwright.stop()
        if self.mongo_client:
            self.mongo_client.close()
        logger.info("Browser closed")

    def save_page_to_mongo(
        self, department: str, page_num: int, rows: list, pagination_info: str | None
    ):
        document = {
            "run_id": self.run_id,
            "source": "michigan_admin_code",
            "scraped_at": datetime.utcnow(),
            "department": department,
            "page_num": page_num,
            "rows_count": len(rows),
            "pagination_info": pagination_info,
            "admin_codes": rows,
        }
        self.raw_collection.insert_one(document)

    async def get_departments(self):
        """Extract all department names from the dropdown"""
        logger.info("Fetching departments...")
        await self.page.goto(self.main_page)

        # Wait for the page to load
        await self.page.wait_for_load_state("networkidle")

        # The debug script showed that the website uses actual HTML select elements
        try:
            # Wait for select elements to be present
            await self.page.wait_for_selector("select", timeout=10000)

            # Get all select elements
            select_elements = await self.page.query_selector_all("select")
            logger.info(f"Found {len(select_elements)} select elements")

            # Find the department select (should be the first one with many options)
            for i, select_elem in enumerate(select_elements):
                options = await select_elem.query_selector_all("option")
                logger.info(f"Select element {i} has {len(options)} options")

                # Check if this looks like the department dropdown (many options)
                if len(options) > 10:
                    departments = []
                    for option in options:
                        text = await option.inner_text()

                        # Skip empty or "Select Department" options
                        if text and text.strip() not in ["Select Department", ""]:
                            departments.append(text.strip())

                    if departments:
                        logger.info(
                            f"Found {len(departments)} departments from select element {i}"
                        )
                        return departments

            raise Exception("Could not find department select with options")

        except Exception as e:
            logger.error(f"Error extracting departments: {e}")
            raise Exception("Could not extract department options")

    async def get_admin_codes_for_department(self, department):
        """Get all admin codes for a specific department"""
        logger.info(f"Processing department: {department}")

        # Construct the search URL
        search_url = f"{self.base_url}/AdminCode/DeptBureauAdminCode?{urlencode({'Department': department, 'Bureau': 'All'})}"

        try:
            await self.page.goto(search_url)
            await self.page.wait_for_selector("table", timeout=10000)

            department_data = {"department": department, "admin_codes": []}

            # Get pagination info
            pagination_info = await self.page.text_content('div[role="status"]')
            logger.info(f"Pagination info: {pagination_info}")

            # Process all pages
            page_num = 1
            while True:
                logger.info(f"Processing page {page_num} for {department}")

                # Extract table data from current page
                rows = await self.extract_table_data()

                # Get HTML content for each row
                for row in rows:
                    html_content = await self.get_html_content(row["admin_code_file"])
                    row["html_content"] = html_content
                    department_data["admin_codes"].append(row)

                self.save_page_to_mongo(department, page_num, rows, pagination_info)
                self.total_pages_scraped += 1
                self.total_admin_codes += len(rows)

                # Check if there's a next page
                next_button = await self.page.query_selector('a:has-text("Next")')
                if next_button:
                    # Check if next button is disabled
                    is_disabled = await next_button.get_attribute("class")
                    if "disabled" in (is_disabled or ""):
                        break

                    # Click next page
                    await next_button.click()
                    await self.page.wait_for_load_state("networkidle")
                    page_num += 1
                else:
                    break

            logger.info(
                f"Completed {department}: {len(department_data['admin_codes'])} admin codes"
            )
            return department_data

        except Exception as e:
            logger.error(f"Error processing department {department}: {e}")
            return {"department": department, "admin_codes": [], "error": str(e)}

    async def extract_table_data(self):
        """Extract data from the current table page"""
        rows = []

        # Wait for table to be present
        await self.page.wait_for_selector("table tbody tr", timeout=5000)

        # Get all data rows (skip header)
        table_rows = await self.page.query_selector_all("table tbody tr")

        for row in table_rows:
            cells = await row.query_selector_all("td")
            if len(cells) >= 6:  # Ensure we have all expected columns
                bureau = await cells[0].text_content()
                title = await cells[1].text_content()
                start = await cells[2].text_content()
                end = await cells[3].text_content()
                admin_code_file = await cells[4].text_content()
                last_updated = await cells[5].text_content()

                # Extract filename from admin code file cell
                filename = await self.extract_filename(cells[4])

                row_data = {
                    "bureau": bureau.strip() if bureau else "",
                    "title": title.strip() if title else "",
                    "start": start.strip() if start else "",
                    "end": end.strip() if end else "",
                    "admin_code_file": (
                        admin_code_file.strip() if admin_code_file else ""
                    ),
                    "filename": filename,
                    "last_updated": last_updated.strip() if last_updated else "",
                }
                rows.append(row_data)

        return rows

    async def extract_filename(self, cell):
        """Extract filename from admin code file cell"""
        try:
            # Look for HTML link
            html_link = await cell.query_selector('a[href*="ReturnHTML=True"]')
            if html_link:
                href = await html_link.get_attribute("href")
                # Extract filename from URL
                if "FileName=" in href:
                    filename = href.split("FileName=")[1].split("&")[0]
                    return filename
        except Exception as e:
            logger.warning(f"Error extracting filename: {e}")
        return None

    async def get_html_content(self, admin_code_file):
        """Get HTML content for an admin code file"""
        try:
            # Find the filename in the admin_code_file text
            filename = None
            if ".pdf" in admin_code_file:
                # Extract filename from the text
                lines = admin_code_file.split("\n")
                for line in lines:
                    if ".pdf" in line and "HTML" not in line:
                        filename = line.strip()
                        break

            if not filename:
                logger.warning(f"Could not extract filename from: {admin_code_file}")
                return ""

            # Construct HTML URL
            html_url = f"{self.base_url}/AdminCode/DownloadAdminCodeFile?FileName={quote(filename)}&ReturnHTML=True"

            # Create a new page for HTML content to avoid interfering with main page
            html_page = await self.browser.new_page()

            try:
                await html_page.goto(html_url, timeout=30000)
                await html_page.wait_for_load_state("networkidle")

                # Get the HTML content
                raw_html_content = await html_page.content()
                html_content = clean_pdf_html(raw_html_content)

                # Extract text content from body
                body_text = await html_page.text_content("body")

                return {
                    "html_content": html_content,
                    "text_content": body_text.strip() if body_text else "",
                }

            finally:
                await html_page.close()

        except Exception as e:
            logger.error(f"Error getting HTML content for {admin_code_file}: {e}")
            return {"html_content": "", "text_content": "", "error": str(e)}

    async def scrape_all_departments(self):
        """Main scraping function to process all departments"""
        logger.info("Starting Michigan Administrative Code scraper...")

        try:
            await self.init_browser()

            # Get all departments
            departments = await self.get_departments()

            # Process each department
            for i, department in enumerate(departments[:1], 1):
                logger.info(
                    f"Processing department {i}/{len(departments)}: {department}"
                )

                department_data = await self.get_admin_codes_for_department(department)
                self.data.append(department_data)

                # Add a small delay between departments to be respectful
                await asyncio.sleep(2)

            logger.info("Scraping completed successfully!")
            return self.data

        except Exception as e:
            logger.error(f"Error during scraping: {e}")
            raise
        finally:
            await self.close_browser()


async def main():
    """Main function to run the scraper"""
    parser = argparse.ArgumentParser(
        description="Scrape Michigan Administrative Code data."
    )
    parser.add_argument(
        "--headless",
        action=argparse.BooleanOptionalAction,
        default=True,
        help="Run browser in headless mode (default: true). Use --no-headless to show the browser.",
    )
    args = parser.parse_args()

    scraper = MichiganAdminCodeScraper(headless=args.headless)

    try:
        # Run the scraper
        data = await scraper.scrape_all_departments()

        print("\nScraping completed!")
        print(f"Total departments processed: {len(data)}")
        print(f"Total pages scraped: {scraper.total_pages_scraped}")
        print(f"Total admin codes: {scraper.total_admin_codes}")
        print(
            f"MongoDB collection: {os.getenv('MONGO_DB_NAME', 'mackinac')}.raw_scrapped_data"
        )
        print(f"Run ID: {scraper.run_id}")

    except Exception as e:
        print(f"Error: {e}")
        logger.error(f"Scraping failed: {e}")


if __name__ == "__main__":
    asyncio.run(main())
