import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.39.3";
import { hashToken } from "../_shared/expertTokens.ts";
import { initSentry, reportError } from "../_shared/sentry.ts";

initSentry("mackinac");

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const STATUS_LABELS: Record<string, string> = {
  introduced: "Introduced",
  in_committee: "In Committee",
  committee_passed: "Committee Passed",
  passed_house: "Passed House",
  passed_senate: "Passed Senate",
  enrolled: "Enrolled",
  signed: "Signed",
  vetoed: "Vetoed",
  died: "Died",
};

function jsonResponse(body: unknown, status: number): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json", ...corsHeaders },
  });
}

function titleCase(value: string | null | undefined): string | null {
  if (!value) return null;
  return value
    .split("_")
    .join(" ")
    .replace(/^./, (c) => c.toUpperCase());
}

const handler = async (req: Request): Promise<Response> => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const body = await req.json();
    const token = typeof body.token === "string" ? body.token.trim() : "";
    if (!token) {
      return jsonResponse({ error: "token is required", code: "invalid" }, 400);
    }

    const supabaseClient = createClient(
      Deno.env.get("SUPABASE_URL") ?? "",
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "",
      { auth: { persistSession: false } }
    );

    const tokenHash = await hashToken(token);
    const { data: request, error: requestError } = await supabaseClient
      .from("bill_expert_requests")
      .select(
        "id, bill_id, expert_name, expert_email, note, status, token_expires_at, requested_by"
      )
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

    const { data: bill, error: billError } = await supabaseClient
      .from("bills")
      .select("bill_type, bill_number, title, status, full_text_url")
      .eq("id", request.bill_id)
      .maybeSingle();
    if (billError) throw billError;
    if (!bill) {
      return jsonResponse({ error: "Bill not found", code: "invalid" }, 404);
    }

    const { data: summaryRow } = await supabaseClient
      .from("bill_generated_summaries")
      .select("summary")
      .eq("bill_id", request.bill_id)
      .is("superseded_by", null)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    const summary =
      typeof summaryRow?.summary === "string" && summaryRow.summary.trim()
        ? summaryRow.summary.trim()
        : null;

    let assignerName: string | null = null;
    if (request.requested_by) {
      const { data: profile } = await supabaseClient
        .from("profiles")
        .select("name, email")
        .eq("id", request.requested_by)
        .maybeSingle();
      assignerName =
        profile?.name?.trim() || profile?.email?.trim() || null;
    }

    const billDisplay = `${bill.bill_type} ${bill.bill_number}`;
    return jsonResponse(
      {
        billDisplay,
        billTitle:
          (typeof bill.title === "string" && bill.title.trim()) || billDisplay,
        statusLabel:
          STATUS_LABELS[bill.status ?? ""] ?? titleCase(bill.status) ?? "Unknown",
        summary,
        summaryUnavailable: !summary,
        assignerName,
        assignerNote: request.note,
        expertName: request.expert_name,
        fullTextUrl: bill.full_text_url,
      },
      200
    );
  } catch (error: any) {
    console.error("Error in get-expert-request function:", error);
    await reportError(error);
    return jsonResponse({ error: error.message, code: "error" }, 500);
  }
};

serve(handler);
