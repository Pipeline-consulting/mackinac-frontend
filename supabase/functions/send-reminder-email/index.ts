import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import { Resend } from "npm:resend@2.0.0";
import React from "npm:react@18.3.1";
import { renderToStaticMarkup } from "npm:react-dom@18.3.1/server";
import { ReminderEmail } from "../_shared/ReminderEmail.tsx";
import { initSentry, reportError } from "../_shared/sentry.ts";

initSentry("mackinac");

const resend = new Resend(Deno.env.get("RESEND_API_KEY"));

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

interface ReminderEmailRequest {
  name: string;
  email: string;
  inviteLink: string;
}

const handler = async (req: Request): Promise<Response> => {
  // Handle CORS preflight requests
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const { name, email, inviteLink }: ReminderEmailRequest = await req.json();

    console.log(`Sending reminder email to ${email} for ${name}`);

    // Render the React email component to HTML
    const emailHtml = renderToStaticMarkup(
      React.createElement(ReminderEmail, { name, email, inviteLink })
    );

    const emailResponse = await resend.emails.send({
      from: "Mackinac Center <noreply@updates.mackinac.org>",
      to: [email],
      subject: "Reminder: Complete your Mackinac Center account setup",
      html: emailHtml,
    });

    console.log("Reminder email sent successfully:", emailResponse);

    return new Response(JSON.stringify(emailResponse), {
      status: 200,
      headers: {
        "Content-Type": "application/json",
        ...corsHeaders,
      },
    });
  } catch (error: any) {
    console.error("Error in send-reminder-email function:", error);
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
