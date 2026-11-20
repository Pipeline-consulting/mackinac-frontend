// Supabase Edge Function `archive-url`.
//
// Thin orchestrator: authenticates the caller, then delegates the actual
// rendering + extraction + persistence to the backend Mackinac-Research-API
// (`POST /projects/render-url`). The backend uploads HTML+JSON into the
// `archives` Storage bucket and inserts a `public.url_archives` row, so this
// function only needs to forward the user's id and pass the response through.
//
// Required env vars:
//   - SUPABASE_URL
//   - SUPABASE_SERVICE_ROLE_KEY  (used to verify the bearer token via
//     `auth.getUser` — no DB or Storage writes happen in this function any
//     more)
//   - MACKINAC_RESEARCH_API_URL  e.g. https://mackinac-backend-production.up.railway.app
//
// Optional:
//   - MACKINAC_RESEARCH_API_TIMEOUT_MS (default 120_000)
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { initSentry, reportError } from "../_shared/sentry.ts";

initSentry("mackinac");

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

interface ArchiveRequest {
  url: string;
  projectId?: string;
  title?: string;
}

interface BackendRenderResponse {
  archiveId: string;
  title: string;
  wordCount: number;
  archivedAt: string;
  extractionMode?: string;
  storagePath?: string;
  htmlStoragePath?: string;
  pdfStoragePath?: string;
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    const supabaseServiceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    const backendUrl = Deno.env.get("MACKINAC_RESEARCH_API_URL");
    const backendTimeoutMs = Number.parseInt(
      Deno.env.get("MACKINAC_RESEARCH_API_TIMEOUT_MS") ?? "120000",
      10,
    );

    if (!supabaseUrl || !supabaseServiceKey) {
      console.error("Missing SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY");
      return jsonResponse({ error: "Server misconfigured" }, 500);
    }
    if (!backendUrl) {
      console.error("Missing MACKINAC_RESEARCH_API_URL");
      return jsonResponse(
        { error: "Renderer backend not configured" },
        500,
      );
    }

    const authHeader = req.headers.get("Authorization");
    if (!authHeader) {
      return jsonResponse({ error: "No authorization header" }, 401);
    }

    const supabaseClient = createClient(supabaseUrl, supabaseServiceKey, {
      global: { headers: { Authorization: authHeader } },
    });

    const {
      data: { user },
      error: userError,
    } = await supabaseClient.auth.getUser(authHeader.replace("Bearer ", ""));

    if (userError || !user) {
      return jsonResponse({ error: "Unauthorized" }, 401);
    }

    let parsed: ArchiveRequest;
    try {
      parsed = (await req.json()) as ArchiveRequest;
    } catch {
      return jsonResponse({ error: "Invalid JSON body" }, 400);
    }

    const { url, projectId, title: providedTitle } = parsed;
    if (!url) {
      return jsonResponse({ error: "URL is required" }, 400);
    }

    console.log(
      `Archiving URL via backend renderer: url=${url} user=${user.id} projectId=${projectId ?? "-"}`,
    );

    const renderEndpoint = `${backendUrl.replace(/\/+$/, "")}/projects/render-url`;
    const renderRequestBody = {
      url,
      userId: user.id,
      projectId: projectId ?? null,
      title: providedTitle ?? null,
    };

    const renderStart = performance.now();
    let backendResponse: Response;
    try {
      backendResponse = await fetch(renderEndpoint, {
        method: "POST",
        // The Research API checks this token and that its user matches userId (PIP-1231).
        headers: { "Content-Type": "application/json", Authorization: authHeader },
        body: JSON.stringify(renderRequestBody),
        signal: AbortSignal.timeout(
          Number.isFinite(backendTimeoutMs) ? backendTimeoutMs : 120_000,
        ),
      });
    } catch (err) {
      console.error("Backend renderer request failed:", err);
      return jsonResponse(
        {
          error: "Renderer backend unreachable. Please try again.",
        },
        502,
      );
    }
    const renderMs = Math.round(performance.now() - renderStart);

    if (!backendResponse.ok) {
      const errBody = await backendResponse.text().catch(() => "");
      console.error(
        `Backend renderer returned ${backendResponse.status} after ${renderMs}ms:`,
        errBody,
      );
      const passthroughStatus = backendResponse.status >= 400 && backendResponse.status < 600
        ? backendResponse.status
        : 502;
      return jsonResponse(
        {
          error: "Failed to archive URL",
          backendStatus: backendResponse.status,
          backendBody: errBody.slice(0, 500),
        },
        passthroughStatus,
      );
    }

    let payload: BackendRenderResponse;
    try {
      payload = (await backendResponse.json()) as BackendRenderResponse;
    } catch (err) {
      console.error("Backend renderer returned non-JSON:", err);
      return jsonResponse({ error: "Invalid backend renderer response" }, 502);
    }

    console.log(
      `Backend renderer ok in ${renderMs}ms: archiveId=${payload.archiveId} mode=${payload.extractionMode ?? "?"} words=${payload.wordCount}`,
    );

    return jsonResponse(
      {
        archiveId: payload.archiveId,
        title: payload.title,
        wordCount: payload.wordCount,
        archivedAt: payload.archivedAt,
        extractionMode: payload.extractionMode,
        pdfStoragePath: payload.pdfStoragePath,
      },
      200,
    );
  } catch (error) {
    console.error("Archive error:", error);
    await reportError(error);
    return jsonResponse({ error: "Internal server error" }, 500);
  }
});
