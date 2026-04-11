import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

interface ArchiveRequest {
  url: string;
  projectId?: string;
  title?: string;
}

interface ArchiveContent {
  originalUrl: string;
  archivedAt: string;
  title: string;
  textContent: string;
  htmlStoragePath?: string;
  metadata: {
    author?: string;
    publishedDate?: string;
    wordCount: number;
    description?: string;
  };
}

function parseJinaResponse(text: string): { title: string; content: string; metadata: Record<string, string> } {
  const lines = text.split('\n');
  let title = '';
  let content = '';
  const metadata: Record<string, string> = {};
  let inContent = false;

  for (const line of lines) {
    if (line.startsWith('Title:')) {
      title = line.replace('Title:', '').trim();
    } else if (line.startsWith('URL Source:')) {
      // Skip URL line
    } else if (line.startsWith('Markdown Content:')) {
      inContent = true;
    } else if (inContent) {
      content += line + '\n';
    } else if (line.includes(':') && !inContent) {
      const [key, ...valueParts] = line.split(':');
      const value = valueParts.join(':').trim();
      if (key && value) {
        metadata[key.trim().toLowerCase()] = value;
      }
    }
  }

  return { 
    title: title || 'Untitled', 
    content: content.trim() || text, 
    metadata 
  };
}

const CONTENT_MIN_WORDS = 120;
const QUALITY_SCORE_THRESHOLD = 50;

const NON_CONTENT_SELECTORS = [
  "header",
  "footer",
  "nav",
  "aside",
  "form",
  "noscript",
  "script",
  "style",
  "svg",
  "canvas",
  "[role='navigation']",
  "[role='complementary']",
  "[aria-label*='breadcrumb' i]",
  ".breadcrumb",
  ".breadcrumbs",
  ".cookie-banner",
  ".cookie-consent",
  ".newsletter",
  ".subscribe",
  ".subscription",
  ".social-share",
  ".share",
  ".related",
  ".recommended",
  ".sidebar",
  ".menu",
  ".nav",
  ".site-header",
  ".site-footer",
  "#header",
  "#footer",
  "#sidebar",
  "#menu",
];

const SKIP_LINE_PATTERNS = [
  /^menu$/i,
  /^search$/i,
  /^search query/i,
  /^show search$/i,
  /^tags$/i,
  /^related content$/i,
  /^latest stories$/i,
  /^stay connected$/i,
  /^on air now playing/i,
  /^available on air stations/i,
  /^all streams$/i,
  /^morning edition$/i,
  /^see stories by/i,
  /^next up:/i,
  /^0:00$/,
  /^©\s?\d{4}/i,
];

const FOOTER_MARKERS = [
  "related content",
  "latest stories",
  "stay connected",
  "on facebook",
  "on instagram",
  "on youtube",
  "load more",
  "view on facebook",
  "share on facebook",
  "share on twitter",
  "share on linked in",
  "privacy policy",
  "terms of service",
  "cookie policy",
  "all rights reserved",
  "subscribe",
  "newsletter",
  "contact us",
  "follow us",
  "sitemap",
];

const NAV_TERM_REGEX = /\b(menu|navigation|privacy|terms|cookies?|subscribe|newsletter|contact|follow us|sitemap|related|trending|latest stories)\b/gi;
const LINK_ONLY_LINE_REGEX = /^([-*+]\s+|\d+\.\s+)?\[[^\]]+\]\((https?:\/\/|\/|#)[^)]+\)$/;

interface ExtractionResult {
  title?: string;
  content: string;
  score: number;
  mode: "dom-article-main" | "dom-readability-fallback";
  diagnostics: Record<string, string | number>;
}

function countWords(text: string): number {
  return text.split(/\s+/).filter(Boolean).length;
}

function normalizeText(text: string): string {
  return text.replace(/\u00A0/g, " ").replace(/\s+\n/g, "\n").replace(/[ \t]{2,}/g, " ").trim();
}

function markdownLink(text: string, href: string | null): string {
  const cleanText = normalizeText(text);
  if (!cleanText) return "";
  if (!href || href.startsWith("javascript:")) return cleanText;
  return `[${cleanText}](${href})`;
}

function inlineNodeToMarkdown(node: ChildNode): string {
  if (node.nodeType === 3) {
    return node.textContent ?? "";
  }

  if (node.nodeType !== 1) {
    return "";
  }

  const element = node as Element;
  const tag = element.tagName.toLowerCase();
  const childrenText = Array.from(element.childNodes).map(inlineNodeToMarkdown).join("");

  if (tag === "a") {
    return markdownLink(childrenText, element.getAttribute("href"));
  }
  if (tag === "strong" || tag === "b") {
    return `**${normalizeText(childrenText)}**`;
  }
  if (tag === "em" || tag === "i") {
    return `*${normalizeText(childrenText)}*`;
  }
  if (tag === "code") {
    return `\`${normalizeText(childrenText)}\``;
  }
  if (tag === "br") {
    return "\n";
  }

  return childrenText;
}

function elementToMarkdownBlock(element: Element): string {
  const tag = element.tagName.toLowerCase();
  const text = normalizeText(Array.from(element.childNodes).map(inlineNodeToMarkdown).join(" "));
  if (!text) return "";

  if (/^h[1-6]$/.test(tag)) {
    const level = Number.parseInt(tag.slice(1), 10);
    return `${"#".repeat(level)} ${text}`;
  }

  if (tag === "li") {
    return `- ${text}`;
  }

  if (tag === "blockquote") {
    return `> ${text}`;
  }

  return text;
}

function collectMarkdownBlocks(root: Element): string[] {
  const blocks: string[] = [];
  const blockTags = new Set([
    "h1", "h2", "h3", "h4", "h5", "h6",
    "p", "li", "blockquote", "pre",
  ]);

  const stack: Element[] = [root];
  while (stack.length > 0) {
    const current = stack.shift();
    if (!current) continue;

    const tag = current.tagName.toLowerCase();
    if (tag === "ul" || tag === "ol") {
      const listItems = Array.from(current.children)
        .filter((child) => child.tagName.toLowerCase() === "li")
        .map(elementToMarkdownBlock)
        .filter(Boolean);
      if (listItems.length > 0) {
        blocks.push(listItems.join("\n"));
      }
      continue;
    }

    if (blockTags.has(tag)) {
      const block = elementToMarkdownBlock(current);
      if (block) {
        blocks.push(block);
      }
    }

    const children = Array.from(current.children);
    for (const child of children) {
      stack.push(child);
    }
  }

  return blocks;
}

function lineLooksLikeBoilerplate(line: string): boolean {
  const trimmed = line.trim();
  if (!trimmed) return false;
  if (SKIP_LINE_PATTERNS.some((pattern) => pattern.test(trimmed))) return true;
  if (/^!\[[^\]]*\]\([^)]+\)$/.test(trimmed)) return true;

  const navHits = (trimmed.match(NAV_TERM_REGEX) ?? []).length;
  const wordCount = countWords(trimmed);
  if (wordCount > 0 && navHits / wordCount > 0.25) return true;

  return false;
}

function trimFooterParagraphs(paragraphs: string[]): string[] {
  let endIndex = paragraphs.length;
  for (let i = paragraphs.length - 1; i >= 0; i--) {
    const lower = paragraphs[i].toLowerCase();
    if (FOOTER_MARKERS.some((marker) => lower.includes(marker))) {
      endIndex = i;
    } else if (endIndex !== paragraphs.length) {
      break;
    }
  }
  return paragraphs.slice(0, endIndex);
}

function paragraphLinkDensity(paragraph: string): number {
  const totalWords = countWords(paragraph);
  if (totalWords === 0) return 1;

  const linkTexts = paragraph.match(/\[([^\]]+)\]\(([^)]+)\)/g) ?? [];
  const linkWords = linkTexts
    .map((link) => {
      const labelMatch = link.match(/\[([^\]]+)\]/);
      return countWords(labelMatch?.[1] ?? "");
    })
    .reduce((sum, value) => sum + value, 0);

  return linkWords / totalWords;
}

function looksLikeBodyParagraph(paragraph: string): boolean {
  const trimmed = paragraph.trim();
  if (!trimmed) return false;
  if (trimmed.startsWith("[") || trimmed.startsWith("- [") || trimmed.startsWith("* [")) return false;
  if (trimmed.includes("Skip to content")) return false;

  const lower = trimmed.toLowerCase();
  if (lower.includes("open menu") || lower.includes("close menu")) return false;
  if (FOOTER_MARKERS.some((marker) => lower.includes(marker))) return false;

  const linkDensity = paragraphLinkDensity(trimmed);
  if (linkDensity > 0.35) return false;

  const words = countWords(trimmed);
  const sentenceSignals = (trimmed.match(/[.!?]/g) ?? []).length;
  if (words < 16 || sentenceSignals === 0) return false;

  return true;
}

function normalizeExtractedContent(rawContent: string): string {
  const lines = rawContent.split("\n");
  const cleanedLines: string[] = [];
  let consecutiveLinkLines = 0;

  for (const line of lines) {
    const trimmed = line.trim();

    if (!trimmed) {
      if (cleanedLines.length > 0 && cleanedLines[cleanedLines.length - 1] !== "") {
        cleanedLines.push("");
      }
      consecutiveLinkLines = 0;
      continue;
    }

    const linkOnly = LINK_ONLY_LINE_REGEX.test(trimmed);
    if (linkOnly) {
      consecutiveLinkLines += 1;
    } else {
      consecutiveLinkLines = 0;
    }

    if (consecutiveLinkLines >= 3) {
      continue;
    }

    if (lineLooksLikeBoilerplate(trimmed)) {
      continue;
    }

    cleanedLines.push(trimmed);
  }

  const joined = cleanedLines.join("\n").replace(/\n{3,}/g, "\n\n").trim();
  if (!joined) return "";

  const paragraphs = joined.split("\n\n").map((p) => p.trim()).filter(Boolean);
  const substantialStart = paragraphs.findIndex((paragraph) => looksLikeBodyParagraph(paragraph));

  const start = substantialStart === -1 ? 0 : substantialStart;
  const trimmedParagraphs = paragraphs.slice(start).filter((paragraph) => paragraphLinkDensity(paragraph) < 0.75);
  const body = trimFooterParagraphs(trimmedParagraphs).join("\n\n");
  return body.replace(/[ \t]+\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim();
}

function scoreContentQuality(content: string): number {
  if (!content) return 0;

  const words = countWords(content);
  const lines = content.split("\n").filter((line) => line.trim());
  const linkCount = (content.match(/\[[^\]]+\]\([^)]+\)/g) ?? []).length;
  const sentenceCount = (content.match(/[.!?]+/g) ?? []).length;
  const navMatches = (content.toLowerCase().match(NAV_TERM_REGEX) ?? []).length;

  const linkDensity = linkCount / Math.max(lines.length, 1);
  const navPenalty = navMatches * 4;
  const shortPenalty = words < CONTENT_MIN_WORDS ? (CONTENT_MIN_WORDS - words) * 0.6 : 0;

  return Math.round(words * 0.35 + sentenceCount * 2 - linkDensity * 15 - navPenalty - shortPenalty);
}

function removeNonContentNodes(doc: Document, aggressive: boolean): number {
  let removedCount = 0;
  for (const selector of NON_CONTENT_SELECTORS) {
    for (const node of doc.querySelectorAll(selector)) {
      node.remove();
      removedCount += 1;
    }
  }

  if (!aggressive) {
    return removedCount;
  }

  const aggressiveSelectors = [
    "[class*='cookie' i]",
    "[id*='cookie' i]",
    "[class*='consent' i]",
    "[class*='promo' i]",
    "[class*='newsletter' i]",
    "[class*='subscribe' i]",
    "[class*='related' i]",
    "[class*='recommended' i]",
    "[class*='social' i]",
    "[class*='share' i]",
    "[id*='related' i]",
  ];

  for (const selector of aggressiveSelectors) {
    for (const node of doc.querySelectorAll(selector)) {
      node.remove();
      removedCount += 1;
    }
  }

  return removedCount;
}

function candidateNodeScore(node: Element): number {
  const text = normalizeText(node.textContent ?? "");
  const wordCount = countWords(text);
  if (wordCount < 60) return -Infinity;

  const paragraphCount = node.querySelectorAll("p").length;
  const headingCount = node.querySelectorAll("h1, h2, h3").length;
  const linkWords = Array.from(node.querySelectorAll("a"))
    .map((a) => countWords(a.textContent ?? ""))
    .reduce((sum, value) => sum + value, 0);
  const linkDensity = linkWords / Math.max(wordCount, 1);
  const navHits = (text.toLowerCase().match(NAV_TERM_REGEX) ?? []).length;

  return (
    wordCount * 0.9 +
    paragraphCount * 20 +
    headingCount * 30 -
    linkDensity * 220 -
    navHits * 6
  );
}

function findBestContentContainer(doc: Document): Element | null {
  const primary = doc.querySelector("article, main");
  if (primary) {
    return primary;
  }

  const candidates = Array.from(doc.querySelectorAll("section, div"));
  let bestNode: Element | null = null;
  let bestScore = -Infinity;

  for (const candidate of candidates) {
    if (candidate.closest("header, footer, nav, aside")) continue;
    const score = candidateNodeScore(candidate);
    if (score > bestScore) {
      bestScore = score;
      bestNode = candidate;
    }
  }

  return bestNode ?? doc.body;
}

function extractMarkdownFromNode(root: Element | null): string {
  if (!root) return "";
  const blocks = collectMarkdownBlocks(root)
    .map((block) => block.trim())
    .filter(Boolean);
  return blocks.join("\n\n");
}

function extractBodyFromHtml(html: string): ExtractionResult | null {
  const strictDoc = new DOMParser().parseFromString(html, "text/html");
  const fallbackDoc = new DOMParser().parseFromString(html, "text/html");
  if (!strictDoc || !fallbackDoc) return null;

  const strictRemoved = removeNonContentNodes(strictDoc, true);
  const fallbackRemoved = removeNonContentNodes(fallbackDoc, false);

  const articleMain = strictDoc.querySelector("article, main");
  const strictMarkdown = normalizeExtractedContent(extractMarkdownFromNode(articleMain));
  const strictScore = scoreContentQuality(strictMarkdown);

  const fallbackNode = findBestContentContainer(fallbackDoc);
  const fallbackMarkdown = normalizeExtractedContent(extractMarkdownFromNode(fallbackNode));
  const fallbackScore = scoreContentQuality(fallbackMarkdown);

  const useFallback = fallbackScore > strictScore + 5;
  const content = useFallback ? fallbackMarkdown : strictMarkdown;
  const score = useFallback ? fallbackScore : strictScore;

  if (!content) return null;

  return {
    title: strictDoc.title || undefined,
    content,
    score,
    mode: useFallback ? "dom-readability-fallback" : "dom-article-main",
    diagnostics: {
      strictRemoved,
      fallbackRemoved,
      strictScore,
      fallbackScore,
      selectedWords: countWords(content),
    },
  };
}

function cleanContent(rawContent: string): string {
  return normalizeExtractedContent(rawContent);
}

function injectBaseTag(html: string, url: string): string {
  const baseTag = `<base href="${url}">`;
  if (html.includes('<head>')) {
    return html.replace('<head>', `<head>${baseTag}`);
  } else if (html.includes('<html')) {
    return html.replace(/(<html[^>]*>)/, `$1<head>${baseTag}</head>`);
  }
  return `<head>${baseTag}</head>${html}`;
}

async function fetchRenderedHtml(url: string): Promise<string | null> {
  const browserlessKey = Deno.env.get("BROWSERLESS_API_KEY");

  // Try Browserless first (headless Chrome - renders JS, bypasses bot protection)
  if (browserlessKey) {
    try {
      console.log("Calling Browserless for:", url);
      const response = await fetch(
        `https://production-sfo.browserless.io/content?token=${browserlessKey}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json", "Cache-Control": "no-cache" },
          body: JSON.stringify({
            url,
            bestAttempt: true,
            gotoOptions: { waitUntil: "networkidle2", timeout: 15000 },
          }),
          signal: AbortSignal.timeout(25000),
        }
      );

      if (response.ok) {
        const html = await response.text();
        if (html && html.length > 200) {
          console.log(`Browserless succeeded: ${html.length} chars`);
          return injectBaseTag(html, url);
        }
      }
      console.warn("Browserless failed:", response.status, await response.text().catch(() => ""));
    } catch (err) {
      console.warn("Browserless error:", err);
    }
  } else {
    console.warn("No BROWSERLESS_API_KEY set");
  }

  // Fallback: direct fetch (works for simple static sites)
  try {
    const response = await fetch(url, {
      headers: {
        "Accept": "text/html,application/xhtml+xml",
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
      },
      redirect: "follow",
      signal: AbortSignal.timeout(10000),
    });
    if (!response.ok) return null;
    const contentType = response.headers.get("content-type") ?? "";
    if (!contentType.toLowerCase().includes("text/html")) return null;
    const html = await response.text();
    return injectBaseTag(html, url);
  } catch (error) {
    console.warn("HTML fetch failed:", error);
    return null;
  }
}

Deno.serve(async (req) => {
  // Handle CORS preflight
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const supabaseServiceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
    
    // Get auth token from request
    const authHeader = req.headers.get('Authorization');
    if (!authHeader) {
      return new Response(
        JSON.stringify({ error: 'No authorization header' }),
        { status: 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    // Create client with user's auth token for RLS
    const supabaseClient = createClient(supabaseUrl, supabaseServiceKey, {
      global: {
        headers: { Authorization: authHeader }
      }
    });

    // Get the user
    const { data: { user }, error: userError } = await supabaseClient.auth.getUser(
      authHeader.replace('Bearer ', '')
    );

    if (userError || !user) {
      return new Response(
        JSON.stringify({ error: 'Unauthorized' }),
        { status: 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    const { url, projectId, title: providedTitle }: ArchiveRequest = await req.json();

    if (!url) {
      return new Response(
        JSON.stringify({ error: 'URL is required' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    console.log(`Archiving URL: ${url} for user: ${user.id}`);

    // Fetch both source HTML and Jina extraction in parallel.
    const jinaUrl = `https://r.jina.ai/${encodeURIComponent(url)}`;
    const [htmlContent, jinaResponse] = await Promise.all([
      fetchRenderedHtml(url),
      fetch(jinaUrl, {
        headers: {
          "Accept": "text/plain",
        },
      }).catch((error) => {
        console.warn("Jina fetch failed:", error);
        return null;
      }),
    ]);

    let extractedTitle = "Untitled";
    let rawContent = "";
    let metadata: Record<string, string> = {};
    let jinaStatus: number | null = null;

    if (jinaResponse) {
      jinaStatus = jinaResponse.status;
      if (jinaResponse.ok) {
        const rawText = await jinaResponse.text();
        const parsed = parseJinaResponse(rawText);
        extractedTitle = parsed.title;
        rawContent = parsed.content;
        metadata = parsed.metadata;
      }
    }

    let domExtraction: ReturnType<typeof extractBodyFromHtml> = null;
    try {
      domExtraction = htmlContent ? extractBodyFromHtml(htmlContent) : null;
    } catch (err) {
      console.warn("DOM extraction failed (DOMParser may not be available):", err);
    }
    const domContent = domExtraction?.content ?? "";
    const domScore = domExtraction?.score ?? 0;
    const domWords = countWords(domContent);

    const jinaContent = rawContent ? cleanContent(rawContent) : "";
    const jinaScore = scoreContentQuality(jinaContent);
    const jinaWords = countWords(jinaContent);

    let content = "";
    let extractionMode = "none";
    const domQualifies = domWords >= CONTENT_MIN_WORDS || domScore >= QUALITY_SCORE_THRESHOLD;
    const jinaQualifies = jinaWords >= CONTENT_MIN_WORDS || jinaScore >= QUALITY_SCORE_THRESHOLD;

    if (domQualifies) {
      content = domContent;
      extractionMode = domExtraction?.mode ?? "dom-article-main";
    } else if (jinaQualifies) {
      content = jinaContent;
      extractionMode = "jina-safety-net";
    } else if (domScore >= jinaScore && domContent) {
      content = domContent;
      extractionMode = domExtraction?.mode ?? "dom-article-main";
    } else {
      content = jinaContent || domContent;
      extractionMode = jinaContent ? "jina-safety-net" : (domExtraction?.mode ?? "none");
    }

    if (!content && !htmlContent) {
      let errorMessage = "Failed to extract usable body content from this page.";
      if (jinaStatus === 451) {
        errorMessage = "This website blocks content extraction. Try a different source.";
      } else if (jinaStatus === 403) {
        errorMessage = "Access denied by the website. The page may require login.";
      } else if (jinaStatus === 404) {
        errorMessage = "Page not found. Please check the URL.";
      } else if (jinaStatus === 429) {
        errorMessage = "Too many requests. Please wait a moment and try again.";
      }

      return new Response(
        JSON.stringify({ error: errorMessage }),
        { status: 502, headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }

    console.log("Extraction diagnostics:", {
      mode: extractionMode,
      domScore,
      domWords,
      jinaScore,
      jinaWords,
      domDiagnostics: domExtraction?.diagnostics ?? null,
    });

    // If text extraction failed but we have HTML, use a placeholder
    if (!content && htmlContent) {
      content = "(Website content available in rendered view)";
      extractionMode = "html-only";
    }

    const finalTitle = providedTitle || domExtraction?.title || extractedTitle;
    const wordCount = content.split(/\s+/).filter(Boolean).length;

    // Generate archive ID
    const archiveId = crypto.randomUUID();
    const storagePath = `${user.id}/${archiveId}.json`;
    const htmlStoragePath = `${user.id}/${archiveId}.html`;

    const serviceClient = createClient(supabaseUrl, supabaseServiceKey);

    // Upload self-contained HTML as a separate file
    let savedHtmlStoragePath: string | undefined;
    if (htmlContent) {
      const { error: htmlUploadError } = await serviceClient.storage
        .from('archives')
        .upload(htmlStoragePath, htmlContent, {
          contentType: 'text/html',
          upsert: false,
        });

      if (!htmlUploadError) {
        savedHtmlStoragePath = htmlStoragePath;
        console.log(`HTML stored: ${htmlStoragePath} (${(htmlContent.length / 1024).toFixed(0)}KB)`);
      } else {
        console.warn('HTML upload failed:', htmlUploadError);
      }
    }

    // Create archive content object (JSON stays small — no HTML embedded)
    const archiveContent: ArchiveContent = {
      originalUrl: url,
      archivedAt: new Date().toISOString(),
      title: finalTitle,
      textContent: content,
      htmlStoragePath: savedHtmlStoragePath,
      metadata: {
        author: metadata['author'] || metadata['by'] || undefined,
        publishedDate: metadata['published'] || metadata['date'] || undefined,
        wordCount,
        description: metadata['description'] || content.substring(0, 200) + '...',
      }
    };

    const { error: uploadError } = await serviceClient.storage
      .from('archives')
      .upload(storagePath, JSON.stringify(archiveContent, null, 2), {
        contentType: 'application/json',
        upsert: false,
      });

    if (uploadError) {
      console.error('Storage upload error:', uploadError);
      // Clean up HTML file if JSON upload failed
      if (savedHtmlStoragePath) {
        await serviceClient.storage.from('archives').remove([savedHtmlStoragePath]);
      }
      return new Response(
        JSON.stringify({ error: 'Failed to store archive' }),
        { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    // Create database record
    const { error: dbError } = await serviceClient
      .from('url_archives')
      .insert({
        id: archiveId,
        user_id: user.id,
        project_id: projectId || null,
        original_url: url,
        title: finalTitle,
        description: archiveContent.metadata.description,
        author: archiveContent.metadata.author,
        published_date: archiveContent.metadata.publishedDate,
        storage_path: storagePath,
      });

    if (dbError) {
      console.error('Database insert error:', dbError);
      const filesToRemove = [storagePath];
      if (savedHtmlStoragePath) filesToRemove.push(savedHtmlStoragePath);
      await serviceClient.storage.from('archives').remove(filesToRemove);
      return new Response(
        JSON.stringify({ error: 'Failed to create archive record' }),
        { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    console.log(`Successfully archived: ${archiveId}`);

    return new Response(
      JSON.stringify({
        archiveId,
        title: finalTitle,
        wordCount,
        archivedAt: archiveContent.archivedAt,
      }),
      { 
        status: 200, 
        headers: { ...corsHeaders, 'Content-Type': 'application/json' } 
      }
    );

  } catch (error) {
    console.error('Archive error:', error);
    return new Response(
      JSON.stringify({ error: 'Internal server error' }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  }
});
