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
      // For password reset, generate a recovery link directly
      // If the email doesn't exist, generateLink will handle it gracefully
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

      // Extract access token from the action link
      const actionLink = resetData.properties.action_link;
      console.log("Action link received:", actionLink);
      
      let accessToken: string | undefined;
      
      // The action link might be in different formats
      // Try to extract from hash fragment first
      if (actionLink.includes('#')) {
        const hashPart = actionLink.split('#')[1];
        if (hashPart) {
          const params = hashPart.split('&');
          const tokenParam = params.find(p => p.startsWith('access_token='));
          accessToken = tokenParam?.replace('access_token=', '');
        }
      }
      
      // If not found in hash, try URL parameters
      if (!accessToken && actionLink.includes('?')) {
        const queryPart = actionLink.split('?')[1];
        if (queryPart) {
          const params = queryPart.split('&');
          const tokenParam = params.find(p => p.startsWith('access_token=') || p.startsWith('token='));
          accessToken = tokenParam?.replace('access_token=', '').replace('token=', '');
        }
      }

      // If still not found, maybe the entire response structure is different
      if (!accessToken) {
        console.error("Failed to extract access token. Full data:", JSON.stringify(resetData, null, 2));
        
        // Try to use token_hash or other available tokens
        if (resetData.properties.hashed_token) {
          accessToken = resetData.properties.hashed_token;
        } else if (resetData.properties.verification_token) {
          accessToken = resetData.properties.verification_token;
        }
      }

      if (!accessToken) {
        console.error("No valid token found in reset data");
        return new Response(
          JSON.stringify({ error: "Failed to generate reset token" }),
          { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }

      console.log("Access token extracted successfully");

      response = {
        success: true,
        type: "password_reset",
        access_token: accessToken,
      };

    } else if (type === "invite") {
      // For invites, try to generate a magic link
      // This will work for existing users
      const { data: sessionData, error: sessionError } = await supabaseAdmin.auth.admin.generateLink({
        type: 'magiclink',
        email: email,
      });

      if (sessionError) {
        // User doesn't exist yet, they need to complete signup
        response = {
          success: true,
          type: "invite",
          new_user: true,
          email: email,
        };
      } else if (sessionData?.properties?.action_link) {
        // Existing user, extract session token
        const actionLink = sessionData.properties.action_link;
        console.log("Invite action link:", actionLink);
        
        let accessToken: string | undefined;
        
        if (actionLink.includes('#')) {
          const hashPart = actionLink.split('#')[1];
          if (hashPart) {
            const params = hashPart.split('&');
            const tokenParam = params.find(p => p.startsWith('access_token='));
            accessToken = tokenParam?.replace('access_token=', '');
          }
        }
        
        if (!accessToken && actionLink.includes('?')) {
          const queryPart = actionLink.split('?')[1];
          if (queryPart) {
            const params = queryPart.split('&');
            const tokenParam = params.find(p => p.startsWith('access_token=') || p.startsWith('token='));
            accessToken = tokenParam?.replace('access_token=', '').replace('token=', '');
          }
        }

        if (accessToken) {
          response = {
            success: true,
            type: "invite",
            access_token: accessToken,
          };
        } else {
          // Fallback to new user flow if token extraction fails
          console.log("Failed to extract token from invite link, treating as new user");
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
    return new Response(
      JSON.stringify({ error: error.message }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
};

serve(handler);
