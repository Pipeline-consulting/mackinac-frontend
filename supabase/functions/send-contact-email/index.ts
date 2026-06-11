import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import { Resend } from "npm:resend@2.0.0";
import { renderToString } from "npm:react-dom@18.3.1/server";
import React from "npm:react@18.3.1";
import { ContactConfirmationEmail } from "../_shared/ContactConfirmationEmail.tsx";
import { ContactNotificationEmail } from "../_shared/ContactNotificationEmail.tsx";
import { initSentry, reportError } from "../_shared/sentry.ts";

initSentry("mackinac");

const resend = new Resend(Deno.env.get("RESEND_API_KEY"));

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

interface ContactEmailRequest {
  name: string;
  email: string;
  subject: string;
  message: string;
}

const handler = async (req: Request): Promise<Response> => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const { name, email, subject, message }: ContactEmailRequest = await req.json();

    console.log(`Sending contact form email from: ${email}`);

    // Send confirmation to user
    const userEmailHtml = renderToString(
      React.createElement(ContactConfirmationEmail, { name, email })
    );

    const userEmailResponse = await resend.emails.send({
      from: "Mackinac Center <noreply@research.mackinac.org>",
      to: [email],
      subject: "We Received Your Message",
      html: userEmailHtml,
    });

    // Send notification to admin
    const adminEmailHtml = renderToString(
      React.createElement(ContactNotificationEmail, { name, email, subject, message })
    );

    const adminEmailResponse = await resend.emails.send({
      from: "Mackinac Center <noreply@research.mackinac.org>",
      to: ["support@research.mackinac.org"],
      subject: `New Contact Form: ${subject}`,
      html: adminEmailHtml,
    });

    console.log("Contact emails sent successfully");

    return new Response(JSON.stringify({ 
      userEmail: userEmailResponse,
      adminEmail: adminEmailResponse 
    }), {
      status: 200,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (error: any) {
    console.error("Error sending contact emails:", error);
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
