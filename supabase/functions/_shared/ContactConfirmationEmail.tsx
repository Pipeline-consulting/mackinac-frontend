import * as React from 'npm:react@18.3.1';

export interface ContactConfirmationEmailProps {
  name: string;
  email: string;
}

export const ContactConfirmationEmail = ({ name }: ContactConfirmationEmailProps) => {
  return React.createElement('html', null,
    React.createElement('head', null),
    React.createElement('body', { style: { fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", "Roboto", sans-serif', backgroundColor: '#f4f4f4', margin: '0', padding: '0' } },
      React.createElement('div', { style: { maxWidth: '600px', margin: '40px auto', backgroundColor: '#ffffff', borderRadius: '8px', overflow: 'hidden', boxShadow: '0 2px 8px rgba(0,0,0,0.1)' } },
        React.createElement('div', { style: { backgroundColor: '#f8f8f8', padding: '40px 20px', textAlign: 'center', borderBottom: '1px solid #e0e0e0' } },
          React.createElement('img', { src: 'https://jcfjsvbdugtabrvrbvgk.supabase.co/storage/v1/object/public/lovable-uploads/Mackinac-Center.png', alt: 'Mackinaw Center', style: { maxWidth: '200px', height: 'auto', display: 'block', margin: '0 auto' } })
        ),
        React.createElement('div', { style: { padding: '40px 30px' } },
          React.createElement('div', { style: { backgroundColor: '#28a745', color: 'white', width: '50px', height: '50px', borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '20px auto', fontSize: '30px' } }, '✓'),
          React.createElement('h2', { style: { color: '#333', fontSize: '24px', marginTop: '0' } }, `Thank you, ${name}!`),
          React.createElement('p', { style: { color: '#666', lineHeight: '1.6', fontSize: '16px' } }, 'We have received your message and will get back to you as soon as possible.'),
          React.createElement('p', { style: { color: '#666', lineHeight: '1.6', fontSize: '16px' } }, 'Our team typically responds within 1-2 business days.'),
          React.createElement('p', { style: { color: '#666', lineHeight: '1.6', fontSize: '16px' } }, 'If your inquiry is urgent, please call us directly at (989) 631-0900.')
        ),
        React.createElement('div', { style: { backgroundColor: '#f8f8f8', padding: '20px 30px', textAlign: 'center', color: '#999', fontSize: '14px' } },
          React.createElement('p', null, `© ${new Date().getFullYear()} Mackinaw Center. All rights reserved.`)
        )
      )
    )
  );
};
