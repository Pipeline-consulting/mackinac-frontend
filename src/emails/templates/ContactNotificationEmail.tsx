export interface ContactNotificationEmailProps {
  name: string;
  email: string;
  subject: string;
  message: string;
}

export const ContactNotificationEmail = ({ name, email, subject, message }: ContactNotificationEmailProps) => {
  return (
    <html>
      <head>
        <style>{`
          body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', 'Roboto', sans-serif; background-color: #f4f4f4; margin: 0; padding: 0; }
          .container { max-width: 600px; margin: 40px auto; background-color: #ffffff; border-radius: 8px; overflow: hidden; box-shadow: 0 2px 8px rgba(0,0,0,0.1); }
          .header { background: linear-gradient(135deg, #dc3545 0%, #c82333 100%); padding: 30px 20px; text-align: center; }
          .header h1 { color: #ffffff; margin: 0; font-size: 24px; }
          .content { padding: 30px; }
          .content h2 { color: #333; font-size: 20px; margin-top: 0; }
          .content p { color: #666; line-height: 1.6; font-size: 16px; margin: 10px 0; }
          .info-box { background-color: #f8f9fa; border: 1px solid #dee2e6; border-radius: 4px; padding: 15px; margin: 15px 0; }
          .info-label { font-weight: 600; color: #495057; display: inline-block; width: 80px; }
          .message-box { background-color: #fff3cd; border-left: 4px solid #ffc107; padding: 15px; margin: 20px 0; }
          .footer { background-color: #f8f8f8; padding: 20px 30px; text-align: center; color: #999; font-size: 14px; }
        `}</style>
      </head>
      <body>
        <div className="container">
          <div className="header">
            <h1>🔔 New Contact Form Submission</h1>
          </div>
          <div className="content">
            <h2>Contact Details</h2>
            <div className="info-box">
              <p><span className="info-label">Name:</span> {name}</p>
              <p><span className="info-label">Email:</span> {email}</p>
              <p><span className="info-label">Subject:</span> {subject}</p>
            </div>
            <h2>Message</h2>
            <div className="message-box">
              <p style={{ whiteSpace: 'pre-wrap', margin: 0 }}>{message}</p>
            </div>
            <p style={{ fontSize: '14px', color: '#999', marginTop: '30px' }}>
              This is an automated notification from your contact form.
            </p>
          </div>
          <div className="footer">
            <p>&copy; {new Date().getFullYear()} Mackinaw Center. All rights reserved.</p>
          </div>
        </div>
      </body>
    </html>
  );
};
