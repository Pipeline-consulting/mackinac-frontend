import { normalizeInternalLinks } from '@/utils/linkTransform';

interface ReferencesContentProps {
  html: string;
  onDocumentClick: (docId: string, title?: string) => void;
  conversationId?: string;
}

// Extract doc ID from various URL formats
const extractDocIdFromUrl = (url: string): string | null => {
  const patterns = [
    /doc_id=([^&]+)/,
    /\/documents?\/([^?&\/]+)/,  // Match both /document/ and /documents/
    /\/regulation\/([^?&\/]+)/,
    /\/library\/v2\?.*doc_id=([^&]+)/,
    /\/feed\?.*doc_id=([^&]+)/,
  ];
  
  for (const pattern of patterns) {
    const match = url.match(pattern);
    if (match) return match[1];
  }
  return null;
};

export function ReferencesContent({ html, onDocumentClick, conversationId }: ReferencesContentProps) {
  // Parse HTML and render links with proper click handlers
  const parseAndRender = () => {
    // Create a temporary element to parse HTML
    const tempDiv = document.createElement('div');
    tempDiv.innerHTML = html;
    
    // Get all anchor elements
    const anchors = tempDiv.querySelectorAll('a');
    const elements: JSX.Element[] = [];
    let lastIndex = 0;
    
    // Track positions of anchors in original HTML
    const anchorData: Array<{
      href: string;
      text: string;
      outerHTML: string;
    }> = [];
    
    anchors.forEach((anchor) => {
      anchorData.push({
        href: anchor.getAttribute('href') || '',
        text: anchor.textContent || '',
        outerHTML: anchor.outerHTML,
      });
    });
    
    // If no anchors, just return the HTML as text
    if (anchorData.length === 0) {
      return <span dangerouslySetInnerHTML={{ __html: html }} />;
    }
    
    // Process each anchor
    let processedHtml = html;
    anchorData.forEach((data, idx) => {
      const transformedHref = normalizeInternalLinks(data.href, conversationId);
      const isInternal = transformedHref?.startsWith('/');
      const docId = transformedHref ? extractDocIdFromUrl(transformedHref) : null;
      
      // Create placeholder
      const placeholder = `__ANCHOR_${idx}__`;
      processedHtml = processedHtml.replace(data.outerHTML, placeholder);
    });
    
    // Split by placeholders and rebuild
    const parts = processedHtml.split(/__ANCHOR_(\d+)__/);
    
    return (
      <>
        {parts.map((part, idx) => {
          // Even indices are text content, odd indices are anchor indices
          if (idx % 2 === 0) {
            // This is text content between anchors
            return part ? <span key={`text-${idx}`} dangerouslySetInnerHTML={{ __html: part }} /> : null;
          } else {
            // This is an anchor index
            const anchorIdx = parseInt(part, 10);
            const data = anchorData[anchorIdx];
            if (!data) return null;
            
            const transformedHref = normalizeInternalLinks(data.href, conversationId);
            const isInternal = transformedHref?.startsWith('/');
            const docId = transformedHref ? extractDocIdFromUrl(transformedHref) : null;
            
            if (isInternal && docId) {
              return (
                <a
                  key={`anchor-${idx}`}
                  href={transformedHref}
                  onClick={(e) => {
                    e.preventDefault();
                    onDocumentClick(docId, data.text);
                  }}
                  className="text-primary hover:text-primary/80 underline underline-offset-2 cursor-pointer"
                >
                  {data.text}
                </a>
              );
            } else if (isInternal) {
              // Internal link but no doc ID - still handle as internal
              return (
                <a
                  key={`anchor-${idx}`}
                  href={transformedHref}
                  onClick={(e) => {
                    e.preventDefault();
                    // Navigate without opening new tab
                    window.location.href = transformedHref || '#';
                  }}
                  className="text-primary hover:text-primary/80 underline underline-offset-2 cursor-pointer"
                >
                  {data.text}
                </a>
              );
            } else {
              // External link - open in new tab
              return (
                <a
                  key={`anchor-${idx}`}
                  href={transformedHref || data.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-primary hover:text-primary/80 underline underline-offset-2"
                >
                  {data.text}
                </a>
              );
            }
          }
        })}
      </>
    );
  };
  
  return (
    <div className="mt-2 pl-4 border-l-2 border-muted text-xs text-muted-foreground">
      {parseAndRender()}
    </div>
  );
}
