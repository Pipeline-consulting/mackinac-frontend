import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import { Resend } from "npm:resend@2.0.0";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.1";
import * as ReactDOMServer from "npm:react-dom@18.3.1/server";
import { MeetingNotesEmail } from "../_shared/MeetingNotesEmail.tsx";
import { initSentry, reportError } from "../_shared/sentry.ts";

initSentry("mackinac");

const resend = new Resend(Deno.env.get("RESEND_API_KEY"));

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

interface SendMeetingNotesRequest {
  recipientIds: string[];
  donorName: string;
  meetingType: string;
  meetingDate: string;
  questions: Array<{ question: string; answer: string }>;
  transcript: string;
  senderName: string;
}

const handler = async (req: Request): Promise<Response> => {
  // Handle CORS preflight requests
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const {
      recipientIds,
      donorName,
      meetingType,
      meetingDate,
      questions,
      transcript,
      senderName,
    }: SendMeetingNotesRequest = await req.json();

    // Validate required fields
    if (!recipientIds || recipientIds.length === 0) {
      throw new Error("No recipients specified");
    }

    if (!donorName || !meetingType || !meetingDate) {
      throw new Error("Missing required meeting details");
    }

    // Create Supabase client with service role
    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const supabaseServiceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const supabase = createClient(supabaseUrl, supabaseServiceKey);

    // Fetch recipient profiles
    const { data: recipients, error: recipientsError } = await supabase
      .from("profiles")
      .select("id, name, email")
      .in("id", recipientIds);

    if (recipientsError) {
      console.error("Error fetching recipients:", recipientsError);
      throw new Error("Failed to fetch recipient information");
    }

    if (!recipients || recipients.length === 0) {
      throw new Error("No valid recipients found");
    }

    console.log(`Sending meeting notes to ${recipients.length} recipients`);

    // Send emails to each recipient
    const emailResults = await Promise.allSettled(
      recipients.map(async (recipient) => {
        if (!recipient.email) {
          console.warn(`Recipient ${recipient.id} has no email address`);
          return { success: false, recipientId: recipient.id, error: "No email address" };
        }

        const emailHtml = ReactDOMServer.renderToStaticMarkup(
          MeetingNotesEmail({
            recipientName: recipient.name || "Team Member",
            senderName,
            donorName,
            meetingType,
            meetingDate,
            questions,
            transcript,
          })
        );

        const emailResponse = await resend.emails.send({
          from: "Mackinac Center <noreply@research.mackinac.org>",
          to: [recipient.email],
          subject: `Meeting Notes: ${donorName} - ${meetingType}`,
          html: emailHtml,
        });

        console.log(`Email response for ${recipient.email}:`, emailResponse);

        if (emailResponse.error) {
          console.error(`Email failed for ${recipient.email}:`, emailResponse.error);
          return { success: false, recipientId: recipient.id, error: emailResponse.error.message };
        }

        return { success: true, recipientId: recipient.id, email: recipient.email };
      })
    );

    // Summarize results
    const successful = emailResults.filter(
      (r) => r.status === "fulfilled" && (r.value as any).success
    ).length;
    const failed = emailResults.length - successful;

    console.log(`Email sending complete. Success: ${successful}, Failed: ${failed}`);

    return new Response(
      JSON.stringify({
        success: true,
        sent: successful,
        failed,
        total: recipients.length,
      }),
      {
        status: 200,
        headers: { "Content-Type": "application/json", ...corsHeaders },
      }
    );
  } catch (error: any) {
    console.error("Error in send-meeting-notes function:", error);
    await reportError(error);
    return new Response(
      JSON.stringify({ error: error.message }),
      {
        status: 500,
        headers: { "Content-Type": "application/json", ...corsHeaders },
      }
    );
  }
};

serve(handler);
