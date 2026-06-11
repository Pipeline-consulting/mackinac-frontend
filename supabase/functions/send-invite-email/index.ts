import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import { Resend } from "npm:resend@2.0.0";
import { renderToString } from "npm:react-dom@18.3.1/server";
import React from "npm:react@18.3.1";
import { InviteEmail } from "../_shared/InviteEmail.tsx";
import { initSentry, reportError } from "../_shared/sentry.ts";

initSentry("mackinac");

const resend = new Resend(Deno.env.get("RESEND_API_KEY"));

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

interface InviteEmailRequest {
  email: string;
  name: string;
  inviteLink: string;
}

const handler = async (req: Request): Promise<Response> => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const { email, name, inviteLink }: InviteEmailRequest = await req.json();

    console.log(`Sending invite email to: ${email}`);

    const html = renderToString(
      React.createElement(InviteEmail, { name, email, inviteLink })
    );

    const emailResponse = await resend.emails.send({
      from: "Mackinac Center <noreply@research.mackinac.org>",
      to: [email],
      subject: "You've Been Invited to Mackinac Center Research",
      html,
    });

    console.log("Invite email sent successfully:", emailResponse);

    return new Response(JSON.stringify(emailResponse), {
      status: 200,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (error: any) {
    console.error("Error sending invite email:", error);
    await reportError(error);
    return new Response(
      JSON.stringify({ error: error.message }),
      {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      }
    );
  }
};

serve(handler);
