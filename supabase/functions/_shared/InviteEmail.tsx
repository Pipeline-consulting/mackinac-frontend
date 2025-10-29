import React from "npm:react@18.3.1";

export interface InviteEmailProps {
  name: string;
  email: string;
  inviteLink: string;
}

export const InviteEmail = ({ name, email, inviteLink }: InviteEmailProps): JSX.Element => {
  return (
    <html>
      <head>
        <style>{`
          body { font-family: Arial, sans-serif; line-height: 1.6; color: #333; margin: 0; padding: 0; background-color: #f4f4f4; }
          .container { max-width: 600px; margin: 20px auto; background: white; border-radius: 8px; overflow: hidden; box-shadow: 0 2px 4px rgba(0,0,0,0.1); }
          .header { background-color: #f8f8f8; padding: 30px 20px; text-align: center; border-bottom: 1px solid #e0e0e0; }
          .header img { max-width: 200px; height: auto; }
          .content { padding: 40px 30px; }
          .button { display: inline-block; padding: 14px 32px; background-color: #0066cc; color: white; text-decoration: none; border-radius: 5px; margin: 20px 0; font-weight: bold; }
          .footer { background-color: #f8f8f8; padding: 20px; text-align: center; font-size: 12px; color: #666; border-top: 1px solid #e0e0e0; }
        `}</style>
      </head>
      <body>
        <div className="container">
          <div className="header">
            <img src="https://jcfjsvbdugtabrvrbvgk.supabase.co/storage/v1/object/public/lovable-uploads/Mackinac-Center.png" alt="Mackinaw Center" />
          </div>
          <div className="content">
            <h1 style={{ color: '#333', marginTop: 0 }}>You've Been Invited!</h1>
            <p>Hi {name},</p>
            <p>You've been invited to join the Mackinaw Center Research platform. Click the button below to accept your invitation and set up your account.</p>
            <div style={{ textAlign: 'center' }}>
              <a href={inviteLink} className="button">Accept Invitation</a>
            </div>
            <p style={{ fontSize: '14px', color: '#666', marginTop: '30px' }}>
              If you didn't expect this invitation, you can safely ignore this email.
            </p>
            <p style={{ fontSize: '14px', color: '#666' }}>
              If the button doesn't work, copy and paste this link into your browser:<br />
              <a href={inviteLink} style={{ color: '#0066cc', wordBreak: 'break-all' }}>{inviteLink}</a>
            </p>
          </div>
          <div className="footer">
            <p>&copy; 2024 Mackinaw Center. All rights reserved.</p>
          </div>
        </div>
      </body>
    </html>
  );
};
