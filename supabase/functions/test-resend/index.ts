import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import { Resend } from "npm:resend@4.0.0";
import { initSentry, reportError } from "../_shared/sentry.ts";

initSentry("mackinac");

const resend = new Resend(Deno.env.get("RESEND_API_KEY"));

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

interface TestEmailRequest {
  email: string;
}

const handler = async (req: Request): Promise<Response> => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const { email }: TestEmailRequest = await req.json();

    console.log(`Sending test email to: ${email}`);

    const emailResponse = await resend.emails.send({
      from: "Mackinaw Center <noreply@research.mackinac.org>",
      to: [email],
      subject: "Resend API Test - Success!",
      html: `
        <!DOCTYPE html>
        <html>
          <head>
            <style>
              body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', 'Roboto', sans-serif; background-color: #f4f4f4; margin: 0; padding: 0; }
              .container { max-width: 600px; margin: 40px auto; background-color: #ffffff; border-radius: 8px; overflow: hidden; box-shadow: 0 2px 8px rgba(0,0,0,0.1); }
              .header { background: linear-gradient(135deg, #10b981 0%, #059669 100%); padding: 40px 20px; text-align: center; }
              .header h1 { color: #ffffff; margin: 0; font-size: 28px; }
              .content { padding: 40px 30px; text-align: center; }
              .content h2 { color: #333; font-size: 24px; margin-top: 0; }
              .content p { color: #666; line-height: 1.6; font-size: 16px; }
              .success-icon { font-size: 64px; margin: 20px 0; }
              .footer { background-color: #f8f8f8; padding: 20px 30px; text-align: center; color: #999; font-size: 14px; }
            </style>
          </head>
          <body>
            <div class="container">
              <div class="header">
                <h1>✓ Resend API Test</h1>
              </div>
              <div class="content">
                <div class="success-icon">✅</div>
                <h2>Success!</h2>
                <p>Your Resend API is configured correctly and working perfectly!</p>
                <p>This is a test email sent at ${new Date().toLocaleString()}</p>
                <p>You're all set to send emails from your Mackinaw Center application.</p>
              </div>
              <div class="footer">
                <p>&copy; ${new Date().getFullYear()} Mackinaw Center. All rights reserved.</p>
              </div>
            </div>
          </body>
        </html>
      `,
    });

    console.log("Test email sent successfully:", emailResponse);

    return new Response(JSON.stringify({ 
      success: true,
      message: "Test email sent successfully!",
      emailResponse 
    }), {
      status: 200,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (error: any) {
    console.error("Error sending test email:", error);
    await reportError(error);
    return new Response(
      JSON.stringify({ 
        success: false,
        error: error.message 
      }),
      {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      }
    );
  }
};

serve(handler);
