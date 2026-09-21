import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.39.3";
import { Resend } from "npm:resend@2.0.0";
import React from "npm:react@18.3.1";
import { renderToStaticMarkup } from "npm:react-dom@18.3.1/server";
import { PrivateVisibilityAlertEmail } from "../_shared/PrivateVisibilityAlertEmail.tsx";
import { userCanAccessBillTracker } from "../_shared/billTrackerAccess.ts";
import { initSentry, reportError } from "../_shared/sentry.ts";

initSentry("mackinac");

const resend = new Resend(Deno.env.get("RESEND_API_KEY"));

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

interface PrivateVisibilityAlertRequest {
  billId: string;
}

function jsonResponse(body: unknown, status: number): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json", ...corsHeaders },
  });
}

function titleCase(value: string | null): string | null {
  if (!value) return null;
  return value
    .split("_")
    .join(" ")
    .replace(/^./, (c) => c.toUpperCase());
}

const handler = async (req: Request): Promise<Response> => {
  // Handle CORS preflight requests
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const supabaseClient = createClient(
      Deno.env.get("SUPABASE_URL") ?? "",
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "",
      { auth: { persistSession: false } }
    );

    // The authenticated caller is "who changed it" — never trust a client-supplied name.
    const authHeader = req.headers.get("Authorization");
    if (!authHeader) {
      return jsonResponse({ error: "Missing authorization header" }, 401);
    }
    const { data: { user }, error: userError } = await supabaseClient.auth.getUser(
      authHeader.replace("Bearer ", "")
    );
    if (userError || !user) {
      console.error("User authentication failed:", userError);
      return jsonResponse({ error: "Unauthorized" }, 401);
    }

    const canAccess = await userCanAccessBillTracker(supabaseClient, user.id);
    if (!canAccess) {
      return jsonResponse({ error: "Bill Tracker access required" }, 403);
    }

    const { billId }: PrivateVisibilityAlertRequest = await req.json();
    if (typeof billId !== "string" || !billId) {
      return jsonResponse({ error: "billId is required" }, 400);
    }

    const { data: bill, error: billError } = await supabaseClient
      .from("bills")
      .select("bill_type, bill_number, title, legislative_cycle")
      .eq("id", billId)
      .maybeSingle();
    if (billError) throw billError;
    if (!bill) {
      return jsonResponse({ error: "Bill not found" }, 404);
    }

    // Guard against stray invocations: only alert when the bill really is Private now.
    const { data: position, error: positionError } = await supabaseClient
      .from("mcpp_positions")
      .select("is_published, previous_is_published, position, priority, set_at")
      .eq("bill_id", billId)
      .maybeSingle();
    if (positionError) throw positionError;
    if (!position || position.is_published !== false) {
      console.log(`Skipping alert for bill ${billId}: is_published is not false`);
      return jsonResponse({ skipped: true }, 200);
    }

    const { data: profile } = await supabaseClient
      .from("profiles")
      .select("name, email")
      .eq("id", user.id)
      .maybeSingle();
    const changedByEmail = profile?.email ?? user.email ?? "unknown";
    const changedByName = profile?.name ?? changedByEmail;

    const recipients = (Deno.env.get("GA_ALERT_EMAILS") ?? "")
      .split(",")
      .map((email) => email.trim())
      .filter(Boolean);
    if (recipients.length === 0) {
      const error = new Error("GA_ALERT_EMAILS secret is not configured; alert not sent");
      console.error(error.message, { billId });
      await reportError(error);
      return jsonResponse({ error: error.message }, 500);
    }

    const appBaseUrl = Deno.env.get("APP_BASE_URL");
    if (!appBaseUrl) {
      const error = new Error("APP_BASE_URL secret is not configured; alert not sent");
      console.error(error.message, { billId });
      await reportError(error);
      return jsonResponse({ error: error.message }, 500);
    }
    const billUrl = `${appBaseUrl.replace(/\/$/, "")}/feed?bill_id=${billId}`;
    const previousVisibility = position.previous_is_published === true ? "Public" : "Unset";

    const billDisplay = `${bill.bill_type} ${bill.bill_number}`;
    const changedAt = new Date(position.set_at).toLocaleString("en-US", {
      dateStyle: "medium",
      timeStyle: "short",
      timeZone: "America/Detroit",
    }) + " ET";

    const emailHtml = renderToStaticMarkup(
      React.createElement(PrivateVisibilityAlertEmail, {
        billDisplay,
        billTitle: bill.title ?? "(untitled)",
        legislativeCycle: bill.legislative_cycle,
        changedByName,
        changedByEmail,
        previousVisibility,
        changedAt,
        position: titleCase(position.position),
        priority: titleCase(position.priority),
        billUrl,
      })
    );

    const results = await Promise.allSettled(
      recipients.map((email) =>
        resend.emails.send({
          from: "Mackinac Center <noreply@research.mackinac.org>",
          to: [email],
          subject: `[MCPP Bill Tracker] Bill marked PRIVATE: ${billDisplay}`,
          html: emailHtml,
        }).then((response) => {
          if (response.error) throw response.error;
          return response;
        })
      )
    );

    const failed: string[] = [];
    results.forEach((result, index) => {
      if (result.status === "rejected") {
        failed.push(recipients[index]);
        console.error(
          `Failed to send private-visibility alert to ${recipients[index]}:`,
          result.reason
        );
      }
    });
    if (failed.length > 0) {
      await reportError(
        new Error(`Private-visibility alert failed for ${failed.length}/${recipients.length} recipient(s)`)
      );
    }
    if (failed.length === recipients.length) {
      return jsonResponse({ error: "All alert emails failed to send", failed }, 500);
    }

    console.log(
      `Private-visibility alert sent for ${billDisplay} to ${recipients.length - failed.length}/${recipients.length} recipient(s)`
    );
    return jsonResponse({ sent: recipients.length - failed.length, failed }, 200);
  } catch (error: any) {
    console.error("Error in send-private-visibility-alert function:", error);
    await reportError(error);
    return jsonResponse({ error: error.message }, 500);
  }
};

serve(handler);
