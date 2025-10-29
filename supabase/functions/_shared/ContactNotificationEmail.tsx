import * as React from 'npm:react@18.3.1';

export interface ContactNotificationEmailProps {
  name: string;
  email: string;
  subject: string;
  message: string;
}

export const ContactNotificationEmail = ({ name, email, subject, message }: ContactNotificationEmailProps) => {
  return React.createElement('html', null,
    React.createElement('head', null),
    React.createElement('body', { style: { fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", "Roboto", sans-serif', backgroundColor: '#f4f4f4', margin: '0', padding: '0' } },
      React.createElement('div', { style: { maxWidth: '600px', margin: '40px auto', backgroundColor: '#ffffff', borderRadius: '8px', overflow: 'hidden', boxShadow: '0 2px 8px rgba(0,0,0,0.1)' } },
        React.createElement('div', { style: { backgroundColor: '#f8f8f8', padding: '40px 20px', textAlign: 'center', borderBottom: '1px solid #e0e0e0' } },
          React.createElement('img', { src: 'https://jcfjsvbdugtabrvrbvgk.supabase.co/storage/v1/object/public/lovable-uploads/logo.svg', alt: 'Mackinac Center', style: { maxWidth: '200px', height: 'auto', display: 'block', margin: '0 auto' } })
        ),
        React.createElement('div', { style: { padding: '30px' } },
          React.createElement('h2', { style: { color: '#333', fontSize: '20px', marginTop: '0' } }, 'Contact Details'),
          React.createElement('div', { style: { backgroundColor: '#f8f9fa', border: '1px solid #dee2e6', borderRadius: '4px', padding: '15px', margin: '15px 0' } },
            React.createElement('p', { style: { color: '#666', lineHeight: '1.6', fontSize: '16px', margin: '10px 0' } },
              React.createElement('span', { style: { fontWeight: '600', color: '#495057', display: 'inline-block', width: '80px' } }, 'Name:'),
              ` ${name}`
            ),
            React.createElement('p', { style: { color: '#666', lineHeight: '1.6', fontSize: '16px', margin: '10px 0' } },
              React.createElement('span', { style: { fontWeight: '600', color: '#495057', display: 'inline-block', width: '80px' } }, 'Email:'),
              ` ${email}`
            ),
            React.createElement('p', { style: { color: '#666', lineHeight: '1.6', fontSize: '16px', margin: '10px 0' } },
              React.createElement('span', { style: { fontWeight: '600', color: '#495057', display: 'inline-block', width: '80px' } }, 'Subject:'),
              ` ${subject}`
            )
          ),
          React.createElement('h2', { style: { color: '#333', fontSize: '20px', marginTop: '0' } }, 'Message'),
          React.createElement('div', { style: { backgroundColor: '#fff3cd', borderLeft: '4px solid #ffc107', padding: '15px', margin: '20px 0' } },
            React.createElement('p', { style: { whiteSpace: 'pre-wrap', margin: 0, color: '#666', lineHeight: '1.6', fontSize: '16px' } }, message)
          ),
          React.createElement('p', { style: { fontSize: '14px', color: '#999', marginTop: '30px' } },
            'This is an automated notification from your contact form.'
          )
        ),
        React.createElement('div', { style: { backgroundColor: '#f8f8f8', padding: '20px 30px', textAlign: 'center', color: '#999', fontSize: '14px' } },
          React.createElement('p', null, `© ${new Date().getFullYear()} Mackinac Center. All rights reserved.`)
        )
      )
    )
  );
};
