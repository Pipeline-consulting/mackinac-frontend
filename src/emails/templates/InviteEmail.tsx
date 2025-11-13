import React from 'react';

export interface InviteEmailProps {
  name: string;
  email: string;
  inviteLink: string;
}

export const InviteEmail = ({ name, email, inviteLink }: InviteEmailProps) => {
  return (
    <html>
      <head />
      <body style={{ fontFamily: 'Arial, sans-serif', lineHeight: '1.6', color: '#333', margin: '0', padding: '0', backgroundColor: '#f4f4f4' }}>
        <div style={{ maxWidth: '600px', margin: '20px auto', background: 'white', borderRadius: '8px', overflow: 'hidden', boxShadow: '0 2px 4px rgba(0,0,0,0.1)' }}>
        <div style={{ backgroundColor: '#f8f8f8', padding: '30px 20px', textAlign: 'center', borderBottom: '1px solid #e0e0e0' }}>
          <img src="https://jcfjsvbdugtabrvrbvgk.supabase.co/storage/v1/object/public/lovable-uploads/Mackinac-Center.png" alt="Mackinac Center" style={{ maxWidth: '200px', height: 'auto', display: 'block', margin: '0 auto' }} />
        </div>
          <div style={{ padding: '40px 30px' }}>
            <h1 style={{ color: '#333', marginTop: 0 }}>You've Been Invited!</h1>
            <p>Hi {name},</p>
            <p>You've been invited to join the Mackinac Center Research platform. Click the button below to set up your account with a password and complete your profile.</p>
            <div style={{ textAlign: 'center' }}>
              <a href={inviteLink} style={{ display: 'inline-block', padding: '14px 32px', backgroundColor: '#006C85', color: 'white', textDecoration: 'none', borderRadius: '5px', margin: '20px 0', fontWeight: 'bold' }}>Setup Account</a>
            </div>
            <p style={{ fontSize: '14px', color: '#666', marginTop: '30px' }}>
              If you didn't expect this invitation, you can safely ignore this email.
            </p>
            <p style={{ fontSize: '14px', color: '#666' }}>
              If the button doesn't work, copy and paste this link into your browser:<br />
              <a href={inviteLink} style={{ color: '#0066cc', wordBreak: 'break-all' }}>{inviteLink}</a>
            </p>
          </div>
          <div style={{ backgroundColor: '#f8f8f8', padding: '20px', textAlign: 'center', fontSize: '12px', color: '#666', borderTop: '1px solid #e0e0e0' }}>
            <p>&copy; 2024 Mackinac Center. All rights reserved.</p>
          </div>
        </div>
      </body>
    </html>
  );
};
