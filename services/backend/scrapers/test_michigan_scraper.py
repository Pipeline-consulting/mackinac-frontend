import asyncio
import json
from michigan_admin_code import MichiganAdminCodeScraper

async def test_scraper():
    """Test the scraper with just one department"""
    scraper = MichiganAdminCodeScraper()
    
    try:
        await scraper.init_browser()
        
        # Get all departments first
        departments = await scraper.get_departments()
        print(f"Found {len(departments)} departments:")
        for i, dept in enumerate(departments, 1):
            print(f"{i}. {dept}")
        
        # Test with just the first department
        test_department = departments[0]  # Agriculture and Rural Development
        print(f"\nTesting with department: {test_department}")
        
        # Get admin codes for this department
        department_data = await scraper.get_admin_codes_for_department(test_department)
        
        print(f"\nResults for {test_department}:")
        print(f"Total admin codes: {len(department_data['admin_codes'])}")
        
        # Show first few results
        for i, code in enumerate(department_data['admin_codes'][:3]):
            print(f"\n{i+1}. {code['title']}")
            print(f"   Bureau: {code['bureau']}")
            print(f"   Start: {code['start']}")
            print(f"   End: {code['end']}")
            print(f"   Last Updated: {code['last_updated']}")
            print(f"   Has HTML Content: {len(code['html_content'].get('text_content', '')) > 0}")
        
        # Save test results
        test_filename = f"test_michigan_admin_code_{test_department.replace(' ', '_').replace(',', '')}.json"
        with open(test_filename, 'w', encoding='utf-8') as f:
            json.dump(department_data, f, indent=2, ensure_ascii=False)
        
        print(f"\nTest data saved to: {test_filename}")
        
    except Exception as e:
        print(f"Error: {e}")
        import traceback
        traceback.print_exc()
    finally:
        await scraper.close_browser()

if __name__ == "__main__":
    asyncio.run(test_scraper()) 