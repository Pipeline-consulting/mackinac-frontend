import React from "npm:react@18.3.1";

export interface PrivateVisibilityAlertEmailProps {
  billDisplay: string;
  billTitle: string;
  legislativeCycle: string;
  changedByName: string;
  changedByEmail: string;
  previousVisibility: "Public" | "Unset";
  changedAt: string;
  position: string | null;
  priority: string | null;
  billUrl: string;
}

const detailRow = (label: string, value: string) =>
  React.createElement('tr', null,
    React.createElement('td', { style: { padding: '6px 12px 6px 0', color: '#666', fontSize: '14px', whiteSpace: 'nowrap', verticalAlign: 'top' } }, label),
    React.createElement('td', { style: { padding: '6px 0', color: '#333', fontSize: '14px' } }, value)
  );

export const PrivateVisibilityAlertEmail = ({
  billDisplay,
  billTitle,
  legislativeCycle,
  changedByName,
  changedByEmail,
  previousVisibility,
  changedAt,
  position,
  priority,
  billUrl,
}: PrivateVisibilityAlertEmailProps): JSX.Element => {
  return React.createElement('html', null,
    React.createElement('head', null),
    React.createElement('body', { style: { fontFamily: 'Arial, sans-serif', lineHeight: '1.6', color: '#333', margin: '0', padding: '0', backgroundColor: '#f4f4f4' } },
      React.createElement('div', { style: { maxWidth: '600px', margin: '20px auto', background: 'white', borderRadius: '8px', overflow: 'hidden', boxShadow: '0 2px 4px rgba(0,0,0,0.1)' } },
        React.createElement('div', { style: { backgroundColor: '#f8f8f8', padding: '30px 20px', textAlign: 'center', borderBottom: '1px solid #e0e0e0' } },
          React.createElement('img', { src: 'https://jcfjsvbdugtabrvrbvgk.supabase.co/storage/v1/object/public/lovable-uploads/Mackinac-Center.png', alt: 'Mackinac Center', style: { maxWidth: '200px', height: 'auto', display: 'block', margin: '0 auto' } })
        ),
        React.createElement('div', { style: { padding: '40px 30px' } },
          React.createElement('h1', { style: { color: '#333', marginTop: 0, fontSize: '22px' } }, `Bill marked Private: ${billDisplay}`),
          React.createElement('p', null, `${changedByName} set the visibility of ${billDisplay} to Private in the Bill Tracker.`),
          React.createElement('div', { style: { backgroundColor: '#f8f8f8', borderRadius: '6px', padding: '16px 20px', margin: '20px 0' } },
            React.createElement('p', { style: { margin: '0 0 12px', fontWeight: 'bold', color: '#333' } }, `${billDisplay} — ${billTitle}`),
            React.createElement('table', { style: { borderCollapse: 'collapse' }, cellPadding: 0, cellSpacing: 0 },
              React.createElement('tbody', null,
                detailRow('Session', legislativeCycle),
                detailRow('Changed by', `${changedByName} (${changedByEmail})`),
                detailRow('When', changedAt),
                detailRow('Visibility', `${previousVisibility} → Private`),
                position ? detailRow('Position', position) : null,
                priority ? detailRow('Priority', priority) : null
              )
            )
          ),
          React.createElement('div', { style: { textAlign: 'center' } },
            React.createElement('a', { href: billUrl, style: { display: 'inline-block', padding: '14px 32px', backgroundColor: '#006C85', color: 'white', textDecoration: 'none', borderRadius: '5px', margin: '20px 0', fontWeight: 'bold' } }, 'View Bill')
          ),
          React.createElement('p', { style: { fontSize: '14px', color: '#666' } },
            "If the button doesn't work, copy and paste this link into your browser:",
            React.createElement('br', null),
            React.createElement('a', { href: billUrl, style: { color: '#0066cc', wordBreak: 'break-all' } }, billUrl)
          )
        ),
        React.createElement('div', { style: { backgroundColor: '#f8f8f8', padding: '20px', textAlign: 'center', fontSize: '12px', color: '#666', borderTop: '1px solid #e0e0e0' } },
          React.createElement('p', null, 'You are receiving this because visibility changes on tracked bills are monitored by the GA team.')
        )
      )
    )
  );
};
