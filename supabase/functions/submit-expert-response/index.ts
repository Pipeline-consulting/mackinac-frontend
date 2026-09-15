import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.39.3";
import { hashToken } from "../_shared/expertTokens.ts";
import { initSentry, reportError } from "../_shared/sentry.ts";

initSentry("mackinac");

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const POSITIONS = new Set(["support", "oppose", "neutral", "no_position"]);
const PRIORITIES = new Set(["high", "medium", "low"]);

function jsonResponse(body: unknown, status: number): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json", ...corsHeaders },
  });
}

const handler = async (req: Request): Promise<Response> => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const body = await req.json();
    const token = typeof body.token === "string" ? body.token.trim() : "";
    const position = typeof body.position === "string" ? body.position.trim() : "";
    const rawPriority = body.priority;
    const reasoning =
      typeof body.reasoning === "string" && body.reasoning.trim()
        ? body.reasoning.trim()
        : null;

    if (!token) {
      return jsonResponse({ error: "token is required", code: "invalid" }, 400);
    }
    if (!POSITIONS.has(position)) {
      return jsonResponse(
        { error: "position must be support, oppose, neutral, or no_position", code: "invalid_body" },
        400
      );
    }

    let priority: string | null = null;
    if (rawPriority != null && rawPriority !== "" && rawPriority !== "none") {
      if (typeof rawPriority !== "string" || !PRIORITIES.has(rawPriority)) {
        return jsonResponse(
          { error: "priority must be high, medium, low, or none", code: "invalid_body" },
          400
        );
      }
      priority = rawPriority;
    }

    const supabaseClient = createClient(
      Deno.env.get("SUPABASE_URL") ?? "",
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "",
      { auth: { persistSession: false } }
    );

    const tokenHash = await hashToken(token);
    const { data: request, error: requestError } = await supabaseClient
      .from("bill_expert_requests")
      .select("id, status, token_expires_at")
      .eq("token_hash", tokenHash)
      .maybeSingle();
    if (requestError) throw requestError;
    if (!request) {
      return jsonResponse({ error: "This link is not valid", code: "invalid" }, 404);
    }

    if (request.status === "responded") {
      return jsonResponse(
        { error: "This request was already answered", code: "already_answered" },
        409
      );
    }
    if (request.status === "cancelled") {
      return jsonResponse(
        { error: "This request was cancelled", code: "cancelled" },
        410
      );
    }

    const expired =
      request.status === "expired" ||
      new Date(request.token_expires_at).getTime() <= Date.now();
    if (expired) {
      if (request.status === "pending") {
        await supabaseClient
          .from("bill_expert_requests")
          .update({ status: "expired" })
          .eq("id", request.id)
          .eq("status", "pending");
      }
      return jsonResponse({ error: "This link has expired", code: "expired" }, 410);
    }

    const { data: updated, error: updateError } = await supabaseClient
      .from("bill_expert_requests")
      .update({
        status: "responded",
        response_position: position,
        response_priority: priority,
        response_reasoning: reasoning,
        responded_at: new Date().toISOString(),
      })
      .eq("id", request.id)
      .eq("status", "pending")
      .select("id")
      .maybeSingle();
    if (updateError) throw updateError;
    if (!updated) {
      return jsonResponse(
        { error: "This request was already answered", code: "already_answered" },
        409
      );
    }

    return jsonResponse({ ok: true }, 200);
  } catch (error: any) {
    console.error("Error in submit-expert-response function:", error);
    await reportError(error);
    return jsonResponse({ error: error.message, code: "error" }, 500);
  }
};

serve(handler);
