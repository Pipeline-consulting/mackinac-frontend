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

// Patterns that indicate navigation, footer, or sidebar content
const SKIP_PATTERNS = [
  /^Menu$/i,
  /^Search Query/i,
  /^\[Donor Portal\]/i,
  /^\[Donate\]/i,
  /^\[Newsletter/i,
  /^\[(twitter|facebook|instagram|youtube|linkedin|bluesky)\]/i,
  /^© \d{4}/,
  /^Available On Air Stations/i,
  /^On Air Now Playing/i,
  /^All Streams$/i,
  /^Latest Stories$/i,
  /^Related Content$/i,
  /^\d+\.\s+\[/,  // Numbered list of links like "1. [Article]"
  /^\*$/,  // Single asterisks (menu separators)
  /^Tags$/i,
  /^Stay Connected$/i,
  /^Show Search$/i,
  /^Next Up:/i,
  /^0:00$/,
  /^Morning Edition$/i,
  /^See stories by/i,
];

// Markers that indicate footer/end of article content
const FOOTER_MARKERS = [
  'Latest Stories',
  'Related Content', 
  'Stay Connected',
  '© 20',
  'Tags\n',
  'See stories by',
];

function cleanContent(rawContent: string): string {
  const lines = rawContent.split('\n');
  const cleanedLines: string[] = [];
  
  let consecutiveLinkLines = 0;
  let inNavigationBlock = false;
  const seenLinks = new Set<string>();
  
  for (const line of lines) {
    const trimmed = line.trim();
    
    // Skip empty lines in navigation blocks
    if (!trimmed) {
      if (!inNavigationBlock) {
        cleanedLines.push(line);
      }
      consecutiveLinkLines = 0;
      continue;
    }
    
    // Check skip patterns
    if (SKIP_PATTERNS.some(pattern => pattern.test(trimmed))) {
      continue;
    }
    
    // Detect link-only lines (navigation) - matches [text](url) format
    const linkMatch = trimmed.match(/^\[(.*?)\]\((.*?)\)$/);
    if (linkMatch) {
      const linkText = linkMatch[1];
      
      // Skip duplicate links (common in navigation)
      if (seenLinks.has(linkText)) {
        continue;
      }
      seenLinks.add(linkText);
      
      consecutiveLinkLines++;
      if (consecutiveLinkLines >= 4) {
        inNavigationBlock = true;
      }
      if (inNavigationBlock) continue;
    } else {
      // Reset navigation detection for non-link content
      if (trimmed.length > 50) {
        consecutiveLinkLines = 0;
        inNavigationBlock = false;
        seenLinks.clear();
      }
    }
    
    // Skip image-only lines with no alt text or generic alt
    if (/^!\[Image \d+\]/.test(trimmed) || /^!\[Image \d+:.*?\]\(.*?\)$/.test(trimmed)) {
      continue;
    }
    
    cleanedLines.push(line);
  }
  
  return findArticleContent(cleanedLines.join('\n'));
}

function findArticleContent(content: string): string {
  const paragraphs = content.split('\n\n').filter(p => p.trim());
  if (paragraphs.length === 0) return content;
  
  let startIndex = 0;
  let endIndex = paragraphs.length;
  
  // Find first substantial paragraph (likely start of article)
  for (let i = 0; i < paragraphs.length; i++) {
    const p = paragraphs[i].trim();
    // Look for substantial text that's not a link or simple header
    if (p.length > 100 && !p.startsWith('[') && !/^#+\s/.test(p)) {
      // Include up to 3 lines before (title, author, date)
      startIndex = Math.max(0, i - 3);
      break;
    }
  }
  
  // Find end before footer patterns
  for (let i = paragraphs.length - 1; i >= startIndex; i--) {
    const hasFooter = FOOTER_MARKERS.some(marker => 
      paragraphs[i].includes(marker)
    );
    if (hasFooter) {
      endIndex = i;
    }
  }
  
  // If we cut too much, restore some content
  if (endIndex - startIndex < 2) {
    endIndex = paragraphs.length;
  }
  
  return paragraphs.slice(startIndex, endIndex).join('\n\n').trim();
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

    // Fetch the page content using Jina Reader API
    const jinaUrl = `https://r.jina.ai/${encodeURIComponent(url)}`;
    const jinaResponse = await fetch(jinaUrl, {
      headers: {
        'Accept': 'text/plain',
      }
    });

    if (!jinaResponse.ok) {
      console.error(`Jina API error: ${jinaResponse.status}`);
      
      // Provide specific error messages based on status code
      let errorMessage = 'Failed to fetch page content';
      if (jinaResponse.status === 451) {
        errorMessage = 'This website blocks content extraction. Try a different source.';
      } else if (jinaResponse.status === 403) {
        errorMessage = 'Access denied by the website. The page may require login.';
      } else if (jinaResponse.status === 404) {
        errorMessage = 'Page not found. Please check the URL.';
      } else if (jinaResponse.status === 429) {
        errorMessage = 'Too many requests. Please wait a moment and try again.';
      }
      
      return new Response(
        JSON.stringify({ error: errorMessage }),
        { status: 502, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    const rawText = await jinaResponse.text();
    const { title: extractedTitle, content: rawContent, metadata } = parseJinaResponse(rawText);
    
    // Clean the content to remove navigation, sidebars, footers
    const content = cleanContent(rawContent);
    
    const finalTitle = providedTitle || extractedTitle;
    const wordCount = content.split(/\s+/).filter(Boolean).length;

    // Generate archive ID
    const archiveId = crypto.randomUUID();
    const storagePath = `${user.id}/${archiveId}.json`;

    // Create archive content object
    const archiveContent: ArchiveContent = {
      originalUrl: url,
      archivedAt: new Date().toISOString(),
      title: finalTitle,
      textContent: content,
      metadata: {
        author: metadata['author'] || metadata['by'] || undefined,
        publishedDate: metadata['published'] || metadata['date'] || undefined,
        wordCount,
        description: metadata['description'] || content.substring(0, 200) + '...',
      }
    };

    // Upload to storage using service role client for storage operations
    const serviceClient = createClient(supabaseUrl, supabaseServiceKey);
    
    const { error: uploadError } = await serviceClient.storage
      .from('archives')
      .upload(storagePath, JSON.stringify(archiveContent, null, 2), {
        contentType: 'application/json',
        upsert: false,
      });

    if (uploadError) {
      console.error('Storage upload error:', uploadError);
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
      // Try to clean up the uploaded file
      await serviceClient.storage.from('archives').remove([storagePath]);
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
