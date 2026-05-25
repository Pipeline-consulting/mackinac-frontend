import * as React from 'npm:react@18.3.1';

export interface PasswordResetEmailProps {
  email: string;
  resetLink: string;
}

export const PasswordResetEmail = ({ resetLink }: PasswordResetEmailProps) => {
  return React.createElement('html', null,
    React.createElement('head', null),
    React.createElement('body', { style: { fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", "Roboto", sans-serif', backgroundColor: '#f4f4f4', margin: '0', padding: '0' } },
      React.createElement('div', { style: { maxWidth: '600px', margin: '40px auto', backgroundColor: '#ffffff', borderRadius: '8px', overflow: 'hidden', boxShadow: '0 2px 8px rgba(0,0,0,0.1)' } },
        React.createElement('div', { style: { backgroundColor: '#f8f8f8', padding: '40px 20px', textAlign: 'center', borderBottom: '1px solid #e0e0e0' } },
          React.createElement('img', { src: 'https://jcfjsvbdugtabrvrbvgk.supabase.co/storage/v1/object/public/lovable-uploads/Mackinac-Center.png', alt: 'Mackinac Center', style: { maxWidth: '200px', height: 'auto', display: 'block', margin: '0 auto' } })
        ),
        React.createElement('div', { style: { padding: '40px 30px' } },
          React.createElement('h2', { style: { color: '#333', fontSize: '24px', marginTop: '0' } }, 'Reset Your Password'),
          React.createElement('p', { style: { color: '#666', lineHeight: '1.6', fontSize: '16px' } }, 'We received a request to reset your password for your Mackinac Center account.'),
          React.createElement('p', { style: { color: '#666', lineHeight: '1.6', fontSize: '16px' } }, 'Click the button below to create a new password:'),
          React.createElement('a', { href: resetLink, style: { display: 'inline-block', backgroundColor: '#006C85', color: '#ffffff', textDecoration: 'none', padding: '14px 32px', borderRadius: '6px', margin: '20px 0', fontWeight: '600' } }, 'Reset Password'),
          React.createElement('div', { style: { backgroundColor: '#fff3cd', borderLeft: '4px solid #ffc107', padding: '12px', margin: '20px 0', color: '#856404' } },
            React.createElement('strong', null, 'Security Notice:'),
            ' This link will expire in 1 hour for your security.'
          ),
          React.createElement('p', { style: { color: '#666', lineHeight: '1.6', fontSize: '16px' } }, 'If you didn\'t request a password reset, you can safely ignore this email. Your password will remain unchanged.')
        ),
        React.createElement('div', { style: { backgroundColor: '#f8f8f8', padding: '20px 30px', textAlign: 'center', color: '#999', fontSize: '14px' } },
          React.createElement('p', null, `© ${new Date().getFullYear()} Mackinac Center. All rights reserved.`)
        )
      )
    )
  );
};
