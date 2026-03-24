interface MCLDocumentFormatterProps {
  content: string;
  title?: string;
  actDescription?: string;
  actDocument?: string;
  searchQuery?: string;
  currentMatchIndex?: number;
  onMatchesFound?: (count: number) => void;
}

function isHtmlContent(value: string): boolean {
  const trimmed = value.trim();
  return trimmed.length > 0 && /<\s*\/?\s*[a-z][^>]*>/i.test(trimmed);
}

export function MCLDocumentFormatter({ 
  content, 
  title,
  actDescription,
  actDocument,
  searchQuery = '',
  currentMatchIndex = 0,
  onMatchesFound 
}: MCLDocumentFormatterProps) {
  if (!content) return null;

  if (isHtmlContent(content)) {
    const lowerContent = content.toLowerCase();
    const hasExcerptHeading = lowerContent.includes('class="excerpt"') || lowerContent.includes("class='excerpt'");
    const hasActDescription = !!actDescription && lowerContent.includes(actDescription.toLowerCase());
    const hasActDocument = !!actDocument && lowerContent.includes(actDocument.toLowerCase());
    const shouldRenderFallbackHeading = (actDescription || actDocument) && !(hasExcerptHeading || (hasActDescription && hasActDocument));

    return (
      <div className="legal-document">
        {shouldRenderFallbackHeading && (
          <div className="legal-content legal-html-content">
            <div className="excerpt" style={{ textAlign: "center", fontWeight: "bold" }}>
              {actDescription && <h1 className="h2">{actDescription}</h1>}
              {actDocument && (
                <>
                  <br />
                  <h1 className="h3">{actDocument}</h1>
                </>
              )}
            </div>
            <br />
          </div>
        )}
        <div
          className="legal-content legal-html-content"
          dangerouslySetInnerHTML={{ __html: content }}
        />
      </div>
    );
  }

  return (
    <div className="legal-document">
      {title && <h2 className="legal-heading-main">{title}</h2>}
      <div className="legal-content">
        <p className="legal-paragraph whitespace-pre-line">{content}</p>
      </div>
    </div>
  );
}
