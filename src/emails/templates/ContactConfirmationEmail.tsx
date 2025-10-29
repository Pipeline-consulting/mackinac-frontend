export interface ContactConfirmationEmailProps {
  name: string;
  email: string;
}

export const ContactConfirmationEmail = ({ name }: ContactConfirmationEmailProps) => {
  return (
    <html>
      <head>
        <style>{`
          body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', 'Roboto', sans-serif; background-color: #f4f4f4; margin: 0; padding: 0; }
          .container { max-width: 600px; margin: 40px auto; background-color: #ffffff; border-radius: 8px; overflow: hidden; box-shadow: 0 2px 8px rgba(0,0,0,0.1); }
          .header { background-color: #f8f8f8; padding: 40px 20px; text-align: center; border-bottom: 1px solid #e0e0e0; }
          .header img { max-width: 200px; height: auto; }
          .content { padding: 40px 30px; }
          .content h2 { color: #333; font-size: 24px; margin-top: 0; }
          .content p { color: #666; line-height: 1.6; font-size: 16px; }
          .checkmark { background-color: #28a745; color: white; width: 50px; height: 50px; border-radius: 50%; display: flex; align-items: center; justify-content: center; margin: 20px auto; font-size: 30px; }
          .footer { background-color: #f8f8f8; padding: 20px 30px; text-align: center; color: #999; font-size: 14px; }
        `}</style>
      </head>
      <body>
        <div className="container">
          <div className="header">
            <img src="https://jcfjsvbdugtabrvrbvgk.supabase.co/storage/v1/object/public/lovable-uploads/Mackinac-Center.png" alt="Mackinaw Center" />
          </div>
          <div className="content">
            <div className="checkmark">✓</div>
            <h2>Thank you, {name}!</h2>
            <p>We have received your message and will get back to you as soon as possible.</p>
            <p>Our team typically responds within 1-2 business days.</p>
            <p>If your inquiry is urgent, please call us directly at (989) 631-0900.</p>
          </div>
          <div className="footer">
            <p>&copy; {new Date().getFullYear()} Mackinaw Center. All rights reserved.</p>
          </div>
        </div>
      </body>
    </html>
  );
};
