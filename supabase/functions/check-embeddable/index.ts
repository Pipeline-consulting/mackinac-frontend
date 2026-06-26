// Supabase Edge Function `check-embeddable`.
//
// Pre-flight HEAD/GET against a target URL to read framing headers before the
// client mounts a live cross-origin iframe. Fails open on timeout/errors so
// the in-browser onLoad detection + 4s timeout remain the backstop.
//
// Required env vars:
//   - SUPABASE_URL
//   - SUPABASE_SERVICE_ROLE_KEY
//
// Optional:
//   - EMBED_PARENT_ORIGIN (default https://research.mackinac.org)
//   - CHECK_EMBEDDABLE_TIMEOUT_MS (default 5000)
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { initSentry, reportError } from "../_shared/sentry.ts";

initSentry("mackinac");

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
};

interface CheckEmbeddableRequest {
  url: string;
}

interface CheckEmbeddableResponse {
  embeddable: boolean;
  reason?: string;
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

function getEmbedHost(): string {
  const configured = Deno.env.get("EMBED_PARENT_ORIGIN");
  const origin = configured ?? "https://research.mackinac.org";
  try {
    const host = new URL(origin).hostname.toLowerCase();
    if (!host) {
      throw new Error("EMBED_PARENT_ORIGIN has no hostname");
    }
    return host;
  } catch (err) {
    if (configured) {
      throw new Error(
        `Invalid EMBED_PARENT_ORIGIN: ${configured}`,
        { cause: err },
      );
    }
    return "research.mackinac.org";
  }
}

function getHeader(
  headers: Headers,
  name: string,
): string | null {
  return headers.get(name) ?? headers.get(name.toLowerCase());
}

function parseXFrameOptions(
  header: string | null,
  embedHost: string,
): CheckEmbeddableResponse | null {
  if (!header) return null;

  const primary = header.split(",")[0]?.trim() ?? "";
  const upper = primary.toUpperCase();

  if (upper === "DENY") {
    return { embeddable: false, reason: "X-Frame-Options: DENY" };
  }
  if (upper === "SAMEORIGIN") {
    return {
      embeddable: false,
      reason: "X-Frame-Options: SAMEORIGIN",
    };
  }
  if (upper.startsWith("ALLOW-FROM")) {
    const allowed = primary.slice(primary.indexOf(" ") + 1).trim().toLowerCase();
    if (allowed.includes(embedHost)) {
      return { embeddable: true };
    }
    return {
      embeddable: false,
      reason: "X-Frame-Options: ALLOW-FROM",
    };
  }

  return null;
}

function extractFrameAncestors(csp: string): string | null {
  for (const directive of csp.split(";")) {
    const trimmed = directive.trim();
    if (trimmed.toLowerCase().startsWith("frame-ancestors")) {
      return trimmed.slice("frame-ancestors".length).trim();
    }
  }
  return null;
}

function hostMatchesEmbedAncestor(token: string, embedHost: string): boolean {
  const normalized = token.toLowerCase();
  if (normalized === embedHost) return true;
  if (normalized.startsWith("*.")) {
    const suffix = normalized.slice(2);
    return embedHost === suffix || embedHost.endsWith(`.${suffix}`);
  }
  try {
    const host = new URL(token).hostname.toLowerCase();
    return host === embedHost || host.endsWith(`.${embedHost}`);
  } catch {
    return normalized.includes(embedHost);
  }
}

function parseFrameAncestors(
  ancestors: string,
  embedHost: string,
): CheckEmbeddableResponse {
  const tokens = ancestors.split(/\s+/).filter(Boolean);
  if (tokens.length === 0) {
    return { embeddable: true };
  }
  if (tokens.includes("'none'")) {
    return {
      embeddable: false,
      reason: "Content-Security-Policy: frame-ancestors 'none'",
    };
  }
  if (tokens.includes("*")) {
    return { embeddable: true };
  }
  if (tokens.includes("'self'")) {
    return {
      embeddable: false,
      reason: "Content-Security-Policy: frame-ancestors 'self'",
    };
  }

  const allowsEmbed = tokens.some((token) =>
    hostMatchesEmbedAncestor(token, embedHost)
  );
  if (allowsEmbed) {
    return { embeddable: true };
  }

  return {
    embeddable: false,
    reason: "Content-Security-Policy: frame-ancestors",
  };
}

function evaluateEmbeddability(headers: Headers): CheckEmbeddableResponse {
  const embedHost = getEmbedHost();

  const csp = getHeader(headers, "Content-Security-Policy");
  if (csp) {
    const ancestors = extractFrameAncestors(csp);
    if (ancestors) {
      return parseFrameAncestors(ancestors, embedHost);
    }
  }

  const xfo = parseXFrameOptions(
    getHeader(headers, "X-Frame-Options"),
    embedHost,
  );
  if (xfo) return xfo;

  return { embeddable: true };
}

function shouldRetryWithGet(response: Response): boolean {
  return response.status === 405 ||
    response.status === 501 ||
    response.status === 403;
}

async function fetchTargetHeaders(
  targetUrl: string,
  timeoutMs: number,
): Promise<Headers> {
  const signal = AbortSignal.timeout(timeoutMs);
  const requestInit = {
    redirect: "follow" as const,
    signal,
    headers: {
      "User-Agent": "MackinacResearchEmbedCheck/1.0",
      Accept: "text/html,*/*",
    },
  };

  let response = await fetch(targetUrl, { ...requestInit, method: "HEAD" });
  if (shouldRetryWithGet(response)) {
    response = await fetch(targetUrl, { ...requestInit, method: "GET" });
  }
  return response.headers;
}

export function checkEmbeddabilityFromHeaders(
  headers: Headers,
): CheckEmbeddableResponse {
  return evaluateEmbeddability(headers);
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    const supabaseServiceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    const timeoutMs = Number.parseInt(
      Deno.env.get("CHECK_EMBEDDABLE_TIMEOUT_MS") ?? "5000",
      10,
    );

    if (!supabaseUrl || !supabaseServiceKey) {
      console.error("Missing SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY");
      return jsonResponse({ error: "Server misconfigured" }, 500);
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

    if (userError) {
      console.error("Auth verification failed:", userError);
      await reportError(userError);
      return jsonResponse({ error: "Auth verification failed" }, 500);
    }

    if (!user) {
      return jsonResponse({ error: "Unauthorized" }, 401);
    }

    // Validate embed origin config before any outbound fetch.
    getEmbedHost();

    let parsed: CheckEmbeddableRequest;
    try {
      parsed = (await req.json()) as CheckEmbeddableRequest;
    } catch {
      return jsonResponse({ error: "Invalid JSON body" }, 400);
    }

    const { url } = parsed;
    if (!url) {
      return jsonResponse({ error: "URL is required" }, 400);
    }

    let targetUrl: URL;
    try {
      targetUrl = new URL(url);
    } catch {
      return jsonResponse({ error: "Invalid URL" }, 400);
    }
    if (!["http:", "https:"].includes(targetUrl.protocol)) {
      return jsonResponse({ error: "URL must be http or https" }, 400);
    }

    console.log(`Checking embeddability: url=${url} user=${user.id}`);

    try {
      const headers = await fetchTargetHeaders(
        targetUrl.toString(),
        Number.isFinite(timeoutMs) ? timeoutMs : 5000,
      );
      const result = evaluateEmbeddability(headers);
      console.log(
        `Embeddability result for ${url}: embeddable=${result.embeddable}${
          result.reason ? ` reason=${result.reason}` : ""
        }`,
      );
      return jsonResponse(result, 200);
    } catch (err) {
      // Target unreachable or timed out — fail open so live iframe + timeout backstop apply.
      console.warn(`Embeddability check failed open for ${url}:`, err);
      return jsonResponse({ embeddable: true }, 200);
    }
  } catch (error) {
    console.error("Check embeddable internal error:", error);
    await reportError(error);
    return jsonResponse({ error: "Internal server error" }, 500);
  }
});
