import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.57.4";
import { Resend } from "npm:resend@4.0.0";
import { renderToString } from "npm:react-dom@18.3.1/server";
import React from "npm:react@18.3.1";
import { PasswordResetEmail } from "../_shared/PasswordResetEmail.tsx";

const resend = new Resend(Deno.env.get("RESEND_API_KEY"));

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

interface PasswordResetRequest {
  email: string;
}

const handler = async (req: Request): Promise<Response> => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const { email }: PasswordResetRequest = await req.json();

    console.log(`Generating password reset link for: ${email}`);

    // Create Supabase admin client to generate reset link
    const supabaseAdmin = createClient(
      Deno.env.get("SUPABASE_URL") ?? "",
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "",
      {
        auth: {
          autoRefreshToken: false,
          persistSession: false,
        },
      }
    );

    // Generate password reset link using Supabase Admin API
    const { data, error: linkError } = await supabaseAdmin.auth.admin.generateLink({
      type: 'recovery',
      email: email,
      options: {
        redirectTo: `${req.headers.get('origin') || 'https://jcfjsvbdugtabrvrbvgk.supabase.co'}/reset-password`,
      },
    });

    if (linkError) {
      console.error("Error generating reset link:", linkError);
      // For security: Don't reveal if email exists or not
      // Return success even if email doesn't exist to prevent email enumeration
      console.log('Email not found or error, but returning success for security');
      return new Response(JSON.stringify({ success: true }), {
        status: 200,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    if (!data?.properties?.action_link) {
      console.log('No action link generated, but returning success for security');
      return new Response(JSON.stringify({ success: true }), {
        status: 200,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const resetLink = data.properties.action_link;
    console.log(`Reset link generated successfully for: ${email}`);

    // Only attempt to send email if we have a valid reset link
    try {
      const html = renderToString(
        React.createElement(PasswordResetEmail, { email, resetLink })
      );

      const emailResponse = await resend.emails.send({
        from: "Mackinac Center <noreply@research.mackinac.org>",
        to: [email],
        subject: "Reset Your Password",
        html,
      });

      console.log("Password reset email sent successfully:", emailResponse);

      return new Response(JSON.stringify({ success: true }), {
        status: 200,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    } catch (emailError: any) {
      console.error("Error sending email via Resend:", emailError);
      // Don't expose the actual error to the user for security reasons
      // Return success to maintain security (don't reveal if email exists)
      return new Response(JSON.stringify({ success: true }), {
        status: 200,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }
  } catch (error: any) {
    console.error("Error in password reset flow:", error);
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
