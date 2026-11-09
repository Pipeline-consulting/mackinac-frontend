import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.39.3";
import { Resend } from "npm:resend@2.0.0";
import React from "npm:react@18.3.1";
import { renderToStaticMarkup } from "npm:react-dom@18.3.1/server";
import { ExpertRequestEmail } from "../_shared/ExpertRequestEmail.tsx";
import {
  NO_POSITION_DEFAULT_BASIS,
  rewriteSuggestionOpening,
  shortSuggestionText,
} from "../_shared/aiSuggestionText.ts";
import {
  EMAIL_RE,
  STATUS_LABELS,
  exactIlike,
  firstNameOf,
  isAllowedExpertEmail,
  resolveEmailBase,
  sameEmail,
  titleCase,
} from "../_shared/expertEmailCommon.ts";
import { hashToken, mintToken, tokenExpiresAt } from "../_shared/expertTokens.ts";
import { userCanAccessBillTracker } from "../_shared/billTrackerAccess.ts";
import { initSentry, reportError } from "../_shared/sentry.ts";

initSentry("mackinac");

const resend = new Resend(Deno.env.get("RESEND_API_KEY"));

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const POSITION_LABELS: Record<string, string> = {
  support: "Support",
  oppose: "Oppose",
  neutral: "Neutral",
  no_position: "No position",
};

// Keep in sync with PRIORITY_OPTIONS in src/data/bills.ts.
const PRIORITY_LABELS: Record<string, string> = {
  high: "High",
  medium: "Medium",
  low: "Low",
  unimportant: "Unimportant",
};

interface OneOff {
  firstName: string;
  lastName: string;
  email: string;
}

interface SendExpertRequestBody {
  billId?: string;
  expertId?: string;
  oneOff?: OneOff;
  note?: string | null;
  resend?: boolean;
  /** Localhost only (or the configured APP_BASE_URL). Lets local testing email to :8080. */
  appBaseUrl?: string;
}

function jsonResponse(body: unknown, status: number): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json", ...corsHeaders },
  });
}

/**
 * Removes the assignee's flag on the bill. A one-off email can still belong to
 * a roster expert, so roster rows are matched by email as well as by id. Not
 * atomic with send-expert-flag's "already assigned" check; see the race note
 * there.
 */
async function clearFlagsForAssignee(
  supabaseClient: ReturnType<typeof createClient>,
  billId: string,
  expertId: string | null,
  expertEmail: string
) {
  try {
    const { data: rosterMatches, error: rosterError } = await supabaseClient
      .from("bill_experts")
      .select("id")
      .ilike("email", exactIlike(expertEmail));
    if (rosterError) throw rosterError;
    const ids = [
      ...new Set([
        ...(expertId ? [expertId] : []),
        ...(rosterMatches ?? []).map((row: { id: string }) => row.id),
      ]),
    ];
    if (ids.length === 0) return;
    const { error: deleteError } = await supabaseClient
      .from("bill_expert_flags")
      .delete()
      .eq("bill_id", billId)
      .in("expert_id", ids);
    // Before the PIP-1397 migration there are no flags to clear.
    if (deleteError && deleteError.code !== "PGRST205" && deleteError.code !== "42P01") {
      throw deleteError;
    }
  } catch (error) {
    console.error("Could not clear the assignee's flag", { billId, error });
    await reportError(error);
  }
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

    const body: SendExpertRequestBody = await req.json();
    const billId = typeof body.billId === "string" ? body.billId.trim() : "";
    if (!billId) {
      return jsonResponse({ error: "billId is required", code: "invalid_body" }, 400);
    }

    const note =
      typeof body.note === "string" && body.note.trim() ? body.note.trim() : null;

    const { data: bill, error: billError } = await supabaseClient
      .from("bills")
      .select(
        "id, bill_type, bill_number, title, description, status, full_text_url"
      )
      .eq("id", billId)
      .maybeSingle();
    if (billError) throw billError;
    if (!bill) {
      return jsonResponse({ error: "Bill not found", code: "not_found" }, 404);
    }

    const { data: pending, error: pendingError } = await supabaseClient
      .from("bill_expert_requests")
      .select("id, expert_id, expert_email, email_error, note, requested_by")
      .eq("bill_id", billId)
      .eq("status", "pending")
      .maybeSingle();
    if (pendingError) throw pendingError;

    let expertId: string | null = null;
    let expertName = "";
    let expertEmail = "";
    let expertFirstName = "";

    if (body.resend) {
      if (!pending) {
        return jsonResponse(
          { error: "No pending request to resend", code: "not_found" },
          404
        );
      }
      expertId = pending.expert_id;
      expertEmail = pending.expert_email;
    } else if (typeof body.expertId === "string" && body.expertId) {
      const { data: expert, error: expertError } = await supabaseClient
        .from("bill_experts")
        .select("id, first_name, last_name, email, is_active")
        .eq("id", body.expertId)
        .maybeSingle();
      if (expertError) throw expertError;
      if (!expert) {
        return jsonResponse({ error: "Expert not found", code: "not_found" }, 404);
      }
      if (!expert.is_active) {
        return jsonResponse(
          { error: "That expert is deactivated", code: "inactive_expert" },
          400
        );
      }
      expertId = expert.id;
      expertFirstName = expert.first_name;
      expertName = `${expert.first_name} ${expert.last_name}`.trim();
      expertEmail = expert.email;
    } else if (body.oneOff) {
      const firstName = String(body.oneOff.firstName ?? "").trim();
      const lastName = String(body.oneOff.lastName ?? "").trim();
      const email = String(body.oneOff.email ?? "").trim().toLowerCase();
      if (!firstName || !lastName || !EMAIL_RE.test(email)) {
        return jsonResponse(
          {
            error: "One-off send needs a first name, last name, and valid email",
            code: "invalid_body",
          },
          400
        );
      }
      // A deactivated expert was removed on purpose; typing their address must
      // not route around that (PIP-1518).
      const { data: rosterMatch, error: rosterMatchError } = await supabaseClient
        .from("bill_experts")
        .select("is_active")
        .ilike("email", exactIlike(email))
        .maybeSingle();
      if (rosterMatchError) throw rosterMatchError;
      if (rosterMatch && !rosterMatch.is_active) {
        return jsonResponse(
          { error: "That expert is deactivated", code: "inactive_expert" },
          400
        );
      }
      expertFirstName = firstName;
      expertName = `${firstName} ${lastName}`;
      expertEmail = email;
    } else {
      return jsonResponse(
        { error: "expertId or oneOff is required", code: "invalid_body" },
        400
      );
    }

    if (!isAllowedExpertEmail(expertEmail)) {
      return jsonResponse(
        {
          error: "Expert email must be a @mackinac.org address",
          code: "invalid_email_domain",
        },
        400
      );
    }

    if (pending && !body.resend) {
      const sameExpert = sameEmail(pending.expert_email, expertEmail);
      if (sameExpert) {
        return jsonResponse(
          {
            error: "A request is already pending for this bill",
            code: "pending_exists",
          },
          409
        );
      }
      const { error: cancelError } = await supabaseClient
        .from("bill_expert_requests")
        .update({ status: "cancelled" })
        .eq("id", pending.id)
        .eq("status", "pending");
      if (cancelError) throw cancelError;
    }

    // A resend from the bill card carries no note: the request still belongs to
    // whoever made it, so the email names them as the assigner and keeps their
    // stored note. A resend with a new note makes the resender its author
    // (stored as requested_by below).
    const keepsRequest = Boolean(body.resend && !note);
    const storedNote =
      keepsRequest && typeof pending?.note === "string" && pending.note.trim()
        ? pending.note.trim()
        : null;
    const emailNote = note ?? storedNote;
    const requesterId =
      keepsRequest && pending?.requested_by && pending.requested_by !== user.id
        ? pending.requested_by
        : null;

    // Independent reads for the email, in parallel.
    const [
      { data: profile },
      { data: requester },
      { data: summaryRow },
      { data: positionRow },
      { data: suggestionRow, error: suggestionError },
    ] = await Promise.all([
      supabaseClient.from("profiles").select("name, email").eq("id", user.id).maybeSingle(),
      requesterId
        ? supabaseClient.from("profiles").select("name, email").eq("id", requesterId).maybeSingle()
        : Promise.resolve({ data: null }),
      supabaseClient
        .from("bill_generated_summaries")
        .select("summary")
        .eq("bill_id", billId)
        .is("superseded_by", null)
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle(),
      supabaseClient
        .from("mcpp_positions")
        .select("position, priority")
        .eq("bill_id", billId)
        .maybeSingle(),
      // JACK's active suggestion, the same row the bill page shows (newest not
      // superseded). Optional: a failed read leaves it out of the email.
      supabaseClient
        .from("ai_position_suggestions")
        .select("position, basis_summary, rationale")
        .eq("bill_id", billId)
        .is("superseded_by", null)
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle(),
    ]);

    const senderName =
      profile?.name?.trim() || profile?.email?.trim() || user.email || "A colleague";
    const requesterName = requester?.name?.trim() || requester?.email?.trim() || null;
    // The original requester when someone else resends; the sender when that
    // requester's profile is gone.
    const assignerName = requesterName ?? senderName;
    // A stored note whose author cannot be named gets a plain "Note" label
    // rather than the resender's name.
    const noteAuthorFirstName =
      requesterId && !requesterName ? null : firstNameOf(assignerName);

    const generatedSummary =
      typeof summaryRow?.summary === "string" && summaryRow.summary.trim()
        ? summaryRow.summary.trim()
        : null;

    if (suggestionError) {
      console.error("Could not read the AI position suggestion", { billId, suggestionError });
    }
    // The basis summary the bill page shows; when it is empty, the first
    // sentence or two of the rationale; for "No position" with neither, the
    // bill page's default text.
    const aiSuggestion = suggestionRow?.position
      ? {
          positionLabel:
            POSITION_LABELS[suggestionRow.position] ?? titleCase(suggestionRow.position) ?? "",
          basis:
            shortSuggestionText(
              rewriteSuggestionOpening(suggestionRow.position, suggestionRow.basis_summary),
            ) ??
            shortSuggestionText(
              rewriteSuggestionOpening(suggestionRow.position, suggestionRow.rationale),
            ) ??
            (suggestionRow.position === "no_position"
              ? shortSuggestionText(NO_POSITION_DEFAULT_BASIS)
              : null),
        }
      : null;

    const token = mintToken();
    const tokenHash = await hashToken(token);
    const expiresAt = tokenExpiresAt();

    let requestId: string;

    if (body.resend && pending) {
      const { error: updateError } = await supabaseClient
        .from("bill_expert_requests")
        .update({
          token_hash: tokenHash,
          token_expires_at: expiresAt,
          email_error: null,
          note: note ?? undefined,
          // The note and its author stay together, so a later resend credits
          // the person who wrote it.
          requested_by: note ? user.id : undefined,
        })
        .eq("id", pending.id);
      if (updateError) throw updateError;
      requestId = pending.id;

      const { data: existing } = await supabaseClient
        .from("bill_expert_requests")
        .select("expert_name")
        .eq("id", pending.id)
        .maybeSingle();
      expertName = existing?.expert_name || expertEmail;
      expertFirstName = firstNameOf(expertName);
    } else {
      const { data: inserted, error: insertError } = await supabaseClient
        .from("bill_expert_requests")
        .insert({
          bill_id: billId,
          expert_id: expertId,
          expert_name: expertName,
          expert_email: expertEmail,
          note,
          requested_by: user.id,
          token_hash: tokenHash,
          token_expires_at: expiresAt,
          status: "pending",
        })
        .select("id")
        .single();
      if (insertError) {
        if (insertError.code === "23505") {
          return jsonResponse(
            {
              error: "A request is already pending for this bill",
              code: "pending_exists",
            },
            409
          );
        }
        throw insertError;
      }
      requestId = inserted.id;
    }

    // The assigned expert cannot also be flagged on the bill (PIP-1397). An
    // assignment supersedes awareness, so their flag goes. Best effort: a
    // failure here never undoes the assignment.
    if (!body.resend) {
      await clearFlagsForAssignee(supabaseClient, billId, expertId, expertEmail);
    }

    const { error: positionUpsertError } = await supabaseClient
      .from("mcpp_positions")
      .upsert(
        { bill_id: billId, expert_id: expertId },
        { onConflict: "bill_id" }
      );
    if (positionUpsertError) {
      const error = new Error(
        `Request saved, but assignment could not be stored: ${positionUpsertError.message}`
      );
      console.error(error.message, { billId, requestId });
      await reportError(error);
      await supabaseClient
        .from("bill_expert_requests")
        .update({ email_error: error.message })
        .eq("id", requestId);
      return jsonResponse(
        { id: requestId, emailSent: false, emailError: error.message },
        200
      );
    }

    const appBaseUrl = resolveEmailBase(body.appBaseUrl);
    if (!appBaseUrl) {
      const error = new Error("APP_BASE_URL secret is not configured; email not sent");
      console.error(error.message, { billId, requestId });
      await reportError(error);
      await supabaseClient
        .from("bill_expert_requests")
        .update({ email_error: error.message })
        .eq("id", requestId);
      return jsonResponse(
        { id: requestId, emailSent: false, emailError: error.message },
        200
      );
    }

    const base = appBaseUrl.replace(/\/$/, "");
    const responseBase = `${base}/expert-response?token=${encodeURIComponent(token)}`;
    const billDisplay = `${bill.bill_type} ${bill.bill_number}`;
    const billTitle =
      (typeof bill.title === "string" && bill.title.trim()) || billDisplay;
    const statusLabel =
      STATUS_LABELS[bill.status ?? ""] ??
      titleCase(bill.status) ??
      "Unknown";

    const emailHtml = renderToStaticMarkup(
      React.createElement(ExpertRequestEmail, {
        expertFirstName,
        assignerName,
        billDisplay,
        billTitle,
        statusLabel,
        summary: generatedSummary ?? "",
        summaryUnavailable: !generatedSummary,
        assignerNote: emailNote,
        noteAuthorFirstName,
        aiSuggestion,
        currentPosition: positionRow?.position
          ? POSITION_LABELS[positionRow.position] ?? titleCase(positionRow.position)
          : null,
        currentPriority: positionRow?.priority
          ? PRIORITY_LABELS[positionRow.priority] ?? titleCase(positionRow.priority)
          : null,
        fullTextUrl: bill.full_text_url,
        jackUrl: `${base}/feed?bill_id=${billId}`,
        supportUrl: `${responseBase}&position=support`,
        opposeUrl: `${responseBase}&position=oppose`,
        neutralUrl: `${responseBase}&position=neutral`,
        noPositionUrl: `${responseBase}&position=no_position`,
        supportLabel: POSITION_LABELS.support,
        opposeLabel: POSITION_LABELS.oppose,
        neutralLabel: POSITION_LABELS.neutral,
        noPositionLabel: POSITION_LABELS.no_position,
      })
    );

    try {
      const sendResult = await resend.emails.send({
        from: "Mackinac Center <noreply@research.mackinac.org>",
        to: [expertEmail],
        subject: `Assigned to you: ${billDisplay} (position and priority)`,
        html: emailHtml,
      });
      // Resend returns a plain { name, message } object, not an Error, so
      // wrap it or the stored email_error reads "[object Object]".
      if (sendResult.error) {
        throw new Error(
          sendResult.error.message || sendResult.error.name || "Resend rejected the email"
        );
      }

      await supabaseClient
        .from("bill_expert_requests")
        .update({
          email_sent_at: new Date().toISOString(),
          email_error: null,
        })
        .eq("id", requestId);

      console.log(`Expert request emailed for ${billDisplay} to ${expertEmail}`);
      return jsonResponse({ id: requestId, emailSent: true }, 200);
    } catch (emailError: unknown) {
      const message =
        emailError instanceof Error ? emailError.message : String(emailError);
      console.error(`Failed to send expert request email to ${expertEmail}:`, emailError);
      await reportError(emailError);
      await supabaseClient
        .from("bill_expert_requests")
        .update({ email_error: message })
        .eq("id", requestId);
      return jsonResponse(
        { id: requestId, emailSent: false, emailError: message },
        200
      );
    }
  } catch (error: any) {
    console.error("Error in send-expert-request function:", error);
    await reportError(error);
    return jsonResponse({ error: error.message }, 500);
  }
};

serve(handler);
