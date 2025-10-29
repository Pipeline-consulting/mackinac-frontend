import * as React from 'npm:react@18.3.1';

export interface ContactNotificationEmailProps {
  name: string;
  email: string;
  subject: string;
  message: string;
}

export const ContactNotificationEmail = ({ name, email, subject, message }: ContactNotificationEmailProps) => {
  return React.createElement('html', null,
    React.createElement('head', null,
      React.createElement('style', null, `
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
      `)
    ),
    React.createElement('body', null,
      React.createElement('div', { className: 'container' },
        React.createElement('div', { className: 'header' },
          React.createElement('h1', null, '🔔 New Contact Form Submission')
        ),
        React.createElement('div', { className: 'content' },
          React.createElement('h2', null, 'Contact Details'),
          React.createElement('div', { className: 'info-box' },
            React.createElement('p', null,
              React.createElement('span', { className: 'info-label' }, 'Name:'),
              ` ${name}`
            ),
            React.createElement('p', null,
              React.createElement('span', { className: 'info-label' }, 'Email:'),
              ` ${email}`
            ),
            React.createElement('p', null,
              React.createElement('span', { className: 'info-label' }, 'Subject:'),
              ` ${subject}`
            )
          ),
          React.createElement('h2', null, 'Message'),
          React.createElement('div', { className: 'message-box' },
            React.createElement('p', { style: { whiteSpace: 'pre-wrap', margin: 0 } }, message)
          ),
          React.createElement('p', { style: { fontSize: '14px', color: '#999', marginTop: '30px' } },
            'This is an automated notification from your contact form.'
          )
        ),
        React.createElement('div', { className: 'footer' },
          React.createElement('p', null, `© ${new Date().getFullYear()} Mackinaw Center. All rights reserved.`)
        )
      )
    )
  );
};
