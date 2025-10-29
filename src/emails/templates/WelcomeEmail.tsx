export interface WelcomeEmailProps {
  name: string;
  email: string;
}

export const WelcomeEmail = ({ name, email }: WelcomeEmailProps) => {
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
          .footer { background-color: #f8f8f8; padding: 20px 30px; text-align: center; color: #999; font-size: 14px; }
        `}</style>
      </head>
      <body>
        <div className="container">
          <div className="header">
            <img src="https://jcfjsvbdugtabrvrbvgk.supabase.co/storage/v1/object/public/lovable-uploads/Mackinac-Center.png" alt="Mackinaw Center" />
          </div>
          <div className="content">
            <h2>Hi {name}!</h2>
            <p>Thank you for joining the Mackinaw Center Regulatory Compliance Platform. We're excited to have you on board!</p>
            <p>Our platform helps you track Michigan state regulations with AI assistance, making compliance easier than ever.</p>
            <a href="#" className="button">Get Started</a>
            <p>If you have any questions, feel free to reach out to our support team.</p>
          </div>
          <div className="footer">
            <p>&copy; {new Date().getFullYear()} Mackinaw Center. All rights reserved.</p>
          </div>
        </div>
      </body>
    </html>
  );
};
