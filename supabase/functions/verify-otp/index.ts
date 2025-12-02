import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.39.3";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

interface VerifyOTPRequest {
  email: string;
  code: string;
  type: "password_reset" | "invite" | "login";
}

const handler = async (req: Request): Promise<Response> => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const { email, code, type }: VerifyOTPRequest = await req.json();

    if (!email || !code || !type) {
      return new Response(
        JSON.stringify({ error: "Email, code, and type are required" }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // Initialize Supabase client with service role key
    const supabaseAdmin = createClient(
      Deno.env.get("SUPABASE_URL") ?? "",
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? ""
    );

    // Look up the OTP code
    const { data: otpRecord, error: fetchError } = await supabaseAdmin
      .from("otp_codes")
      .select("*")
      .eq("email", email)
      .eq("code", code)
      .eq("type", type)
      .is("used_at", null)
      .single();

    if (fetchError || !otpRecord) {
      console.error("OTP not found or already used:", fetchError);
      return new Response(
        JSON.stringify({ error: "Invalid or expired verification code" }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // Check if code has expired
    const now = new Date();
    const expiresAt = new Date(otpRecord.expires_at);
    
    if (now > expiresAt) {
      console.error("OTP expired:", { now, expiresAt });
      return new Response(
        JSON.stringify({ error: "Verification code has expired" }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // Mark the code as used
    const { error: updateError } = await supabaseAdmin
      .from("otp_codes")
      .update({ used_at: now.toISOString() })
      .eq("id", otpRecord.id);

    if (updateError) {
      console.error("Error marking OTP as used:", updateError);
    }

    // Handle different OTP types
    let response: any = { success: true };

    if (type === "password_reset") {
      // For password reset, generate a temporary session token
      // The user will use this to set their new password
      const { data: userData, error: userError } = await supabaseAdmin.auth.admin.getUserByEmail(email);
      
      if (userError || !userData?.user) {
        return new Response(
          JSON.stringify({ error: "User not found" }),
          { status: 404, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }

      // Generate a password reset token
      const { data: resetData, error: resetError } = await supabaseAdmin.auth.admin.generateLink({
        type: 'recovery',
        email: email,
      });

      if (resetError || !resetData) {
        console.error("Error generating reset link:", resetError);
        return new Response(
          JSON.stringify({ error: "Failed to generate reset token" }),
          { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }

      response = {
        success: true,
        type: "password_reset",
        user_id: userData.user.id,
        access_token: resetData.properties.action_link.split('#')[1].split('&')[0].replace('access_token=', ''),
      };

    } else if (type === "invite") {
      // For invites, check if user exists
      const { data: userData, error: userError } = await supabaseAdmin.auth.admin.getUserByEmail(email);
      
      if (userData?.user) {
        // User exists, generate session
        const { data: sessionData, error: sessionError } = await supabaseAdmin.auth.admin.generateLink({
          type: 'magiclink',
          email: email,
        });

        if (sessionError || !sessionData) {
          return new Response(
            JSON.stringify({ error: "Failed to generate session" }),
            { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
          );
        }

        response = {
          success: true,
          type: "invite",
          user_id: userData.user.id,
          access_token: sessionData.properties.action_link.split('#')[1].split('&')[0].replace('access_token=', ''),
        };
      } else {
        // New user, they'll need to complete signup
        response = {
          success: true,
          type: "invite",
          new_user: true,
          email: email,
        };
      }
    }

    console.log(`OTP verified successfully for ${email} (type: ${type})`);

    return new Response(
      JSON.stringify(response),
      { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );

  } catch (error: any) {
    console.error("Error in verify-otp function:", error);
    return new Response(
      JSON.stringify({ error: error.message }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
};

serve(handler);
