import React from "npm:react@18.3.1";

export interface ReminderEmailProps {
  name: string;
  email: string;
  inviteLink: string;
}

export const ReminderEmail = ({ name, email, inviteLink }: ReminderEmailProps): JSX.Element => {
  return React.createElement('html', null,
    React.createElement('head', null),
    React.createElement('body', { style: { fontFamily: 'Arial, sans-serif', lineHeight: '1.6', color: '#333', margin: '0', padding: '0', backgroundColor: '#f4f4f4' } },
      React.createElement('div', { style: { maxWidth: '600px', margin: '20px auto', background: 'white', borderRadius: '8px', overflow: 'hidden', boxShadow: '0 2px 4px rgba(0,0,0,0.1)' } },
        React.createElement('div', { style: { backgroundColor: '#f8f8f8', padding: '30px 20px', textAlign: 'center', borderBottom: '1px solid #e0e0e0' } },
          React.createElement('img', { src: 'https://jcfjsvbdugtabrvrbvgk.supabase.co/storage/v1/object/public/lovable-uploads/Mackinac-Center.png', alt: 'Mackinac Center', style: { maxWidth: '200px', height: 'auto', display: 'block', margin: '0 auto' } })
        ),
        React.createElement('div', { style: { padding: '40px 30px' } },
          React.createElement('h1', { style: { color: '#333', marginTop: 0 } }, "Friendly Reminder"),
          React.createElement('p', null, `Hi ${name},`),
          React.createElement('p', null, "We noticed you haven't completed your account setup yet. Your invitation to join the Mackinac Center Research platform is still waiting for you!"),
          React.createElement('p', null, "Click the button below to set up your account with a password and complete your profile."),
          React.createElement('div', { style: { textAlign: 'center' } },
            React.createElement('a', { href: inviteLink, style: { display: 'inline-block', padding: '14px 32px', backgroundColor: '#006C85', color: 'white', textDecoration: 'none', borderRadius: '5px', margin: '20px 0', fontWeight: 'bold' } }, 'Complete Setup')
          ),
          React.createElement('p', { style: { fontSize: '14px', color: '#666', marginTop: '30px' } },
            "If you've already completed your setup, you can safely ignore this email."
          ),
          React.createElement('p', { style: { fontSize: '14px', color: '#666' } },
            "If the button doesn't work, copy and paste this link into your browser:",
            React.createElement('br', null),
            React.createElement('a', { href: inviteLink, style: { color: '#0066cc', wordBreak: 'break-all' } }, inviteLink)
          )
        ),
        React.createElement('div', { style: { backgroundColor: '#f8f8f8', padding: '20px', textAlign: 'center', fontSize: '12px', color: '#666', borderTop: '1px solid #e0e0e0' } },
          React.createElement('p', null, '© 2024 Mackinac Center. All rights reserved.')
        )
      )
    )
  );
};
