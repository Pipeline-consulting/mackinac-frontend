import { serve } from "https://deno.land/std@0.190.0/http/server.ts";

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

// In-memory cache for structure data
const structureCache = new Map<string, { data: any; timestamp: number }>();
const CACHE_DURATION_MS = 1000 * 60 * 60; // 1 hour

interface MCLChapter {
  id: string;
  description: string;
  statutes: { [key: string]: number };
}

interface MACDepartment {
  name: string;
  bureaus: { [key: string]: number };
}

function buildMCLHierarchy(documents: any[]): MCLChapter[] {
  const hierarchyMap = new Map<string, MCLChapter>();

  documents.forEach((doc) => {
    const content = doc.content || {};
    const chapterMatch = content.chapter?.match(/Chapter (\d+)/i);
    
    if (!chapterMatch) return;

    const chapterId = chapterMatch[1];
    const chapterDesc = content.chapter?.replace(/Chapter \d+\s*-?\s*/i, '').trim() || '';
    const statuteName = content.act_info?.act_description || 'Unknown Statute';

    if (!hierarchyMap.has(chapterId)) {
      hierarchyMap.set(chapterId, {
        id: chapterId,
        description: chapterDesc,
        statutes: {}
      });
    }

    const chapter = hierarchyMap.get(chapterId)!;
    chapter.statutes[statuteName] = (chapter.statutes[statuteName] || 0) + 1;
  });

  return Array.from(hierarchyMap.values()).sort((a, b) => 
    parseInt(a.id) - parseInt(b.id)
  );
}

function buildMACHierarchy(documents: any[]): MACDepartment[] {
  const hierarchyMap = new Map<string, MACDepartment>();

  documents.forEach((doc) => {
    const content = doc.content || {};
    const department = content.department;
    const bureau = content.bureau;

    if (!department || !bureau) return;

    if (!hierarchyMap.has(department)) {
      hierarchyMap.set(department, {
        name: department,
        bureaus: {}
      });
    }

    const dept = hierarchyMap.get(department)!;
    dept.bureaus[bureau] = (dept.bureaus[bureau] || 0) + 1;
  });

  return Array.from(hierarchyMap.values()).sort((a, b) => 
    a.name.localeCompare(b.name)
  );
}

async function fetchAllDocuments(sourceId: string): Promise<any[]> {
  const API_BASE_URL = 'https://mackinac-backend-production.up.railway.app';
  const allDocuments: any[] = [];
  let page = 1;
  const pageSize = 100; // Match frontend API usage

  console.log(`[get-source-structure] Fetching documents for source: ${sourceId}`);

  while (true) {
    const url = `${API_BASE_URL}/sources/${sourceId}/documents?page=${page}&page_size=${pageSize}`;
    console.log(`[get-source-structure] Fetching page ${page} from: ${url}`);
    
    const response = await fetch(url, {
      method: 'GET',
      headers: { 'accept': 'application/json' },
    });

    console.log(`[get-source-structure] Response status: ${response.status}`);

    if (!response.ok) {
      const errorText = await response.text();
      console.error(`[get-source-structure] Error response body: ${errorText}`);
      throw new Error(`HTTP error! status: ${response.status}, body: ${errorText}`);
    }

    const data = await response.json();
    allDocuments.push(...data.documents);

    console.log(`[get-source-structure] Fetched page ${page}: ${data.documents.length} documents`);

    if (data.documents.length < pageSize) {
      break;
    }
    page++;
  }

  console.log(`[get-source-structure] Total documents fetched: ${allDocuments.length}`);
  return allDocuments;
}

const handler = async (req: Request): Promise<Response> => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    // Parse request body
    const { source_id, type } = await req.json();

    if (!source_id || !type) {
      return new Response(
        JSON.stringify({ error: 'source_id and type are required in request body' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    // Check cache
    const cacheKey = `${source_id}-${type}`;
    const cached = structureCache.get(cacheKey);
    
    if (cached && Date.now() - cached.timestamp < CACHE_DURATION_MS) {
      console.log(`[get-source-structure] Cache hit for ${cacheKey}`);
      return new Response(
        JSON.stringify({ ...cached.data, cached: true }),
        { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    console.log(`[get-source-structure] Cache miss for ${cacheKey}, fetching fresh data`);

    // Fetch all documents from Python API
    const documents = await fetchAllDocuments(source_id);

    // Build appropriate hierarchy
    let structure;
    if (type === 'mcl') {
      structure = buildMCLHierarchy(documents);
    } else if (type === 'mac') {
      structure = buildMACHierarchy(documents);
    } else {
      return new Response(
        JSON.stringify({ error: 'Invalid type. Must be "mcl" or "mac"' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    const result = {
      source_id: source_id,
      type: type,
      structure,
      document_count: documents.length,
      generated_at: new Date().toISOString()
    };

    // Cache the result
    structureCache.set(cacheKey, {
      data: result,
      timestamp: Date.now()
    });

    console.log(`[get-source-structure] Structure built successfully. Chapters/Departments: ${structure.length}`);

    return new Response(
      JSON.stringify(result),
      { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );

  } catch (error: any) {
    console.error('[get-source-structure] Error:', error);
    return new Response(
      JSON.stringify({ error: error.message }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  }
};

serve(handler);
