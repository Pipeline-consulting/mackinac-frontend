# Michigan Legislature Bills Scraper

This scraper extracts Michigan Legislature bills from https://legislature.mi.gov/Search/LegDocSearch using Playwright. It is fully parameterized and supports flexible search criteria, row limits, and command-line usage.

## Features
- Scrape any document type (Bills, Resolutions, Public Acts, etc.) by specifying the checkbox name
- Filter by date range (start and end date)
- Limit the number of table rows to scrape
- Extracts all HTML documents (skips PDFs)
- Extracts individual document and history items as lists
- Table columns are output as a dictionary with proper column names
- Stores search parameters in output metadata
- Supports headless mode and verbose logging
- Clean, production-ready JSON output

## Installation

1. Install dependencies (requires Python 3.8+):
   ```bash
   pip install playwright
   playwright install
   ```
   Or use Poetry:
   ```bash
   poetry install
   poetry run playwright install
   ```

2. (Optional) Install other dependencies as listed in `pyproject.toml` or `requirements.txt`.

## Usage

### Command Line

Run the scraper with custom parameters:

```bash
python michigan_legislature_bills.py [OPTIONS]
```

#### Options
- `--checkbox` or `--checkbox-name`  
  Document type to scrape (e.g., 'Bills', 'Resolutions', 'Public Acts'). Default: 'Bills'
- `--date-from`  
  Start date for filtering (YYYY-MM-DD format, e.g., '2025-07-14')
- `--date-to`  
  End date for filtering (YYYY-MM-DD format, e.g., '2025-07-20')
- `--max-rows`  
  Maximum number of table rows to scrape (default: no limit)
- `--output-file`  
  Output filename (default: auto-generated with timestamp)
- `--headless`  
  Run browser in headless mode (default: False)
- `--verbose` or `-v`  
  Enable verbose logging
- `-h`, `--help`  
  Show help message and exit

#### Examples

- Scrape 10 Bills from July 14, 2025:
  ```bash
  python michigan_legislature_bills.py --checkbox "Bills" --date-from "2025-07-14" --max-rows 10
  ```
- Scrape Resolutions from a date range:
  ```bash
  python michigan_legislature_bills.py --checkbox "Resolutions" --date-from "2025-01-01" --date-to "2025-12-31" --max-rows 5
  ```
- Run in headless mode with verbose logging:
  ```bash
  python michigan_legislature_bills.py --checkbox "Bills" --date-from "2025-07-14" --max-rows 3 --headless --verbose
  ```
- Save to a specific output file:
  ```bash
  python michigan_legislature_bills.py --checkbox "Bills" --date-from "2025-07-14" --max-rows 5 --output-file "bills_sample.json"
  ```

### Programmatic Usage

```python
from michigan_legislature_bills import MichiganLegislatureBillsScraper

scraper = MichiganLegislatureBillsScraper(
    checkbox_name="Bills",
    date_from="2025-07-14",
    date_to="2025-07-20",
    max_rows=10
)
data = await scraper.scrape_all_bills()
scraper.save_to_json("my_bills.json")
```

### Output

The output JSON includes metadata with search parameters and a list of bills. Example:

```json
{
  "metadata": {
    "scraper_version": "2.1",
    "scraped_at": "2025-07-17T20:46:38.250209",
    "search_parameters": {
      "checkbox_name": "Bills",
      "date_from": "2025-07-14",
      "date_to": null,
      "max_rows": 3,
      "scraped_rows": 3
    },
    ...
  },
  "bills": [
    {
      "bill_number": "SB 0480 of 2025",
      "table_columns": { ... },
      "documents_list": [ ... ],
      "history_list": [ ... ],
      ...
    }
  ]
}
```

### Testing

Run the test script interactively:
```bash
python test_michigan_legislature_bills.py
```
You will be prompted for parameters and test mode.

## Exit Conditions
- Stops when the specified `--max-rows` is reached
- Stops when no more bills are found
- Stops when no more pages are available

## Notes
- Only HTML documents are extracted (PDFs are skipped)
- Table columns are always output as a dictionary with named keys
- All search parameters are stored in the output metadata for traceability

## License
MIT 