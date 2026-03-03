import { formatLocalDate } from './dateUtils';
import { constructSourceUrl } from './urlUtils';

interface DocumentData {
  source: string;
  _id?: string;
  title?: string;
  content?: string;
  act_info?: any;
  department?: string;
  bureau?: string;
  html_content?: {
    text_content?: string;
    html_content?: string;
  };
  start?: string;
  end?: string;
  last_updated?: string;
  scraped_at?: string;
  is_active?: boolean;
  is_repealed?: boolean;
  source_url?: string;
  section_number?: string;
  [key: string]: any;
}

interface FormattedDocument {
  id: string;
  source: string;
  content: string;
  raw_data: DocumentData;
  metadata: {
    title: string;
    department?: string;
    bureau?: string;
    section_number?: string;
    last_updated?: string;
    effective_status?: string;
    source_url?: string;
  };
}

export function addParagraphBreaks(text: string, sourceType?: string): string {
  if (!text || text === 'No content available') {
    return text;
  }

  let formatted = text;

  // For MCL documents, preserve original paragraph structure with minimal changes
  if (sourceType === 'Michigan Compiled Laws') {
    // Only add paragraph breaks before key legal markers
    formatted = formatted.replace(/;\s+and\s+Whereas,/gi, '; and\n\nWhereas,');
    formatted = formatted.replace(/;\s+Whereas,/gi, ';\n\nWhereas,');
    formatted = formatted.replace(/([^\n])\s+(Whereas,)/gi, '$1\n\n$2');
    formatted = formatted.replace(/([^\n])\s+(Resolved by the Senate)/gi, '$1\n\n$2');
    
    // Clean up multiple consecutive line breaks (more than 2)
    formatted = formatted.replace(/\n{3,}/g, '\n\n');
    
    return formatted.trim();
  }

  // For other document types, apply original aggressive formatting
  // 0. Normalize whitespace - remove leading spaces from each line while preserving structure
  formatted = formatted.split('\n').map(line => line.trimStart()).join('\n');

  // 1. Add breaks after sentence-ending periods followed by capital letters
  formatted = formatted.replace(/\. ([A-Z])/g, '.\n\n$1');

  // 2. Add breaks before numbered sections
  formatted = formatted.replace(/ (Sec\.|Section) /g, '\n\n$1 ');

  // 3. Add breaks before WHEREAS clauses (after semicolons)
  formatted = formatted.replace(/; WHEREAS,/g, ';\n\nWHEREAS,');
  formatted = formatted.replace(/; and WHEREAS,/g, ';\n\nand WHEREAS,');

  // 4. Add breaks before "therefore Resolved"
  formatted = formatted.replace(/; therefore Resolved/g, ';\n\ntherefore Resolved');

  // 5. Add breaks before and after History sections
  formatted = formatted.replace(/ History:/g, '\n\nHistory:');
  formatted = formatted.replace(/History: ([^\n]+)/g, 'History: $1\n\n');

  // 6. Add breaks before major legal declarations
  formatted = formatted.replace(/(BE IT ENACTED|BE IT RESOLVED|The People of the State of Michigan enact)/g, '\n\n$1');

  // 7. Clean up multiple consecutive line breaks (more than 2)
  formatted = formatted.replace(/\n{3,}/g, '\n\n');

  // 8. Trim any leading/trailing whitespace
  return formatted.trim();
}

export function formatDocumentBySource(doc_data: DocumentData): FormattedDocument {
  if (!doc_data) {
    throw new Error('Document data is required');
  }

  const baseId = doc_data._id || doc_data.id || 'unknown';
  const baseTitle = doc_data.title || doc_data.section_number || 'Untitled Document';
  
  let content: string;
  let metadata: FormattedDocument['metadata'];

  if (doc_data.source === "Michigan Compiled Laws") {
    // Michigan Compiled Laws format - preserve original paragraph structure
    const formattedContent = addParagraphBreaks(doc_data.content || 'No content available', doc_data.source);
    
    content = formattedContent;

    metadata = {
      title: baseTitle,
      section_number: doc_data.section_number,
      last_updated: doc_data.scraped_at ? formatLocalDate(doc_data.scraped_at) : undefined,
      effective_status: doc_data.is_repealed ? 'Repealed' : (doc_data.is_active ? 'Active' : 'Unknown'),
      source_url: constructSourceUrl(doc_data.source, doc_data.section_number, doc_data.source_url)
    };

  } else if (doc_data.source === "Michigan Administrative Code") {
    // Michigan Administrative Code format: use HTML when available for proper rendering
    const htmlContent = doc_data.html_content || {};
    const rawContent = htmlContent.html_content || htmlContent.text_content || doc_data.content || 'No content available';
    
    content = rawContent.trim();

    metadata = {
      title: baseTitle,
      department: doc_data.department,
      bureau: doc_data.bureau,
      section_number: doc_data.section_number,
      last_updated: doc_data.last_updated,
      effective_status: doc_data.is_repealed ? 'Repealed' : (doc_data.is_active ? 'Active' : 'Unknown'),
      source_url: constructSourceUrl(doc_data.source, doc_data.section_number, doc_data.source_url)
    };

  } else {
    // Default format for other sources
    const formattedContent = addParagraphBreaks(doc_data.content || 'No content available');
    
    content = `
# ${doc_data.source || 'Document'}

**Title:** ${baseTitle}

**Content:**
${formattedContent}

**Additional Information:**
${Object.entries(doc_data)
  .filter(([key]) => !['_id', 'id', 'source', 'title', 'content'].includes(key))
  .map(([key, value]) => `**${key.replace(/_/g, ' ').replace(/\b\w/g, l => l.toUpperCase())}:** ${typeof value === 'object' ? JSON.stringify(value, null, 2) : value}`)
  .join('\n\n')}`.trim();

    metadata = {
      title: baseTitle,
      department: doc_data.department,
      bureau: doc_data.bureau,
      section_number: doc_data.section_number,
      last_updated: doc_data.last_updated || doc_data.scraped_at ? formatLocalDate(doc_data.last_updated || doc_data.scraped_at!) : undefined,
      effective_status: doc_data.is_repealed ? 'Repealed' : (doc_data.is_active ? 'Active' : 'Unknown'),
      source_url: constructSourceUrl(doc_data.source, doc_data.section_number, doc_data.source_url)
    };
  }

  return {
    id: String(baseId),
    source: doc_data.source || 'Unknown Source',
    content,
    raw_data: doc_data,
    metadata
  };
}

export function getRawDataFields(doc_data: DocumentData): Array<{key: string, value: any, label: string}> {
  if (!doc_data) {
    return [];
  }

  const fields: Array<{key: string, value: any, label: string}> = [];
  
  // Common fields that should be displayed prominently
  const importantFields = [
    'title', 'section_number', 'department', 'bureau', 'content', 
    'source_url', 'last_updated', 'scraped_at', 'is_active', 'is_repealed'
  ];
  
  // Add important fields first
  importantFields.forEach(field => {
    if (doc_data[field] !== undefined && doc_data[field] !== null && doc_data[field] !== '') {
      fields.push({
        key: field,
        value: doc_data[field],
        label: field.replace(/_/g, ' ').replace(/\b\w/g, l => l.toUpperCase())
      });
    }
  });
  
  // Add other fields
  Object.entries(doc_data).forEach(([key, value]) => {
    if (!importantFields.includes(key) && value !== undefined && value !== null && value !== '') {
      fields.push({
        key,
        value,
        label: key.replace(/_/g, ' ').replace(/\b\w/g, l => l.toUpperCase())
      });
    }
  });
  
  return fields;
}
