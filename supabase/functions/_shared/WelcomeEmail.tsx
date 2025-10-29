import * as React from 'npm:react@18.3.1';

export interface WelcomeEmailProps {
  name: string;
  email: string;
}

export const WelcomeEmail = ({ name, email }: WelcomeEmailProps) => {
  return React.createElement('html', null,
    React.createElement('head', null),
    React.createElement('body', { style: { fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", "Roboto", sans-serif', backgroundColor: '#f4f4f4', margin: '0', padding: '0' } },
      React.createElement('div', { style: { maxWidth: '600px', margin: '40px auto', backgroundColor: '#ffffff', borderRadius: '8px', overflow: 'hidden', boxShadow: '0 2px 8px rgba(0,0,0,0.1)' } },
        React.createElement('div', { style: { backgroundColor: '#f8f8f8', padding: '40px 20px', textAlign: 'center', borderBottom: '1px solid #e0e0e0' } },
          React.createElement('img', { src: 'https://jcfjsvbdugtabrvrbvgk.supabase.co/storage/v1/object/public/lovable-uploads/Mackinac-Center.png', alt: 'Mackinaw Center', style: { maxWidth: '200px', height: 'auto', display: 'block', margin: '0 auto' } })
        ),
        React.createElement('div', { style: { padding: '40px 30px' } },
          React.createElement('h2', { style: { color: '#333', fontSize: '24px', marginTop: '0' } }, `Hi ${name}!`),
          React.createElement('p', { style: { color: '#666', lineHeight: '1.6', fontSize: '16px' } }, "Thank you for joining the Mackinaw Center Regulatory Compliance Platform. We're excited to have you on board!"),
          React.createElement('p', { style: { color: '#666', lineHeight: '1.6', fontSize: '16px' } }, 'Our platform helps you track Michigan state regulations with AI assistance, making compliance easier than ever.'),
          React.createElement('a', { href: '#', style: { display: 'inline-block', backgroundColor: '#006C85', color: '#ffffff', textDecoration: 'none', padding: '14px 32px', borderRadius: '6px', margin: '20px 0', fontWeight: '600' } }, 'Get Started'),
          React.createElement('p', { style: { color: '#666', lineHeight: '1.6', fontSize: '16px' } }, 'If you have any questions, feel free to reach out to our support team.')
        ),
        React.createElement('div', { style: { backgroundColor: '#f8f8f8', padding: '20px 30px', textAlign: 'center', color: '#999', fontSize: '14px' } },
          React.createElement('p', null, `© ${new Date().getFullYear()} Mackinaw Center. All rights reserved.`)
        )
      )
    )
  );
};
