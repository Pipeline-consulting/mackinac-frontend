import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.39.3";
import { initSentry, reportError } from "../_shared/sentry.ts";

initSentry("mackinac");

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
        JSON.stringify({ success: false, error: "The code you entered is incorrect. Please try again." }),
        { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // Check if code has expired
    const now = new Date();
    const expiresAt = new Date(otpRecord.expires_at);
    
    if (now > expiresAt) {
      console.error("OTP expired:", { now, expiresAt });
      return new Response(
        JSON.stringify({ success: false, error: "This code has expired. Please request a new one." }),
        { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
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
      // For password reset, generate a recovery link
      const { data: resetData, error: resetError } = await supabaseAdmin.auth.admin.generateLink({
        type: 'recovery',
        email: email,
      });

      if (resetError || !resetData?.properties?.action_link) {
        console.error("Error generating reset link:", resetError);
        return new Response(
          JSON.stringify({ error: "Unable to generate reset session. Please check the email address." }),
          { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }

      // Extract the verification token from the action link
      const actionLink = resetData.properties.action_link;
      console.log("Action link received:", actionLink);
      
      const verifyUrl = new URL(actionLink);
      const token = verifyUrl.searchParams.get('token');
      const tokenType = verifyUrl.searchParams.get('type');

      if (!token) {
        console.error("No token found in action link");
        return new Response(
          JSON.stringify({ error: "Failed to extract verification token" }),
          { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }

      console.log("Token extracted, verifying OTP...");

      // Use verifyOtp to exchange the token for a real session with JWTs
      const { data: sessionData, error: verifyError } = await supabaseAdmin.auth.verifyOtp({
        token_hash: token,
        type: 'recovery',
      });

      if (verifyError || !sessionData.session) {
        console.error("Error verifying OTP token:", verifyError);
        return new Response(
          JSON.stringify({ error: "Failed to create session from verification token" }),
          { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }

      console.log("Session created successfully with JWT tokens");

      response = {
        success: true,
        type: "password_reset",
        access_token: sessionData.session.access_token,
        refresh_token: sessionData.session.refresh_token,
      };

    } else if (type === "invite") {
      // For invites, generate a magic link and verify it to get session tokens
      const { data: linkData, error: linkError } = await supabaseAdmin.auth.admin.generateLink({
        type: 'magiclink',
        email: email,
      });

      if (linkError) {
        console.error("Error generating magic link:", linkError);
        // User doesn't exist yet, they need to complete signup
        response = {
          success: true,
          type: "invite",
          new_user: true,
          email: email,
        };
      } else if (linkData?.properties?.action_link) {
        // Extract the token from the magic link
        const actionLink = linkData.properties.action_link;
        console.log("Invite action link:", actionLink);
        
        const verifyUrl = new URL(actionLink);
        const token = verifyUrl.searchParams.get('token');
        
        if (token) {
          // Verify the magic link token to get a real session
          const { data: sessionData, error: verifyError } = await supabaseAdmin.auth.verifyOtp({
            token_hash: token,
            type: 'magiclink',
          });

          if (verifyError || !sessionData.session) {
            console.error("Error verifying magic link token:", verifyError);
            // Fall back to new user flow
            response = {
              success: true,
              type: "invite",
              new_user: true,
              email: email,
            };
          } else {
            console.log("Session created successfully for invite");
            response = {
              success: true,
              type: "invite",
              access_token: sessionData.session.access_token,
              refresh_token: sessionData.session.refresh_token,
            };
          }
        } else {
          console.log("No token found in magic link, treating as new user");
          response = {
            success: true,
            type: "invite",
            new_user: true,
            email: email,
          };
        }
      } else {
        // New user path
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
    await reportError(error);
    return new Response(
      JSON.stringify({ error: error.message }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
};

serve(handler);
