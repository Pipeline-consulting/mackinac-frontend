export interface MeetingNotesEmailProps {
  recipientName: string;
  senderName: string;
  donorName: string;
  meetingType: string;
  meetingDate: string;
  questions: Array<{ question: string; answer: string }>;
  transcript: string;
}

export const MeetingNotesEmail = ({
  recipientName,
  senderName,
  donorName,
  meetingType,
  meetingDate,
  questions,
  transcript,
}: MeetingNotesEmailProps) => {
  return (
    <html>
      <head />
      <body style={{ fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", "Roboto", sans-serif', backgroundColor: '#f4f4f4', margin: '0', padding: '0' }}>
        <div style={{ maxWidth: '600px', margin: '40px auto', backgroundColor: '#ffffff', borderRadius: '8px', overflow: 'hidden', boxShadow: '0 2px 8px rgba(0,0,0,0.1)' }}>
          {/* Header */}
          <div style={{ backgroundColor: '#f8f8f8', padding: '40px 20px', textAlign: 'center', borderBottom: '1px solid #e0e0e0' }}>
            <img 
              src="https://jcfjsvbdugtabrvrbvgk.supabase.co/storage/v1/object/public/lovable-uploads/Mackinac-Center.png" 
              alt="Mackinac Center" 
              style={{ maxWidth: '200px', height: 'auto', display: 'block', margin: '0 auto' }} 
            />
          </div>

          {/* Content */}
          <div style={{ padding: '40px 30px' }}>
            {/* Greeting */}
            <h2 style={{ color: '#333', fontSize: '24px', marginTop: '0', marginBottom: '8px' }}>
              Meeting Notes
            </h2>
            <p style={{ color: '#666', fontSize: '16px', marginTop: '0', marginBottom: '24px' }}>
              from {senderName}
            </p>

            {/* Meeting Details */}
            <div style={{ backgroundColor: '#f8f8f8', padding: '20px', borderRadius: '8px', marginBottom: '24px' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                <tbody>
                  <tr>
                    <td style={{ color: '#666', fontSize: '14px', padding: '4px 0' }}>Donor:</td>
                    <td style={{ color: '#333', fontSize: '14px', fontWeight: '600', padding: '4px 0', textAlign: 'right' }}>{donorName}</td>
                  </tr>
                  <tr>
                    <td style={{ color: '#666', fontSize: '14px', padding: '4px 0' }}>Meeting Type:</td>
                    <td style={{ color: '#333', fontSize: '14px', fontWeight: '600', padding: '4px 0', textAlign: 'right' }}>{meetingType}</td>
                  </tr>
                  <tr>
                    <td style={{ color: '#666', fontSize: '14px', padding: '4px 0' }}>Date:</td>
                    <td style={{ color: '#333', fontSize: '14px', fontWeight: '600', padding: '4px 0', textAlign: 'right' }}>{meetingDate}</td>
                  </tr>
                </tbody>
              </table>
            </div>

            {/* Questions & Answers */}
            <h3 style={{ color: '#333', fontSize: '18px', marginTop: '32px', marginBottom: '16px', borderBottom: '2px solid #006C85', paddingBottom: '8px' }}>
              Questions &amp; Answers
            </h3>
            
            {questions.map((qa, index) => (
              <div key={index} style={{ marginBottom: '20px', paddingBottom: '20px', borderBottom: index < questions.length - 1 ? '1px solid #e0e0e0' : 'none' }}>
                <p style={{ color: '#006C85', fontSize: '14px', fontWeight: '600', marginBottom: '8px', marginTop: '0' }}>
                  Q{index + 1}: {qa.question}
                </p>
                <p style={{ color: '#333', fontSize: '14px', lineHeight: '1.6', margin: '0', backgroundColor: '#f8f8f8', padding: '12px', borderRadius: '6px', borderLeft: '3px solid #006C85' }}>
                  {qa.answer || <em style={{ color: '#999' }}>Not answered</em>}
                </p>
              </div>
            ))}

            {/* Transcript */}
            {transcript && (
              <>
                <h3 style={{ color: '#333', fontSize: '18px', marginTop: '32px', marginBottom: '16px', borderBottom: '2px solid #006C85', paddingBottom: '8px' }}>
                  Full Transcript
                </h3>
                <div style={{ backgroundColor: '#f8f8f8', padding: '16px', borderRadius: '8px', maxHeight: '400px', overflow: 'auto' }}>
                  <p style={{ color: '#666', fontSize: '14px', lineHeight: '1.8', margin: '0', whiteSpace: 'pre-wrap' }}>
                    {transcript}
                  </p>
                </div>
              </>
            )}
          </div>

          {/* Footer */}
          <div style={{ backgroundColor: '#f8f8f8', padding: '20px 30px', textAlign: 'center', color: '#999', fontSize: '14px' }}>
            <p style={{ margin: '0' }}>© {new Date().getFullYear()} Mackinac Center. All rights reserved.</p>
          </div>
        </div>
      </body>
    </html>
  );
};
