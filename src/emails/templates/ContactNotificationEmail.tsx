export interface ContactNotificationEmailProps {
  name: string;
  email: string;
  subject: string;
  message: string;
}

export const ContactNotificationEmail = ({ name, email, subject, message }: ContactNotificationEmailProps) => {
  return (
    <html>
      <head />
      <body style={{ fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", "Roboto", sans-serif', backgroundColor: '#f4f4f4', margin: '0', padding: '0' }}>
        <div style={{ maxWidth: '600px', margin: '40px auto', backgroundColor: '#ffffff', borderRadius: '8px', overflow: 'hidden', boxShadow: '0 2px 8px rgba(0,0,0,0.1)' }}>
        <div style={{ backgroundColor: '#f8f8f8', padding: '40px 20px', textAlign: 'center', borderBottom: '1px solid #e0e0e0' }}>
          <img src="https://jcfjsvbdugtabrvrbvgk.supabase.co/storage/v1/object/public/lovable-uploads/logo.svg" alt="Mackinaw Center" style={{ maxWidth: '200px', height: 'auto', display: 'block', margin: '0 auto' }} />
        </div>
          <div style={{ padding: '30px' }}>
            <h2 style={{ color: '#333', fontSize: '20px', marginTop: '0' }}>Contact Details</h2>
            <div style={{ backgroundColor: '#f8f9fa', border: '1px solid #dee2e6', borderRadius: '4px', padding: '15px', margin: '15px 0' }}>
              <p style={{ color: '#666', lineHeight: '1.6', fontSize: '16px', margin: '10px 0' }}><span style={{ fontWeight: '600', color: '#495057', display: 'inline-block', width: '80px' }}>Name:</span> {name}</p>
              <p style={{ color: '#666', lineHeight: '1.6', fontSize: '16px', margin: '10px 0' }}><span style={{ fontWeight: '600', color: '#495057', display: 'inline-block', width: '80px' }}>Email:</span> {email}</p>
              <p style={{ color: '#666', lineHeight: '1.6', fontSize: '16px', margin: '10px 0' }}><span style={{ fontWeight: '600', color: '#495057', display: 'inline-block', width: '80px' }}>Subject:</span> {subject}</p>
            </div>
            <h2 style={{ color: '#333', fontSize: '20px', marginTop: '0' }}>Message</h2>
            <div style={{ backgroundColor: '#fff3cd', borderLeft: '4px solid #ffc107', padding: '15px', margin: '20px 0' }}>
              <p style={{ whiteSpace: 'pre-wrap', margin: 0, color: '#666', lineHeight: '1.6', fontSize: '16px' }}>{message}</p>
            </div>
            <p style={{ fontSize: '14px', color: '#999', marginTop: '30px' }}>
              This is an automated notification from your contact form.
            </p>
          </div>
          <div style={{ backgroundColor: '#f8f8f8', padding: '20px 30px', textAlign: 'center', color: '#999', fontSize: '14px' }}>
            <p>&copy; {new Date().getFullYear()} Mackinaw Center. All rights reserved.</p>
          </div>
        </div>
      </body>
    </html>
  );
};
