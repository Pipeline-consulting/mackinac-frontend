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
      return new Response(
        JSON.stringify({ error: 'Failed to fetch page content' }),
        { status: 502, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    const rawContent = await jinaResponse.text();
    const { title: extractedTitle, content, metadata } = parseJinaResponse(rawContent);
    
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
