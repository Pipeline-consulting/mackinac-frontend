import { formatLocalDate } from './dateUtils';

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

export function formatDocumentBySource(doc_data: DocumentData): FormattedDocument {
  if (!doc_data) {
    throw new Error('Document data is required');
  }

  const baseId = doc_data._id || doc_data.id || 'unknown';
  const baseTitle = doc_data.title || doc_data.section_number || 'Untitled Document';
  
  let content: string;
  let metadata: FormattedDocument['metadata'];

  if (doc_data.source === "Michigan Compiled Laws") {
    // Michigan Compiled Laws format
    // Format content with intelligent line breaks
    let formattedContent = doc_data.content || 'No content available';
    if (formattedContent !== 'No content available') {
      formattedContent = formattedContent
        // Add line breaks before "WHEREAS" clauses (except the first one)
        .replace(/; and WHEREAS,/g, ';\n\nWHEREAS,')
        // Add line breaks before "History:" sections
        .replace(/History:/g, '\n\n**History:**')
        // Add line breaks before major act declarations
        .replace(/(STATE REPTILE|STATE FISH|STATE STONE|STATE GEM)/g, '\n\n**$1**')
        // Add line breaks before "The People of the State of Michigan enact:"
        .replace(/The People of the State of Michigan enact:/g, '\n\n**The People of the State of Michigan enact:**')
        // Add line breaks before "Sec." (section markers)
        .replace(/ Sec\. /g, '\n\nSec. ')
        // Add line breaks before "therefore Resolved"
        .replace(/; therefore Resolved/g, ';\n\ntherefore Resolved');
    }
    
    content = `
# Michigan Compiled Laws

**Title:** ${doc_data.title || 'N/A'}

**Content:**
${formattedContent}
    `.trim();

    metadata = {
      title: baseTitle,
      section_number: doc_data.section_number,
      last_updated: doc_data.scraped_at ? formatLocalDate(doc_data.scraped_at) : undefined,
      effective_status: doc_data.is_repealed ? 'Repealed' : (doc_data.is_active ? 'Active' : 'Unknown'),
      source_url: doc_data.source_url
    };

  } else if (doc_data.source === "Michigan Administrative Code") {
    // Michigan Administrative Code format
    const htmlContent = doc_data.html_content || {};
    content = `
# Michigan Administrative Code

**Department:** ${doc_data.department || 'N/A'}

**Bureau:** ${doc_data.bureau || 'N/A'}

**Title:** ${doc_data.title || 'N/A'}

**Content:**
${htmlContent.text_content || doc_data.content || 'No content available'}

**Effective Period:**
- Start: ${doc_data.start || 'N/A'}
- End: ${doc_data.end || 'N/A'}

**Last Updated:** ${doc_data.last_updated || 'N/A'}
    `.trim();

    metadata = {
      title: baseTitle,
      department: doc_data.department,
      bureau: doc_data.bureau,
      section_number: doc_data.section_number,
      last_updated: doc_data.last_updated,
      effective_status: doc_data.is_repealed ? 'Repealed' : (doc_data.is_active ? 'Active' : 'Unknown'),
      source_url: doc_data.source_url
    };

  } else {
    // Default format for other sources
    content = `
# ${doc_data.source || 'Document'}

**Title:** ${baseTitle}

**Content:**
${doc_data.content || 'No content available'}

**Additional Information:**
${Object.entries(doc_data)
  .filter(([key]) => !['_id', 'id', 'source', 'title', 'content'].includes(key))
  .map(([key, value]) => `**${key.replace(/_/g, ' ').replace(/\b\w/g, l => l.toUpperCase())}:** ${typeof value === 'object' ? JSON.stringify(value, null, 2) : value}`)
  .join('\n\n')}
    `.trim();

    metadata = {
      title: baseTitle,
      department: doc_data.department,
      bureau: doc_data.bureau,
      section_number: doc_data.section_number,
      last_updated: doc_data.last_updated || doc_data.scraped_at ? formatLocalDate(doc_data.last_updated || doc_data.scraped_at!) : undefined,
      effective_status: doc_data.is_repealed ? 'Repealed' : (doc_data.is_active ? 'Active' : 'Unknown'),
      source_url: doc_data.source_url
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
