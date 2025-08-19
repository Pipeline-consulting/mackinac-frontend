// Table detection and conversion utilities for regulation content

export interface TableData {
  headers: string[];
  rows: string[][];
}

export interface DetectedTable {
  original: string;
  tableData: TableData;
  type: 'fee_schedule' | 'requirements' | 'timeline' | 'penalties' | 'dimensional' | 'generic';
}

// Patterns for detecting tabular data
const TABLE_PATTERNS = {
  // Fee schedules: "Type A: $100, Type B: $150"
  feeSchedule: /([A-Z][^:]+):\s*\$?([\d,]+(?:\.\d{2})?)/g,
  
  // Requirements lists: "Must have: X years experience, Y certifications"
  requirements: /([A-Z][^:]+):\s*([^,\n]+?)(?:,|$|\n)/g,
  
  // Timeline patterns: "Stage 1 (Jan 15): Description"
  timeline: /((?:Stage|Phase|Step)\s*\d+)\s*\(([^)]+)\):\s*([^,\n]+)/g,
  
  // Penalty schedules: "First offense: $500, Second offense: $1000"
  penalties: /(First|Second|Third|Subsequent|Initial)\s+(?:offense|violation):\s*\$?([\d,]+(?:\.\d{2})?)/gi,
  
  // Dimensional specs: "Length: 10 ft, Width: 8 ft"
  dimensional: /([A-Z][^:]+):\s*([\d.]+\s*(?:ft|in|m|cm|mm|yards?|inches?))/g,
  
  // Generic key-value pairs with consistent structure
  genericKeyValue: /([A-Z][^:]+):\s*([^,\n]+?)(?:,(?:\s*and\s*)?|$|\n)/g
};

// Convert text patterns to table data
export function detectAndConvertTables(content: string): DetectedTable[] {
  const tables: DetectedTable[] = [];
  
  // Fee Schedule Detection
  const feeMatches = Array.from(content.matchAll(TABLE_PATTERNS.feeSchedule));
  if (feeMatches.length >= 2) {
    const tableData: TableData = {
      headers: ['License Type', 'Fee'],
      rows: feeMatches.map(match => [match[1].trim(), `$${match[2]}`])
    };
    
    tables.push({
      original: feeMatches.map(m => m[0]).join(', '),
      tableData,
      type: 'fee_schedule'
    });
  }
  
  // Requirements Detection
  const reqMatches = Array.from(content.matchAll(TABLE_PATTERNS.requirements));
  if (reqMatches.length >= 2) {
    const tableData: TableData = {
      headers: ['Requirement', 'Details'],
      rows: reqMatches.map(match => [match[1].trim(), match[2].trim()])
    };
    
    tables.push({
      original: reqMatches.map(m => m[0]).join(', '),
      tableData,
      type: 'requirements'
    });
  }
  
  // Timeline Detection
  const timelineMatches = Array.from(content.matchAll(TABLE_PATTERNS.timeline));
  if (timelineMatches.length >= 2) {
    const tableData: TableData = {
      headers: ['Stage', 'Date', 'Description'],
      rows: timelineMatches.map(match => [match[1].trim(), match[2].trim(), match[3].trim()])
    };
    
    tables.push({
      original: timelineMatches.map(m => m[0]).join(', '),
      tableData,
      type: 'timeline'
    });
  }
  
  // Penalty Detection
  const penaltyMatches = Array.from(content.matchAll(TABLE_PATTERNS.penalties));
  if (penaltyMatches.length >= 2) {
    const tableData: TableData = {
      headers: ['Violation', 'Penalty'],
      rows: penaltyMatches.map(match => [
        `${match[1]} offense`,
        `$${match[2]}`
      ])
    };
    
    tables.push({
      original: penaltyMatches.map(m => m[0]).join(', '),
      tableData,
      type: 'penalties'
    });
  }
  
  // Dimensional Detection
  const dimMatches = Array.from(content.matchAll(TABLE_PATTERNS.dimensional));
  if (dimMatches.length >= 2) {
    const tableData: TableData = {
      headers: ['Specification', 'Measurement'],
      rows: dimMatches.map(match => [match[1].trim(), match[2].trim()])
    };
    
    tables.push({
      original: dimMatches.map(m => m[0]).join(', '),
      tableData,
      type: 'dimensional'
    });
  }
  
  return tables;
}

// Convert detected tables to markdown table format
export function tableToMarkdown(tableData: TableData): string {
  if (!tableData.headers.length || !tableData.rows.length) {
    return '';
  }
  
  let markdown = '| ' + tableData.headers.join(' | ') + ' |\n';
  markdown += '| ' + tableData.headers.map(() => '---').join(' | ') + ' |\n';
  
  for (const row of tableData.rows) {
    markdown += '| ' + row.join(' | ') + ' |\n';
  }
  
  return markdown;
}

// Enhanced content processing
export function enhanceContentWithTables(content: string): string {
  const detectedTables = detectAndConvertTables(content);
  
  if (detectedTables.length === 0) {
    return content;
  }
  
  let enhancedContent = content;
  
  // Replace detected patterns with tables
  for (const table of detectedTables) {
    const tableMarkdown = tableToMarkdown(table.tableData);
    enhancedContent = enhancedContent.replace(table.original, tableMarkdown);
  }
  
  return enhancedContent;
}

// Check if content would benefit from table conversion
export function shouldUseTableView(content: string): boolean {
  const detectedTables = detectAndConvertTables(content);
  return detectedTables.length > 0;
}