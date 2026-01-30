import * as React from 'npm:react@18.3.1';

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
  const questionElements = questions.map((qa, index) => 
    React.createElement('div', { 
      key: index, 
      style: { 
        marginBottom: '20px', 
        paddingBottom: '20px', 
        borderBottom: index < questions.length - 1 ? '1px solid #e0e0e0' : 'none' 
      } 
    },
      React.createElement('p', { 
        style: { 
          color: '#006C85', 
          fontSize: '14px', 
          fontWeight: '600', 
          marginBottom: '8px', 
          marginTop: '0' 
        } 
      }, `Q${index + 1}: ${qa.question}`),
      React.createElement('p', { 
        style: { 
          color: '#333', 
          fontSize: '14px', 
          lineHeight: '1.6', 
          margin: '0', 
          backgroundColor: '#f8f8f8', 
          padding: '12px', 
          borderRadius: '6px', 
          borderLeft: '3px solid #006C85' 
        } 
      }, qa.answer || React.createElement('em', { style: { color: '#999' } }, 'Not answered'))
    )
  );

  const transcriptSection = transcript ? [
    React.createElement('h3', { 
      key: 'transcript-header',
      style: { 
        color: '#333', 
        fontSize: '18px', 
        marginTop: '32px', 
        marginBottom: '16px', 
        borderBottom: '2px solid #006C85', 
        paddingBottom: '8px' 
      } 
    }, 'Full Transcript'),
    React.createElement('div', { 
      key: 'transcript-content',
      style: { 
        backgroundColor: '#f8f8f8', 
        padding: '16px', 
        borderRadius: '8px', 
        maxHeight: '400px', 
        overflow: 'auto' 
      } 
    },
      React.createElement('p', { 
        style: { 
          color: '#666', 
          fontSize: '14px', 
          lineHeight: '1.8', 
          margin: '0', 
          whiteSpace: 'pre-wrap' 
        } 
      }, transcript)
    )
  ] : [];

  return React.createElement('html', null,
    React.createElement('head', null),
    React.createElement('body', { 
      style: { 
        fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", "Roboto", sans-serif', 
        backgroundColor: '#f4f4f4', 
        margin: '0', 
        padding: '0' 
      } 
    },
      React.createElement('div', { 
        style: { 
          maxWidth: '600px', 
          margin: '40px auto', 
          backgroundColor: '#ffffff', 
          borderRadius: '8px', 
          overflow: 'hidden', 
          boxShadow: '0 2px 8px rgba(0,0,0,0.1)' 
        } 
      },
        // Header
        React.createElement('div', { 
          style: { 
            backgroundColor: '#f8f8f8', 
            padding: '40px 20px', 
            textAlign: 'center', 
            borderBottom: '1px solid #e0e0e0' 
          } 
        },
          React.createElement('img', { 
            src: 'https://jcfjsvbdugtabrvrbvgk.supabase.co/storage/v1/object/public/lovable-uploads/Mackinac-Center.png', 
            alt: 'Mackinac Center', 
            style: { 
              maxWidth: '200px', 
              height: 'auto', 
              display: 'block', 
              margin: '0 auto' 
            } 
          })
        ),
        // Content
        React.createElement('div', { style: { padding: '40px 30px' } },
          // Greeting
          React.createElement('h2', { 
            style: { 
              color: '#333', 
              fontSize: '24px', 
              marginTop: '0', 
              marginBottom: '8px' 
            } 
          }, 'Meeting Notes'),
          React.createElement('p', { 
            style: { 
              color: '#666', 
              fontSize: '16px', 
              marginTop: '0', 
              marginBottom: '24px' 
            } 
          }, `from ${senderName}`),
          // Meeting Details
          React.createElement('div', { 
            style: { 
              backgroundColor: '#f8f8f8', 
              padding: '20px', 
              borderRadius: '8px', 
              marginBottom: '24px' 
            } 
          },
            React.createElement('table', { style: { width: '100%', borderCollapse: 'collapse' } },
              React.createElement('tbody', null,
                React.createElement('tr', null,
                  React.createElement('td', { style: { color: '#666', fontSize: '14px', padding: '4px 0' } }, 'Donor:'),
                  React.createElement('td', { style: { color: '#333', fontSize: '14px', fontWeight: '600', padding: '4px 0', textAlign: 'right' } }, donorName)
                ),
                React.createElement('tr', null,
                  React.createElement('td', { style: { color: '#666', fontSize: '14px', padding: '4px 0' } }, 'Meeting Type:'),
                  React.createElement('td', { style: { color: '#333', fontSize: '14px', fontWeight: '600', padding: '4px 0', textAlign: 'right' } }, meetingType)
                ),
                React.createElement('tr', null,
                  React.createElement('td', { style: { color: '#666', fontSize: '14px', padding: '4px 0' } }, 'Date:'),
                  React.createElement('td', { style: { color: '#333', fontSize: '14px', fontWeight: '600', padding: '4px 0', textAlign: 'right' } }, meetingDate)
                )
              )
            )
          ),
          // Questions & Answers Header
          React.createElement('h3', { 
            style: { 
              color: '#333', 
              fontSize: '18px', 
              marginTop: '32px', 
              marginBottom: '16px', 
              borderBottom: '2px solid #006C85', 
              paddingBottom: '8px' 
            } 
          }, 'Questions & Answers'),
          // Question Elements
          ...questionElements,
          // Transcript Section
          ...transcriptSection
        ),
        // Footer
        React.createElement('div', { 
          style: { 
            backgroundColor: '#f8f8f8', 
            padding: '20px 30px', 
            textAlign: 'center', 
            color: '#999', 
            fontSize: '14px' 
          } 
        },
          React.createElement('p', { style: { margin: '0' } }, `© ${new Date().getFullYear()} Mackinac Center. All rights reserved.`)
        )
      )
    )
  );
};
