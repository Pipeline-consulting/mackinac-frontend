import * as React from 'npm:react@18.3.1';

export interface ContactConfirmationEmailProps {
  name: string;
  email: string;
}

export const ContactConfirmationEmail = ({ name }: ContactConfirmationEmailProps) => {
  return React.createElement('html', null,
    React.createElement('head', null,
      React.createElement('style', null, `
        body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', 'Roboto', sans-serif; background-color: #f4f4f4; margin: 0; padding: 0; }
        .container { max-width: 600px; margin: 40px auto; background-color: #ffffff; border-radius: 8px; overflow: hidden; box-shadow: 0 2px 8px rgba(0,0,0,0.1); }
        .header { background-color: #f8f8f8; padding: 40px 20px; text-align: center; border-bottom: 1px solid #e0e0e0; }
        .header img { max-width: 200px; height: auto; }
        .content { padding: 40px 30px; }
        .content h2 { color: #333; font-size: 24px; margin-top: 0; }
        .content p { color: #666; line-height: 1.6; font-size: 16px; }
        .checkmark { background-color: #28a745; color: white; width: 50px; height: 50px; border-radius: 50%; display: flex; align-items: center; justify-content: center; margin: 20px auto; font-size: 30px; }
        .footer { background-color: #f8f8f8; padding: 20px 30px; text-align: center; color: #999; font-size: 14px; }
      `)
    ),
    React.createElement('body', null,
      React.createElement('div', { className: 'container' },
        React.createElement('div', { className: 'header' },
          React.createElement('img', { src: 'https://jcfjsvbdugtabrvrbvgk.supabase.co/storage/v1/object/public/lovable-uploads/Mackinac-Center.png', alt: 'Mackinaw Center' })
        ),
        React.createElement('div', { className: 'content' },
          React.createElement('div', { className: 'checkmark' }, '✓'),
          React.createElement('h2', null, `Thank you, ${name}!`),
          React.createElement('p', null, 'We have received your message and will get back to you as soon as possible.'),
          React.createElement('p', null, 'Our team typically responds within 1-2 business days.'),
          React.createElement('p', null, 'If your inquiry is urgent, please call us directly at (989) 631-0900.')
        ),
        React.createElement('div', { className: 'footer' },
          React.createElement('p', null, `© ${new Date().getFullYear()} Mackinaw Center. All rights reserved.`)
        )
      )
    )
  );
};
