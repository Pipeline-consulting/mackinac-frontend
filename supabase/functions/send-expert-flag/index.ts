import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.39.3";
import { Resend } from "npm:resend@2.0.0";
import React from "npm:react@18.3.1";
import { renderToStaticMarkup } from "npm:react-dom@18.3.1/server";
import { ExpertFlagEmail } from "../_shared/ExpertFlagEmail.tsx";
import {
  STATUS_LABELS,
  firstNameOf,
  isAllowedExpertEmail,
  resolveEmailBase,
  sameEmail,
  titleCase,
} from "../_shared/expertEmailCommon.ts";
import { userCanAccessBillTracker } from "../_shared/billTrackerAccess.ts";
import { initSentry, reportError } from "../_shared/sentry.ts";

// PIP-1397: put a roster expert on a bill's radar. Unlike send-expert-request
// this asks for nothing: no token, no request row, no position or assignment
// change. The flag is written first; the email is best effort and its failure
// is stored on the flag, never rolled back.

initSentry("mackinac");

const resend = new Resend(Deno.env.get("RESEND_API_KEY"));

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

interface SendExpertFlagBody {
  billId?: string;
  expertId?: string;
  note?: string | null;
  /** Localhost only (or the configured APP_BASE_URL). Lets local testing email to :8080. */
  appBaseUrl?: string;
}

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
    const supabaseClient = createClient(
      Deno.env.get("SUPABASE_URL") ?? "",
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "",
      { auth: { persistSession: false } }
    );

    const authHeader = req.headers.get("Authorization");
    if (!authHeader) {
      return jsonResponse({ error: "Missing authorization header" }, 401);
    }
    const {
      data: { user },
      error: userError,
    } = await supabaseClient.auth.getUser(authHeader.replace("Bearer ", ""));
    if (userError || !user) {
      return jsonResponse({ error: "Unauthorized" }, 401);
    }

    const canAccess = await userCanAccessBillTracker(supabaseClient, user);
    if (!canAccess) {
      return jsonResponse({ error: "Bill Tracker access required" }, 403);
    }

    const body: SendExpertFlagBody = await req.json();
    const billId = typeof body.billId === "string" ? body.billId.trim() : "";
    const expertId = typeof body.expertId === "string" ? body.expertId.trim() : "";
    if (!billId || !expertId) {
      return jsonResponse(
        { error: "billId and expertId are required", code: "invalid_body" },
        400
      );
    }
    const note =
      typeof body.note === "string" && body.note.trim() ? body.note.trim() : null;

    const [
      { data: bill, error: billError },
      { data: expert, error: expertError },
    ] = await Promise.all([
      supabaseClient
        .from("bills")
        .select("id, bill_type, bill_number, title, status, full_text_url")
        .eq("id", billId)
        .maybeSingle(),
      supabaseClient
        .from("bill_experts")
        .select("id, first_name, last_name, email, is_active")
        .eq("id", expertId)
        .maybeSingle(),
    ]);
    if (billError) throw billError;
    if (expertError) throw expertError;
    if (!bill) {
      return jsonResponse({ error: "Bill not found", code: "not_found" }, 404);
    }
    if (!expert) {
      return jsonResponse({ error: "Expert not found", code: "not_found" }, 404);
    }
    if (!expert.is_active) {
      return jsonResponse(
        { error: "That expert is deactivated", code: "inactive_expert" },
        400
      );
    }
    if (!isAllowedExpertEmail(expert.email)) {
      return jsonResponse(
        {
          error: "Expert email must be a @mackinac.org address",
          code: "invalid_email_domain",
        },
        400
      );
    }

    // The assigned expert is the one on the bill's position row, or the one
    // behind its newest pending/responded request (a one-off send has no
    // roster id, so the email is compared as well).
    //
    // Known race, accepted: this check and the insert below are separate round
    // trips, and send-expert-request clears the assignee's flag the same way.
    // If one person flags an expert while another assigns them to the same
    // bill, the expert can end up both assigned and flagged. It needs two
    // staff on one bill within a request's round trip, and the X on the flag
    // fixes it; closing it would need both writes to lock the bill row.
    const [
      { data: positionRow, error: positionError },
      { data: latestRequest, error: requestError },
    ] = await Promise.all([
      supabaseClient
        .from("mcpp_positions")
        .select("expert_id")
        .eq("bill_id", billId)
        .maybeSingle(),
      supabaseClient
        .from("bill_expert_requests")
        .select("expert_id, expert_email, status")
        .eq("bill_id", billId)
        .order("requested_at", { ascending: false })
        .limit(1)
        .maybeSingle(),
    ]);
    if (positionError) throw positionError;
    if (requestError) throw requestError;
    const liveRequest =
      latestRequest &&
      (latestRequest.status === "pending" || latestRequest.status === "responded")
        ? latestRequest
        : null;
    const alreadyAssigned =
      positionRow?.expert_id === expert.id ||
      liveRequest?.expert_id === expert.id ||
      sameEmail(liveRequest?.expert_email, expert.email);
    if (alreadyAssigned) {
      return jsonResponse(
        {
          error: `${expert.first_name} ${expert.last_name} is already assigned to this bill, so they already have it.`,
          code: "already_assigned",
        },
        409
      );
    }

    const { data: flag, error: insertError } = await supabaseClient
      .from("bill_expert_flags")
      .insert({
        bill_id: billId,
        expert_id: expert.id,
        note,
        flagged_by: user.id,
      })
      .select("id")
      .single();
    if (insertError) {
      if (insertError.code === "23505") {
        return jsonResponse(
          {
            error: `${expert.first_name} ${expert.last_name} is already flagged on this bill.`,
            code: "already_flagged",
          },
          409
        );
      }
      throw insertError;
    }
    const flagId = flag.id;

    // From here the flag is saved; nothing below may fail the request. A
    // failed bookkeeping write is logged and reported, never returned.
    const updateFlag = async (fields: Record<string, string | null>) => {
      const { error } = await supabaseClient
        .from("bill_expert_flags")
        .update(fields)
        .eq("id", flagId);
      if (error) {
        console.error("Could not record the email result on the flag", { flagId, error });
        await reportError(error);
      }
    };
    const recordEmailError = async (message: string) => {
      await updateFlag({ email_error: message });
      return jsonResponse({ id: flagId, emailSent: false, emailError: message }, 200);
    };

    try {
      const [{ data: profile }, { data: summaryRow }] = await Promise.all([
        supabaseClient.from("profiles").select("name, email").eq("id", user.id).maybeSingle(),
        supabaseClient
          .from("bill_generated_summaries")
          .select("summary")
          .eq("bill_id", billId)
          .is("superseded_by", null)
          .order("created_at", { ascending: false })
          .limit(1)
          .maybeSingle(),
      ]);

      const flaggerName =
        profile?.name?.trim() || profile?.email?.trim() || user.email || "A colleague";
      const generatedSummary =
        typeof summaryRow?.summary === "string" && summaryRow.summary.trim()
          ? summaryRow.summary.trim()
          : null;

      const appBaseUrl = resolveEmailBase(body.appBaseUrl);
      if (!appBaseUrl) {
        const error = new Error("APP_BASE_URL secret is not configured; email not sent");
        console.error(error.message, { billId, flagId });
        await reportError(error);
        return await recordEmailError(error.message);
      }

      const base = appBaseUrl.replace(/\/$/, "");
      const billDisplay = `${bill.bill_type} ${bill.bill_number}`;
      const billTitle =
        (typeof bill.title === "string" && bill.title.trim()) || billDisplay;
      const statusLabel =
        STATUS_LABELS[bill.status ?? ""] ?? titleCase(bill.status) ?? "Unknown";

      const emailHtml = renderToStaticMarkup(
        React.createElement(ExpertFlagEmail, {
          expertFirstName: firstNameOf(expert.first_name),
          flaggerName,
          billDisplay,
          billTitle,
          statusLabel,
          summary: generatedSummary ?? "",
          summaryUnavailable: !generatedSummary,
          flaggerNote: note,
          fullTextUrl: bill.full_text_url,
          jackUrl: `${base}/feed?bill_id=${billId}`,
          radarUrl: `${base}/my-bills?tab=radar`,
        })
      );

      const sendResult = await resend.emails.send({
        from: "Mackinac Center <noreply@research.mackinac.org>",
        to: [expert.email],
        subject: `FYI: ${billDisplay} flagged for your awareness`,
        html: emailHtml,
      });
      // Resend returns a plain { name, message } object, not an Error.
      if (sendResult.error) {
        throw new Error(
          sendResult.error.message || sendResult.error.name || "Resend rejected the email"
        );
      }

      await updateFlag({ email_sent_at: new Date().toISOString(), email_error: null });

      console.log(`Expert flag emailed for ${billDisplay} to ${expert.email}`);
      return jsonResponse({ id: flagId, emailSent: true }, 200);
    } catch (emailError: unknown) {
      const message =
        emailError instanceof Error ? emailError.message : String(emailError);
      console.error(`Failed to send expert flag email to ${expert.email}:`, emailError);
      await reportError(emailError);
      return await recordEmailError(message);
    }
  } catch (error: any) {
    console.error("Error in send-expert-flag function:", error);
    await reportError(error);
    return jsonResponse({ error: error.message }, 500);
  }
};

serve(handler);
