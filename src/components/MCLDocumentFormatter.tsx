import { useMemo } from 'react';

interface MCLDocumentFormatterProps {
  content: any;
  title?: string;
}

export function MCLDocumentFormatter({ content, title }: MCLDocumentFormatterProps) {

  const formattedContent = useMemo(() => {
    if (!content) return null;

    const textContent = typeof content === 'string' ? content : content.content || '';
    const actInfo = content.act_info || {};
    const sectionNumber = content.start || content.section_number || '';
    const sectionTitle = content.title || title || '';

    // Parse the content to separate history section
    const historyMatch = textContent.match(/History:\s*(.+?)(?=\n\n|$)/is);
    const formerMatch = textContent.match(/Former:\s*(.+?)(?=\n\n|$)/is);
    const popularMatch = textContent.match(/Popular name:\s*(.+?)(?=\n\n|$)/is);
    
    let mainContent = textContent;
    let historyText = historyMatch ? historyMatch[1].trim() : '';
    let formerText = formerMatch ? formerMatch[1].trim() : '';
    let popularText = popularMatch ? popularMatch[1].trim() : '';

    // Remove history sections from main content
    if (historyMatch) {
      mainContent = mainContent.replace(historyMatch[0], '').trim();
    }
    if (formerMatch) {
      mainContent = mainContent.replace(formerMatch[0], '').trim();
    }
    if (popularMatch) {
      mainContent = mainContent.replace(popularMatch[0], '').trim();
    }

    // Split content into paragraphs
    const paragraphs = mainContent.split(/\n\n+/).filter(p => p.trim());

    const formattedParagraphs = paragraphs.map((paragraph, index) => {
      const trimmed = paragraph.trim();
      
      // Detect "Sec. X." prefix
      const secMatch = trimmed.match(/^(Sec\.\s+\d+\.)\s*(.+)/is);
      if (secMatch) {
        const secPrefix = secMatch[1];
        const rest = secMatch[2];
        return (
          <div key={index} className="mcl-section-content">
            <span className="mcl-sec-prefix">{secPrefix}</span>
            <span> {rest}</span>
          </div>
        );
      }

      // Detect subsection markers like (a), (b), (1), (2), (i), (ii)
      const subsectionMatch = trimmed.match(/^(\([0-9a-z]+\))\s*(.+)/i);
      if (subsectionMatch) {
        const marker = subsectionMatch[1];
        const text = subsectionMatch[2];
        
        // Determine indentation level
        let indentClass = 'mcl-indent-1';
        if (marker.match(/\([a-z]\)/)) {
          indentClass = 'mcl-indent-2';
        } else if (marker.match(/\([ivx]+\)/)) {
          indentClass = 'mcl-indent-3';
        }
        
        return (
          <p key={index} className={`mcl-section-content ${indentClass}`}>
            <span className="font-semibold">{marker}</span>
            <span> {text}</span>
          </p>
        );
      }

      // Detect ALL CAPS headings (but not too long)
      if (trimmed === trimmed.toUpperCase() && trimmed.length < 100 && /[A-Z]/.test(trimmed)) {
        return (
          <h3 key={index} className="mcl-heading-centered">
            {trimmed}
          </h3>
        );
      }

      // Regular paragraph
      return (
        <p key={index} className="mcl-section-content">
          {trimmed}
        </p>
      );
    });

    return {
      actDescription: actInfo.act_description,
      actNumber: actInfo.act_number,
      sectionNumber,
      sectionTitle,
      paragraphs: formattedParagraphs,
      history: historyText,
      former: formerText,
      popular: popularText
    };
  }, [content, title]);

  if (!formattedContent) return null;

  return (
    <div className="mcl-document">
      {/* Act Title - Centered, Bold, Uppercase */}
      {formattedContent.actDescription && (
        <h1 className="mcl-title text-center font-bold uppercase mb-2">
          {formattedContent.actDescription}
        </h1>
      )}
      
      {/* Act Number - Centered */}
      {formattedContent.actNumber && (
        <p className="mcl-act-info text-center font-semibold mb-6">
          {formattedContent.actNumber}
        </p>
      )}

      {/* Section Header with Number First */}
      {formattedContent.sectionNumber && (
        <h2 className="mcl-section-header font-bold mb-4">
          {formattedContent.sectionNumber}
          {formattedContent.sectionTitle && <> {formattedContent.sectionTitle}</>}
        </h2>
      )}

      {/* Main Content */}
      <div className="space-y-4">
        {formattedContent.paragraphs}
      </div>

      {/* History Section - Always Visible */}
      {formattedContent.history && (
        <div className="mcl-history mt-6 pt-4 border-t border-border">
          <span className="font-bold">History: </span>
          <span>{formattedContent.history}</span>
        </div>
      )}

      {/* Former Section */}
      {formattedContent.former && (
        <div className="mcl-former mt-4">
          <span className="font-semibold">Former: </span>
          <span>{formattedContent.former}</span>
        </div>
      )}

      {/* Popular Name */}
      {formattedContent.popular && (
        <div className="mcl-former mt-2">
          <span className="font-semibold">Popular name: </span>
          <span>{formattedContent.popular}</span>
        </div>
      )}
    </div>
  );
}
