import { useMemo } from 'react';

interface MACDocumentFormatterProps {
  content: string;
  title?: string;
}

export function MACDocumentFormatter({ content, title }: MACDocumentFormatterProps) {
  const formattedContent = useMemo(() => {
    if (!content) return null;

    // Split content into paragraphs
    const paragraphs = content.split(/\n\n+/).filter(p => p.trim());

    return paragraphs.map((paragraph, index) => {
      const trimmed = paragraph.trim();
      
      // Detect rule numbers at start of line (e.g., "R 338.1234")
      const ruleNumberMatch = trimmed.match(/^(R\s+\d+(?:\.\d+)*)/);
      if (ruleNumberMatch) {
        const ruleNum = ruleNumberMatch[1];
        const rest = trimmed.substring(ruleNum.length).trim();
        return (
          <p key={index} className="legal-paragraph legal-rule-number">
            <span className="legal-section-number">{ruleNum}</span>
            {rest && <span className="ml-2">{rest}</span>}
          </p>
        );
      }

      // Detect numbered items like "(1)", "(a)", "(i)"
      const numberedMatch = trimmed.match(/^(\([0-9a-z]+\))\s*(.+)/i);
      if (numberedMatch) {
        const number = numberedMatch[1];
        const text = numberedMatch[2];
        const indent = number.match(/\([0-9]+\)/) ? 'legal-indent-1' : 'legal-indent-2';
        return (
          <p key={index} className={`legal-paragraph ${indent}`}>
            <span className="legal-section-number">{number}</span>
            <span className="ml-2">{text}</span>
          </p>
        );
      }

      // Detect section headings (ALL CAPS lines)
      if (trimmed === trimmed.toUpperCase() && trimmed.length < 100 && /[A-Z]/.test(trimmed)) {
        return (
          <h3 key={index} className="legal-heading-section">
            {trimmed}
          </h3>
        );
      }

      // Regular paragraph
      return (
        <p key={index} className="legal-paragraph">
          {trimmed}
        </p>
      );
    });
  }, [content]);

  return (
    <div className="legal-document">
      {title && (
        <h2 className="legal-heading-main">
          {title}
        </h2>
      )}
      <div className="legal-content">
        {formattedContent}
      </div>
    </div>
  );
}
