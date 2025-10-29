export interface PasswordResetEmailProps {
  email: string;
  resetLink: string;
}

export const PasswordResetEmail = ({ resetLink }: PasswordResetEmailProps) => {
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
          .button { display: inline-block; background-color: #667eea; color: #ffffff; text-decoration: none; padding: 14px 32px; border-radius: 6px; margin: 20px 0; font-weight: 600; }
          .warning { background-color: #fff3cd; border-left: 4px solid #ffc107; padding: 12px; margin: 20px 0; color: #856404; }
          .footer { background-color: #f8f8f8; padding: 20px 30px; text-align: center; color: #999; font-size: 14px; }
        `}</style>
      </head>
      <body>
        <div className="container">
          <div className="header">
            <img src="https://jcfjsvbdugtabrvrbvgk.supabase.co/storage/v1/object/public/lovable-uploads/Mackinac-Center.png" alt="Mackinaw Center" />
          </div>
          <div className="content">
            <h2>Reset Your Password</h2>
            <p>We received a request to reset your password for your Mackinaw Center account.</p>
            <p>Click the button below to create a new password:</p>
            <a href={resetLink} className="button">Reset Password</a>
            <div className="warning">
              <strong>Security Notice:</strong> This link will expire in 1 hour for your security.
            </div>
            <p>If you didn't request a password reset, you can safely ignore this email. Your password will remain unchanged.</p>
          </div>
          <div className="footer">
            <p>&copy; {new Date().getFullYear()} Mackinaw Center. All rights reserved.</p>
          </div>
        </div>
      </body>
    </html>
  );
};
