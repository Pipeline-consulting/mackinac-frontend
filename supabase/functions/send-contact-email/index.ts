import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import { Resend } from "npm:resend@4.0.0";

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
    const userEmailResponse = await resend.emails.send({
      from: "Mackinaw Center <onboarding@resend.dev>",
      to: [email],
      subject: "We Received Your Message",
      html: `
        <!DOCTYPE html>
        <html>
          <head>
            <style>
              body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', 'Roboto', sans-serif; background-color: #f4f4f4; margin: 0; padding: 0; }
              .container { max-width: 600px; margin: 40px auto; background-color: #ffffff; border-radius: 8px; overflow: hidden; box-shadow: 0 2px 8px rgba(0,0,0,0.1); }
              .header { background: linear-gradient(135deg, #667eea 0%, #764ba2 100%); padding: 40px 20px; text-align: center; }
              .header h1 { color: #ffffff; margin: 0; font-size: 28px; }
              .content { padding: 40px 30px; }
              .content h2 { color: #333; font-size: 24px; margin-top: 0; }
              .content p { color: #666; line-height: 1.6; font-size: 16px; }
              .message-box { background-color: #f8f9fa; border-left: 4px solid #667eea; padding: 20px; margin: 20px 0; }
              .footer { background-color: #f8f8f8; padding: 20px 30px; text-align: center; color: #999; font-size: 14px; }
            </style>
          </head>
          <body>
            <div class="container">
              <div class="header">
                <h1>Thank You for Contacting Us!</h1>
              </div>
              <div class="content">
                <h2>Hi ${name}!</h2>
                <p>We've received your message and will get back to you as soon as possible.</p>
                <div class="message-box">
                  <strong>Your Message:</strong><br><br>
                  ${message.replace(/\n/g, '<br>')}
                </div>
                <p>Our team typically responds within 24-48 hours.</p>
              </div>
              <div class="footer">
                <p>&copy; ${new Date().getFullYear()} Mackinaw Center. All rights reserved.</p>
              </div>
            </div>
          </body>
        </html>
      `,
    });

    // Send notification to admin
    const adminEmailResponse = await resend.emails.send({
      from: "Mackinaw Center <onboarding@resend.dev>",
      to: ["support@mackinawcenter.com"], // Change to your admin email
      subject: `New Contact Form: ${subject}`,
      html: `
        <!DOCTYPE html>
        <html>
          <head>
            <style>
              body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', 'Roboto', sans-serif; background-color: #f4f4f4; margin: 0; padding: 0; }
              .container { max-width: 600px; margin: 40px auto; background-color: #ffffff; border-radius: 8px; overflow: hidden; box-shadow: 0 2px 8px rgba(0,0,0,0.1); }
              .header { background-color: #333; padding: 30px 20px; text-align: center; }
              .header h1 { color: #ffffff; margin: 0; font-size: 24px; }
              .content { padding: 30px; }
              .field { margin-bottom: 20px; }
              .field-label { font-weight: 600; color: #333; margin-bottom: 5px; }
              .field-value { color: #666; }
              .message-box { background-color: #f8f9fa; padding: 20px; margin: 20px 0; border-radius: 4px; }
            </style>
          </head>
          <body>
            <div class="container">
              <div class="header">
                <h1>New Contact Form Submission</h1>
              </div>
              <div class="content">
                <div class="field">
                  <div class="field-label">From:</div>
                  <div class="field-value">${name} (${email})</div>
                </div>
                <div class="field">
                  <div class="field-label">Subject:</div>
                  <div class="field-value">${subject}</div>
                </div>
                <div class="field">
                  <div class="field-label">Message:</div>
                  <div class="message-box">${message.replace(/\n/g, '<br>')}</div>
                </div>
              </div>
            </div>
          </body>
        </html>
      `,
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
