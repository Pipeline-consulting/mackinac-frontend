import { formatLocalDate } from './dateUtils';
import { constructSourceUrl, httpUrlOrUndefined } from './urlUtils';
import {
  formatFiscalAnalysisBody,
  isFiscalAnalysisDocument,
  resolveFiscalAnalysisTitle,
} from './formatFiscalAnalysis';
import { formatBillBody, isBillDocument } from './formatBillDocument';
import { formatAgOpinionText, isAgOpinionDocument } from './formatAgOpinion';
import { formatCourtOpinionText, isCourtOpinionDocument } from './formatCourtOpinion';
import { firstAuthorNames, isMissingValue } from './authors';
import { mackinacArticleText } from './mackinacArticleBody';
import { SESSION_LAWS_SOURCE } from './nonCurrent';

interface DocumentData {
  source: string;
  _id?: string;
  title?: string;
  content?: string;
  act_info?: any;
  department?: string;
  bureau?: string;
  html_content?: string | {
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
  article_name?: string;
  article_number?: string;
  article_title?: string;
  section_id?: string | number;
  proposal_id?: string | number;
  text_content?: string;
  authorlist?: string | string[];
  medialist?: string | string[];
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
    rule_start?: string;
    rule_end?: string;
    article_name?: string;
    article_number?: string;
    article_title?: string;
    section_id?: string;
    proposal_id?: string;
    last_updated?: string;
    effective_status?: string;
    source_url?: string;
    authors?: string[];
  };
}

function hasValue(value: unknown): boolean {
  if (value === null || value === undefined) return false;
  if (typeof value === 'string') return value.trim().length > 0;
  if (Array.isArray(value)) return value.length > 0;
  if (typeof value === 'object') return Object.keys(value as Record<string, unknown>).length > 0;
  return true;
}

function pickFirst<T>(...values: T[]): T | undefined {
  for (const value of values) {
    if (hasValue(value)) return value;
  }
  return undefined;
}

/**
 * Ingestion and storage fields no viewer should print: ids, hashes, run ids,
 * timestamps, and the nested copy of the whole record.
 */
const INTERNAL_FIELD =
  /^(?:_?id|raw_data|html_content|text_content|chunk_count|index_url|document_type|is_active|is_repealed|source_id|content_hash|scraped_run_id|created_at|updated_at|scraped_at)$/;

function normalizeSource(source?: string): string {
  return (source || '').trim().toLowerCase();
}

function isMCLSource(docData: DocumentData): boolean {
  const source = normalizeSource(docData.source);
  return (
    source.includes('michigan compiled laws') ||
    source === 'mcl' ||
    source.includes('compiled laws')
  );
}

function isMACSource(docData: DocumentData): boolean {
  const source = normalizeSource(docData.source);
  return (
    source.includes('michigan administrative code') ||
    source === 'mac' ||
    source.includes('administrative code')
  );
}

function isMichiganConstitutionArchiveSource(docData: DocumentData): boolean {
  const source = normalizeSource(docData.source);
  return (
    source.includes('michigan constitution archive') ||
    (hasValue(docData.article_name) && hasValue(docData.article_title))
  );
}

function isMackinacWebsiteSource(docData: DocumentData): boolean {
  const source = normalizeSource(docData.source);
  return source.includes('mackinac website');
}

function normalizeMediaList(value: unknown): string[] {
  if (!hasValue(value)) return [];
  if (Array.isArray(value)) {
    return value
      .map(item => (typeof item === 'string' ? item.trim() : ''))
      .filter(item => item.length > 0);
  }
  if (typeof value === 'string') {
    return value
      .split(/[\s,;]+/)
      .map(item => item.trim())
      .filter(item => item.length > 0);
  }
  return [];
}

const MACKINAC_BASE_URL = 'https://www.mackinac.org';

function resolveMackinacMediaUrls(html: string, mediaList: string[]): string {
  if (!html) return html;

  const lookup = new Map<string, string>();
  for (const url of mediaList) {
    try {
      const parsed = new URL(url);
      lookup.set(parsed.pathname, url);
    } catch {
      lookup.set(url, url);
    }
  }

  return html.replace(/(<img\b[^>]*\bsrc\s*=\s*["'])([^"']+)(["'])/gi, (_match, prefix, src, suffix) => {
    if (/^https?:\/\//i.test(src) || src.startsWith('data:')) {
      return `${prefix}${src}${suffix}`;
    }

    const normalizedSrc = src.startsWith('/') ? src : `/${src}`;
    const matched = lookup.get(normalizedSrc);
    const resolved = matched || `${MACKINAC_BASE_URL}${normalizedSrc}`;
    return `${prefix}${resolved}${suffix}`;
  });
}

function cleanConstitutionContent(content?: string): string {
  if (!content) return '';
  return content
    .replace(/^\s*\{\s*/, '')
    .trim();
}

function parseWrappedActInfo(rawActInfo: string): Record<string, string> {
  const parsed: Record<string, string> = {};
  const keyValuePattern = /['"]([^'"]+)['"]\s*:\s*['"]([^'"]*)['"]/g;

  let match = keyValuePattern.exec(rawActInfo);
  while (match) {
    parsed[match[1]] = match[2];
    match = keyValuePattern.exec(rawActInfo);
  }

  return parsed;
}

function extractWrappedMCLContent(raw: string): {
  title?: string;
  content?: string;
  actInfo?: Record<string, string>;
} | null {
  if (!raw) return null;

  const looksWrapped =
    /source:\s*michigan compiled laws/i.test(raw) &&
    /content:/i.test(raw) &&
    /act info:/i.test(raw);

  if (!looksWrapped) return null;

  const titleMatch = raw.match(/title:\s*([\s\S]*?)(?=<br>\s*content:|content:|$)/i);
  const contentMatch = raw.match(/content:\s*([\s\S]*?)(?=<br>\s*act info:|act info:|$)/i);
  const actInfoMatch = raw.match(/act info:\s*([\s\S]*)$/i);

  return {
    title: titleMatch?.[1]?.trim(),
    content: contentMatch?.[1]?.trim(),
    actInfo: actInfoMatch?.[1] ? parseWrappedActInfo(actInfoMatch[1]) : undefined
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

  const rawData = (doc_data.raw_data && typeof doc_data.raw_data === 'object')
    ? doc_data.raw_data as DocumentData
    : undefined;

  const source = String(pickFirst(doc_data.source, rawData?.source) || 'Unknown Source');
  const baseId = pickFirst(doc_data._id, doc_data.id, rawData?._id, rawData?.id) || 'unknown';
  const baseTitle = String(
    pickFirst(doc_data.title, rawData?.title, doc_data.section_number, rawData?.section_number) || 'Untitled Document'
  );
  
  let content: string;
  let metadata: FormattedDocument['metadata'];

  if (isMCLSource({ ...rawData, ...doc_data, source })) {
    // Michigan Compiled Laws format: use HTML when available for proper rendering
    const htmlContent = pickFirst(doc_data.html_content, rawData?.html_content) || {};
    let rawContent = '';
    if (typeof htmlContent === 'string') {
      rawContent = htmlContent;
    } else {
      rawContent = htmlContent.html_content || htmlContent.text_content || '';
    }
    rawContent = rawContent || String(pickFirst(doc_data.content, rawData?.content) || 'No content available');

    const wrappedContent = extractWrappedMCLContent(rawContent);
    if (wrappedContent?.content) {
      rawContent = wrappedContent.content;
    }
    
    // Prepend act info header if available and not already present in the HTML
    const actInfo = pickFirst(doc_data.act_info, rawData?.act_info, wrappedContent?.actInfo) || {};
    const actDescription = actInfo.act_description || actInfo.description || '';
    const actDocument = actInfo.act_document || actInfo.act_number || '';
    const sectionNumber = String(pickFirst(doc_data.section_number, rawData?.section_number) || '');
    const mclLabel = sectionNumber ? `MCL ${sectionNumber}` : '';
    const lowerRawContent = rawContent.toLowerCase();
    let actInfoHtml = '';
    if (actDescription || actDocument || sectionNumber) {
      const hasExcerptBlock = lowerRawContent.includes('class="excerpt"') || lowerRawContent.includes("class='excerpt'");
      const hasActDescription = !!actDescription && lowerRawContent.includes(String(actDescription).toLowerCase());
      const hasActDocument = !!actDocument && lowerRawContent.includes(String(actDocument).toLowerCase());
      const hasMclLabel = !!mclLabel && lowerRawContent.includes(mclLabel.toLowerCase());
      const actAlreadyIncluded = hasExcerptBlock || (hasActDescription && hasActDocument);

      if (!actAlreadyIncluded) {
        actInfoHtml = '<div class="excerpt" style="text-align:center; font-weight:bold;">';
        if (actDescription) {
          actInfoHtml += `<h1 class="h2">${actDescription}</h1>`;
        }
        if (actDocument) {
          actInfoHtml += '<br>';
          actInfoHtml += `<h1 class="h3">${actDocument}</h1>`;
        }
        if (sectionNumber) {
          actInfoHtml += '<br>';
          actInfoHtml += `<h1 class="h3">${mclLabel}</h1>`;
        }
        actInfoHtml += '</div><br>';
      } else if (sectionNumber && !hasMclLabel) {
        actInfoHtml =
          '<div class="excerpt" style="text-align:center; font-weight:bold;">' +
          `<h1 class="h3">${mclLabel}</h1>` +
          '</div><br>';
      }
    }

    content = (actInfoHtml + rawContent).trim();

    const resolvedTitle =
      baseTitle === 'Untitled Document' && wrappedContent?.title
        ? wrappedContent.title
        : baseTitle;

    metadata = {
      title: resolvedTitle,
      section_number: String(pickFirst(doc_data.section_number, rawData?.section_number) || ''),
      last_updated: pickFirst(doc_data.scraped_at, rawData?.scraped_at)
        ? formatLocalDate(String(pickFirst(doc_data.scraped_at, rawData?.scraped_at)))
        : undefined,
      effective_status: pickFirst(doc_data.is_repealed, rawData?.is_repealed)
        ? 'Repealed'
        : (pickFirst(doc_data.is_active, rawData?.is_active) ? 'Active' : 'Unknown'),
      source_url: constructSourceUrl(
        source,
        String(pickFirst(doc_data.section_number, rawData?.section_number) || ''),
        String(pickFirst(doc_data.source_url, rawData?.source_url) || '')
      )
    };

  } else if (isMACSource({ ...rawData, ...doc_data, source })) {
    // Michigan Administrative Code format: use HTML when available for proper rendering
    const htmlContent = pickFirst(doc_data.html_content, rawData?.html_content);
    let rawContent: string;
    if (typeof htmlContent === 'string') {
      rawContent = htmlContent;
    } else if (htmlContent && typeof htmlContent === 'object') {
      rawContent = htmlContent.html_content || htmlContent.text_content || '';
    } else {
      rawContent = '';
    }
    rawContent = rawContent || doc_data.content || 'No content available';

    content = rawContent.trim();

    metadata = {
      title: baseTitle,
      department: String(pickFirst(doc_data.department, rawData?.department) || ''),
      bureau: String(pickFirst(doc_data.bureau, rawData?.bureau) || ''),
      section_number: String(pickFirst(doc_data.section_number, rawData?.section_number) || ''),
      rule_start: String(pickFirst(doc_data.start, rawData?.start) || ''),
      rule_end: String(pickFirst(doc_data.end, rawData?.end) || ''),
      last_updated: String(pickFirst(doc_data.last_updated, rawData?.last_updated) || ''),
      effective_status: pickFirst(doc_data.is_repealed, rawData?.is_repealed)
        ? 'Repealed'
        : (pickFirst(doc_data.is_active, rawData?.is_active) ? 'Active' : 'Unknown'),
      source_url: constructSourceUrl(
        source,
        String(pickFirst(doc_data.section_number, rawData?.section_number) || ''),
        String(pickFirst(doc_data.source_url, rawData?.source_url) || '')
      )
    };

  } else if (isMackinacWebsiteSource({ ...rawData, ...doc_data, source })) {
    const htmlContent = pickFirst(doc_data.html_content, rawData?.html_content);
    let rawHtml = '';
    if (typeof htmlContent === 'string') {
      rawHtml = htmlContent;
    } else if (htmlContent && typeof htmlContent === 'object') {
      rawHtml = htmlContent.html_content || htmlContent.text_content || '';
    }
    if (isMissingValue(rawHtml)) {
      // An empty HTML cell can arrive as "nan" (PIP-1426). The article's own text, never the summary the API builds as the
      // top-level `content` ("… By: nan" for an unknown author, PIP-1426).
      rawHtml = mackinacArticleText(rawData, doc_data.content);
    }

    const mediaList = normalizeMediaList(pickFirst(doc_data.medialist, rawData?.medialist));
    content = resolveMackinacMediaUrls(rawHtml.trim(), mediaList);

    metadata = {
      title: baseTitle,
      // "nan" and other missing-value words are not authors (PIP-1426); the
      // first field with a real name wins, so a top-level "N/A" cannot hide
      // the raw copy's author.
      authors: firstAuthorNames(doc_data.authorlist, rawData?.authorlist),
      last_updated: pickFirst(doc_data.last_updated, rawData?.last_updated, doc_data.scraped_at, rawData?.scraped_at)
        ? formatLocalDate(String(pickFirst(doc_data.last_updated, rawData?.last_updated, doc_data.scraped_at, rawData?.scraped_at)))
        : undefined,
      source_url: String(pickFirst(doc_data.source_url, rawData?.source_url) || '') || undefined,
    };

  } else if (isMichiganConstitutionArchiveSource({ ...rawData, ...doc_data, source })) {
    const articleName = String(pickFirst(doc_data.article_name, rawData?.article_name) || '');
    const articleTitle = String(pickFirst(doc_data.article_title, rawData?.article_title) || '');

    const cleanedMainContent = cleanConstitutionContent(
      String(pickFirst(doc_data.content, rawData?.content) || '')
    );
    const cleanedTextContent = cleanConstitutionContent(
      String(pickFirst(doc_data.text_content, rawData?.text_content) || '')
    );
    const bodyContent = cleanedMainContent || cleanedTextContent || 'No content available';

    const title = String(pickFirst(doc_data.title, rawData?.title) || baseTitle);

    content = bodyContent;

    metadata = {
      title,
      article_name: articleName || undefined,
      article_title: articleTitle || undefined,
      source_url: constructSourceUrl(
        source,
        String(pickFirst(doc_data.section_number, rawData?.section_number) || ''),
        String(pickFirst(doc_data.source_url, rawData?.source_url) || '')
      )
    };

  } else if (isFiscalAnalysisDocument({ ...rawData, ...doc_data, source })) {
    // GET /documents/{id} returns empty top-level content (same as
    // Constitution). pickFirst must skip that empty string so the
    // PDF extract in raw_data.content is what we format.
    const rawContent = String(pickFirst(doc_data.content, rawData?.content) || '');
    content = formatFiscalAnalysisBody(rawContent) || 'No content available';
    const fileUrl = String(
      pickFirst(doc_data.file_url, rawData?.file_url, doc_data.source_url, rawData?.source_url) || ''
    );

    metadata = {
      title: resolveFiscalAnalysisTitle(
        { ...rawData, ...doc_data, content: rawContent },
        baseTitle
      ),
      last_updated: pickFirst(doc_data.analysis_date, rawData?.analysis_date)
        ? formatLocalDate(String(pickFirst(doc_data.analysis_date, rawData?.analysis_date)))
        : undefined,
      source_url: fileUrl || undefined,
    };

  } else if (isBillDocument({ ...rawData, ...doc_data, source })) {
    // Empty top-level content (like fiscal). The page body is in
    // raw_data.html_content and a plain-text copy in raw_data.content.
    const rawContent = String(pickFirst(doc_data.content, rawData?.content) || '');
    const htmlContent = pickFirst(doc_data.html_content, rawData?.html_content);
    const rawHtml = typeof htmlContent === 'string' ? htmlContent : htmlContent?.html_content || '';
    content = formatBillBody(rawHtml, rawContent) || 'No content available';

    metadata = {
      title: baseTitle,
      last_updated: pickFirst(doc_data.scraped_at, rawData?.scraped_at)
        ? formatLocalDate(String(pickFirst(doc_data.scraped_at, rawData?.scraped_at)))
        : undefined,
      source_url: String(pickFirst(doc_data.source_url, rawData?.source_url) || '') || undefined,
    };

  } else if (isAgOpinionDocument({ ...rawData, ...doc_data, source })) {
    // Top-level content is empty (like Constitution); the opinion text is in
    // raw_data.content. Citation lists and ingestion fields are not shown.
    const rawContent = String(pickFirst(doc_data.content, rawData?.content) || '');
    content = formatAgOpinionText(rawContent) || 'No content available';

    metadata = {
      title: String(
        pickFirst(doc_data.title, rawData?.title, doc_data.opinion_label, rawData?.opinion_label) || baseTitle
      ),
      source_url: httpUrlOrUndefined(String(pickFirst(doc_data.source_url, rawData?.source_url) || '')),
    };

  } else {
    // Default format for other sources: the body plus plain values only. Objects,
    // arrays and ingestion fields (raw_data, hashes, run ids) are never printed.
    const rawBody = String(pickFirst(doc_data.content, rawData?.content) || 'No content available');
    // addParagraphBreaks would split every "N. Y." and "Am. Rep." of an opinion's citations.
    const formattedContent =
      rawBody !== 'No content available' && isCourtOpinionDocument({ ...rawData, ...doc_data, source })
        ? formatCourtOpinionText(rawBody)
        : addParagraphBreaks(rawBody);
    const isPlain = (value: unknown) =>
      ['string', 'number', 'boolean'].includes(typeof value) && String(value).trim() !== '';
    // A session law's notice is the "Not current" banner above the text (PIP-1641).
    // A court opinion's disclaimer has no banner, so it stays in the list.
    const shownInBanner = source === SESSION_LAWS_SOURCE ? ['disclaimer', 'is_historical'] : [];
    const details = Object.entries(doc_data)
      .filter(([key]) => !['source', 'title', 'content', ...shownInBanner].includes(key) && !INTERNAL_FIELD.test(key))
      .map(([key, value]) => [key, Array.isArray(value) && value.every(isPlain) ? value.join(', ') : value] as const)
      .filter(([, value]) => isPlain(value))
      .map(([key, value]) => `**${key.replace(/_/g, ' ').replace(/\b\w/g, l => l.toUpperCase())}:** ${value}`);

    content = `
# ${doc_data.source || 'Document'}

**Title:** ${baseTitle}

**Content:**
${formattedContent}${details.length ? `

**Additional Information:**
${details.join('\n\n')}` : ''}`.trim();

    metadata = {
      title: baseTitle,
      department: String(pickFirst(doc_data.department, rawData?.department) || ''),
      bureau: String(pickFirst(doc_data.bureau, rawData?.bureau) || ''),
      section_number: String(pickFirst(doc_data.section_number, rawData?.section_number) || ''),
      last_updated: pickFirst(doc_data.last_updated, rawData?.last_updated, doc_data.scraped_at, rawData?.scraped_at)
        ? formatLocalDate(String(pickFirst(doc_data.last_updated, rawData?.last_updated, doc_data.scraped_at, rawData?.scraped_at)))
        : undefined,
      effective_status: pickFirst(doc_data.is_repealed, rawData?.is_repealed)
        ? 'Repealed'
        : (pickFirst(doc_data.is_active, rawData?.is_active) ? 'Active' : 'Unknown'),
      source_url: constructSourceUrl(
        source,
        String(pickFirst(doc_data.section_number, rawData?.section_number) || ''),
        String(pickFirst(doc_data.source_url, rawData?.source_url) || '')
      )
    };
  }

  return {
    id: String(baseId),
    source,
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
    'source_url', 'last_updated', 'scraped_at', 'is_active', 'is_repealed',
    'article_name', 'article_number', 'article_title', 'section_id', 'proposal_id', 'text_content'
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
