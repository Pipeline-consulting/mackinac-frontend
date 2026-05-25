import asyncio
import json
from michigan_legislature_bills import MichiganLegislatureBillsScraper

async def test_scraper(checkbox_name="Bills", date_from=None, date_to=None, max_rows=None):
    """Test the scraper with customizable parameters"""
    scraper = MichiganLegislatureBillsScraper(
        checkbox_name=checkbox_name,
        date_from=date_from,
        date_to=date_to,
        max_rows=max_rows
    )
    
    try:
        await scraper.init_browser()
        
        # Set up search with provided parameters
        await scraper.setup_search_for_bills()
        
        # Test with just first 2 pages or until max_rows is reached
        max_pages = 2
        page_num = 1
        
        while page_num <= max_pages:
            print(f"\nTesting page {page_num}")
            
            # Extract bills from current page
            bills = await scraper.extract_bills_from_page()
            scraper.data.extend(bills)
            
            print(f"Found {len(bills)} bills on page {page_num}")
            print(f"Total scraped rows: {scraper.scraped_rows}")
            
            # Check if max rows reached
            if scraper.max_rows and scraper.scraped_rows >= scraper.max_rows:
                print(f"Reached max rows limit ({scraper.max_rows})")
                break
                
            # Check if no more bills on this page
            if not bills:
                print("No more bills found on current page")
                break
            
            # Show first few results
            for i, bill in enumerate(bills[:3]):
                print(f"\n{i+1}. {bill['bill_number']}")
                print(f"   Title: {bill['title'][:100]}...")
                print(f"   Year: {bill['year']}")
                print(f"   Bill Type: {bill['bill_type']}")
                print(f"   Description: {bill['description'][:150]}...")
                print(f"   Number of summaries: {bill['summary_count']}")
                
                # Show table columns (now as dict)
                print(f"   Table columns: {len(bill.get('table_columns', {}))}")
                print(f"   Has documents list: {'Yes' if bill.get('documents_list') else 'No'}")
                print(f"   Has history list: {'Yes' if bill.get('history_list') else 'No'}")
                print(f"   Has sponsors HTML: {'Yes' if bill.get('sponsors_html') else 'No'}")
                print(f"   Has categories HTML: {'Yes' if bill.get('categories_html') else 'No'}")
                
                if bill['summaries']:
                    print(f"   First summary preview: {bill['summaries'][0][:100]}...")
                if bill['sponsor']:
                    print(f"   Sponsor: {bill['sponsor']}")
                
                # Show table columns (now as dict)
                if bill.get('table_columns'):
                    print(f"   Table columns:")
                    for col_name, col_value in bill['table_columns'].items():
                        print(f"     {col_name}: {col_value[:50]}...")
                
                # Show documents list preview
                documents_list = bill.get('documents_list', [])
                if documents_list:
                    print(f"   Documents list: {len(documents_list)} HTML documents")
                    for i, doc in enumerate(documents_list[:2]):
                        print(f"     Document {i+1}: {doc.get('document_type', 'Unknown')} - {doc.get('url', 'N/A')[:50]}...")
                    
                # Show history list preview
                history_list = bill.get('history_list', [])
                if history_list:
                    print(f"   History list: {len(history_list)} history items")
                    for i, hist in enumerate(history_list[:2]):
                        print(f"     History {i+1}: {hist.get('journal_type', 'Unknown')} - {hist.get('url', 'N/A')[:50]}...")
            
            # Check if there's a next page and we haven't reached max pages
            if page_num < max_pages and await scraper.check_for_next_page():
                # Check if we've reached max rows before going to next page
                if scraper.max_rows and scraper.scraped_rows >= scraper.max_rows:
                    print(f"Reached max rows limit ({scraper.max_rows}), stopping pagination")
                    break
                    
                if await scraper.go_to_next_page():
                    page_num += 1
                    await asyncio.sleep(2)  # Small delay between pages
                    continue
                else:
                    print("Could not navigate to next page")
                    break
            else:
                print("Reached max pages or no more pages")
                break
        
        print(f"\nTest completed!")
        print(f"Total bills collected: {len(scraper.data)}")
        print(f"Total rows scraped: {scraper.scraped_rows}")
        print(f"Max rows limit: {scraper.max_rows}")
        
        # Calculate statistics
        total_summaries = sum(bill.get("summary_count", 0) for bill in scraper.data)
        bills_with_summaries = sum(1 for bill in scraper.data if bill.get('summary_count', 0) > 0)
        bills_with_descriptions = sum(1 for bill in scraper.data if bill.get('description'))
        bills_with_documents = sum(1 for bill in scraper.data if bill.get('documents_list'))
        bills_with_history = sum(1 for bill in scraper.data if bill.get('history_list'))
        bills_with_sponsors = sum(1 for bill in scraper.data if bill.get('sponsors_html'))
        bills_with_categories = sum(1 for bill in scraper.data if bill.get('categories_html'))
        
        print(f"Total summaries extracted: {total_summaries}")
        print(f"Bills with summaries: {bills_with_summaries}")
        print(f"Bills with descriptions: {bills_with_descriptions}")
        print(f"Bills with documents list: {bills_with_documents}")
        print(f"Bills with history list: {bills_with_history}")
        print(f"Bills with sponsors HTML: {bills_with_sponsors}")
        print(f"Bills with categories HTML: {bills_with_categories}")
        print(f"Average summaries per bill: {total_summaries / len(scraper.data) if scraper.data else 0:.2f}")
        
        # Show bill types
        bill_types = {}
        for bill in scraper.data:
            bill_type = bill.get('bill_type', 'Unknown')
            bill_types[bill_type] = bill_types.get(bill_type, 0) + 1
        
        print(f"Bill types found: {bill_types}")
        
        # Show years
        years = {}
        for bill in scraper.data:
            year = bill.get('year', 'Unknown')
            years[year] = years.get(year, 0) + 1
        
        print(f"Years found: {years}")
        
        # Show summary distribution
        summary_distribution = {}
        for bill in scraper.data:
            count = bill.get('summary_count', 0)
            summary_distribution[str(count)] = summary_distribution.get(str(count), 0) + 1
        
        print(f"Summary distribution: {summary_distribution}")
        
        # Show table columns distribution
        table_columns_distribution = {}
        for bill in scraper.data:
            count = len(bill.get('table_columns', {}))
            table_columns_distribution[str(count)] = table_columns_distribution.get(str(count), 0) + 1
        
        print(f"Table columns distribution: {table_columns_distribution}")
        
        # Save test results
        test_filename = f"test_michigan_legislature_bills_{checkbox_name.lower().replace(' ', '_')}_sample.json"
        test_data = {
            "metadata": {
                "test_run": True,
                "search_parameters": {
                    "checkbox_name": checkbox_name,
                    "date_from": date_from,
                    "date_to": date_to,
                    "max_rows": max_rows,
                    "scraped_rows": scraper.scraped_rows
                },
                "pages_tested": page_num,
                "total_bills": len(scraper.data),
                "total_summaries": total_summaries,
                "bills_with_summaries": bills_with_summaries,
                "bills_with_descriptions": bills_with_descriptions,
                "bills_with_documents": bills_with_documents,
                "bills_with_history": bills_with_history,
                "bills_with_sponsors": bills_with_sponsors,
                "bills_with_categories": bills_with_categories,
                "average_summaries_per_bill": total_summaries / len(scraper.data) if scraper.data else 0,
                "bill_types": bill_types,
                "years": years,
                "summary_distribution": summary_distribution,
                "table_columns_distribution": table_columns_distribution
            },
            "bills": scraper.data
        }
        
        with open(test_filename, 'w', encoding='utf-8') as f:
            json.dump(test_data, f, indent=2, ensure_ascii=False)
        
        print(f"\nTest data saved to: {test_filename}")
        
    except Exception as e:
        print(f"Error during test: {e}")
        import traceback
        traceback.print_exc()
    finally:
        await scraper.close_browser()

async def test_single_table_row(checkbox_name="Bills", date_from=None, date_to=None):
    """Test extracting data from just one table row for quick testing"""
    scraper = MichiganLegislatureBillsScraper(
        checkbox_name=checkbox_name,
        date_from=date_from,
        date_to=date_to,
        max_rows=1  # Only extract one row
    )
    
    try:
        await scraper.init_browser()
        
        # Set up search with provided parameters
        await scraper.setup_search_for_bills()
        
        print(f"Testing single table row extraction for {checkbox_name}...")
        
        # Wait for results table to be present
        try:
            await scraper.page.wait_for_selector('table', timeout=10000)
        except Exception as e:
            print(f"No results table found: {e}")
            return
        
        # Find the first result row (skip header row)
        rows = await scraper.page.locator('table tbody tr').all()
        
        if not rows:
            print("No data rows found in table")
            return
        
        print(f"Found {len(rows)} total rows, processing first row...")
        
        # Extract data from just the first row
        first_row = rows[0]
        bill_data = await scraper.extract_bill_data(first_row)
        
        if bill_data:
            print(f"\nSingle bill extracted: {bill_data['bill_number']}")
            print(f"Bill URL: {bill_data['bill_url']}")
            
            # Display detailed information
            print(f"\n=== BILL DETAILS ===")
            print(f"Bill Number: {bill_data['bill_number']}")
            print(f"Bill Type: {bill_data['bill_type']}")
            print(f"Year: {bill_data['year']}")
            print(f"Title: {bill_data['title']}")
            print(f"Description: {bill_data['description'][:200]}...")
            print(f"Sponsor: {bill_data.get('sponsor', 'N/A')}")
            print(f"Status: {bill_data.get('status', 'N/A')}")
            
            print(f"\n=== TABLE COLUMNS ===")
            table_columns = bill_data.get('table_columns', {})
            print(f"Number of columns: {len(table_columns)}")
            for col_name, col_value in table_columns.items():
                print(f"{col_name}: {col_value[:100]}...")
            
            print(f"\n=== SUMMARIES ===")
            summaries = bill_data.get('summaries', [])
            print(f"Number of summaries: {len(summaries)}")
            for i, summary in enumerate(summaries):
                print(f"Summary {i+1}: {summary[:150]}...")
            
            print(f"\n=== HTML SECTIONS ===")
            print(f"Documents List: {'Yes' if bill_data.get('documents_list') else 'No'}")
            print(f"History List: {'Yes' if bill_data.get('history_list') else 'No'}")
            print(f"Sponsors HTML: {'Yes' if bill_data.get('sponsors_html') else 'No'}")
            print(f"Categories HTML: {'Yes' if bill_data.get('categories_html') else 'No'}")
            
            # Show HTML previews
            if bill_data.get('sponsors_html'):
                print(f"\n=== SPONSORS HTML PREVIEW ===")
                print(f"{bill_data['sponsors_html'][:400]}...")
            
            if bill_data.get('categories_html'):
                print(f"\n=== CATEGORIES HTML PREVIEW ===")
                print(f"{bill_data['categories_html'][:400]}...")
            
            # Show new lists
            documents_list = bill_data.get('documents_list', [])
            history_list = bill_data.get('history_list', [])
            
            print(f"\n=== DOCUMENTS LIST ===")
            print(f"Number of HTML documents: {len(documents_list)}")
            for i, doc in enumerate(documents_list):
                print(f"Document {i+1}:")
                print(f"  URL: {doc.get('url', 'N/A')}")
                print(f"  Type: {doc.get('document_type', 'N/A')}")
                print(f"  Extension: {doc.get('file_extension', 'N/A')}")
                print(f"  Link Text: {doc.get('link_text', 'N/A')}")
                print(f"  Has Content: {'Yes' if doc.get('html_content') else 'No'}")
                if doc.get('error'):
                    print(f"  Error: {doc['error']}")
            
            print(f"\n=== HISTORY LIST ===")
            print(f"Number of history items: {len(history_list)}")
            for i, hist in enumerate(history_list):
                print(f"History {i+1}:")
                print(f"  URL: {hist.get('url', 'N/A')}")
                print(f"  Journal Type: {hist.get('journal_type', 'N/A')}")
                print(f"  Date: {hist.get('date', 'N/A')}")
                print(f"  Link Text: {hist.get('link_text', 'N/A')}")
                print(f"  Has Content: {'Yes' if hist.get('html_content') else 'No'}")
                if hist.get('error'):
                    print(f"  Error: {hist['error']}")
            
            # Save single bill test results
            test_filename = f"test_single_table_row_{checkbox_name.lower().replace(' ', '_')}.json"
            test_data = {
                "metadata": {
                    "test_run": True,
                    "test_type": "single_table_row",
                    "search_parameters": {
                        "checkbox_name": checkbox_name,
                        "date_from": date_from,
                        "date_to": date_to,
                        "max_rows": 1
                    },
                    "total_bills": 1,
                    "scraped_at": bill_data['scraped_at']
                },
                "bill": bill_data
            }
            
            with open(test_filename, 'w', encoding='utf-8') as f:
                json.dump(test_data, f, indent=2, ensure_ascii=False)
            
            print(f"\nSingle bill test data saved to: {test_filename}")
        else:
            print("Failed to extract bill data from first row")
        
    except Exception as e:
        print(f"Error during single table row test: {e}")
        import traceback
        traceback.print_exc()
    finally:
        await scraper.close_browser()

async def test_single_bill_extraction():
    """Test extracting data from a single bill for debugging"""
    scraper = MichiganLegislatureBillsScraper()
    
    try:
        await scraper.init_browser()
        await scraper.setup_search_for_bills()
        
        # Get the first bill from the first page
        bills = await scraper.extract_bills_from_page()
        
        if bills:
            first_bill = bills[0]
            print("First bill details:")
            print(json.dumps(first_bill, indent=2, ensure_ascii=False))
            
            # Test getting detailed info for this bill
            if first_bill.get('bill_url'):
                print(f"\nTesting detailed info extraction for: {first_bill['bill_url']}")
                
                # Test individual extraction methods
                bill_page = await scraper.browser.new_page()
                await bill_page.goto(first_bill['bill_url'], timeout=30000)
                await bill_page.wait_for_load_state('networkidle')
                
                print("\nTesting individual extraction methods:")
                
                # Test documents extraction
                documents_html = await scraper.extract_documents_html(bill_page)
                print(f"Documents HTML length: {len(documents_html) if documents_html else 0}")
                if documents_html:
                    print(f"Documents HTML preview: {documents_html[:200]}...")
                
                # Test history extraction
                history_html = await scraper.extract_history_html(bill_page)
                print(f"History HTML length: {len(history_html) if history_html else 0}")
                if history_html:
                    print(f"History HTML preview: {history_html[:200]}...")
                
                # Test sponsors extraction
                sponsors_html = await scraper.extract_sponsors_html(bill_page)
                print(f"Sponsors HTML length: {len(sponsors_html) if sponsors_html else 0}")
                if sponsors_html:
                    print(f"Sponsors HTML preview: {sponsors_html[:200]}...")
                
                # Test categories extraction
                categories_html = await scraper.extract_categories_html(bill_page)
                print(f"Categories HTML length: {len(categories_html) if categories_html else 0}")
                if categories_html:
                    print(f"Categories HTML preview: {categories_html[:200]}...")
                
                # Test summaries extraction
                summaries = await scraper.get_bill_summary_from_page(bill_page)
                print(f"Number of summaries found: {len(summaries) if summaries else 0}")
                if summaries:
                    for i, summary in enumerate(summaries):
                        print(f"Summary {i+1} preview: {summary[:200]}...")
                
                await bill_page.close()
        else:
            print("No bills found on first page")
            
    except Exception as e:
        print(f"Error during single bill test: {e}")
        import traceback
        traceback.print_exc()
    finally:
        await scraper.close_browser()

async def test_detailed_info_extraction():
    """Test the detailed info extraction method directly"""
    scraper = MichiganLegislatureBillsScraper()
    
    try:
        await scraper.init_browser()
        await scraper.setup_search_for_bills()
        
        # Get the first bill from the first page
        bills = await scraper.extract_bills_from_page()
        
        if bills:
            first_bill = bills[0]
            print(f"Testing detailed info extraction for: {first_bill['bill_number']}")
            print(f"Bill URL: {first_bill['bill_url']}")
            
            # Test the get_bill_detailed_info method
            detailed_info = await scraper.get_bill_detailed_info(first_bill['bill_url'])
            
            print(f"\nDetailed info extracted:")
            print(f"  Documents HTML: {'Yes' if detailed_info.get('documents_html') else 'No'}")
            print(f"  History HTML: {'Yes' if detailed_info.get('history_html') else 'No'}")
            print(f"  Sponsors HTML: {'Yes' if detailed_info.get('sponsors_html') else 'No'}")
            print(f"  Categories HTML: {'Yes' if detailed_info.get('categories_html') else 'No'}")
            print(f"  Summaries: {len(detailed_info.get('summaries', []))}")
            
            # Show previews
            for key, value in detailed_info.items():
                if isinstance(value, str) and len(value) > 0:
                    print(f"\n{key} preview:")
                    print(f"  {value[:300]}...")
                elif isinstance(value, list):
                    print(f"\n{key} ({len(value)} items):")
                    for i, item in enumerate(value[:2]):
                        print(f"  {i+1}. {item[:200]}...")
        else:
            print("No bills found on first page")
            
    except Exception as e:
        print(f"Error during detailed info test: {e}")
        import traceback
        traceback.print_exc()
    finally:
        await scraper.close_browser()

if __name__ == "__main__":
    print("Michigan Legislature Bills Scraper Test")
    print("=" * 50)
    
    # Choose test mode
    test_mode = input("Choose test mode:\n1. Test multiple pages with parameters (default)\n2. Test single bill extraction\n3. Test detailed info extraction\n4. Test single table row with parameters\nEnter 1, 2, 3, or 4: ").strip()
    
    if test_mode in ["1", "4", ""]:
        # Get parameters
        print("\nEnter search parameters (press Enter to use default):")
        checkbox_name = input("Checkbox name [Bills]: ").strip() or "Bills"
        date_from = input("Date from (YYYY-MM-DD) [2025-07-14]: ").strip() or "2025-07-14"
        date_to = input("Date to (YYYY-MM-DD) [leave empty]: ").strip() or None
        max_rows_input = input("Max rows to scrape [10]: ").strip() or "10"
        
        try:
            max_rows = int(max_rows_input) if max_rows_input else None
        except ValueError:
            max_rows = 10
        
        print(f"\nTesting with parameters:")
        print(f"  Checkbox: {checkbox_name}")
        print(f"  Date From: {date_from}")
        print(f"  Date To: {date_to}")
        print(f"  Max Rows: {max_rows}")
        print()
        
        if test_mode == "4":
            asyncio.run(test_single_table_row(checkbox_name, date_from, date_to))
        else:
            asyncio.run(test_scraper(checkbox_name, date_from, date_to, max_rows))
    
    elif test_mode == "2":
        asyncio.run(test_single_bill_extraction())
    elif test_mode == "3":
        asyncio.run(test_detailed_info_extraction())
    else:
        asyncio.run(test_scraper()) 