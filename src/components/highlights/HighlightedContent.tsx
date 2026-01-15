import { useMemo } from "react";
import { useHighlights, Highlight } from "@/contexts/HighlightsContext";

interface HighlightedContentProps {
  children: React.ReactNode;
  documentId: string;
}

const HIGHLIGHT_BG_COLORS: Record<Highlight['color'], string> = {
  green: 'bg-emerald-200',
  blue: 'bg-blue-200',
  red: 'bg-red-200',
  purple: 'bg-purple-200',
};

export function HighlightedContent({ children, documentId }: HighlightedContentProps) {
  const { getHighlightsForDocument } = useHighlights();
  const highlights = getHighlightsForDocument(documentId);

  // If no highlights, just render children as-is
  if (highlights.length === 0) {
    return <>{children}</>;
  }

  return (
    <HighlightWrapper highlights={highlights}>
      {children}
    </HighlightWrapper>
  );
}

interface HighlightWrapperProps {
  children: React.ReactNode;
  highlights: Highlight[];
}

function HighlightWrapper({ children, highlights }: HighlightWrapperProps) {
  // We need to apply highlights to the rendered content
  // This is done via CSS and data attributes
  return (
    <div 
      className="highlighted-content"
      data-highlights={JSON.stringify(highlights.map(h => ({
        text: h.text,
        color: h.color,
        id: h.id
      })))}
    >
      <style>
        {highlights.map(h => {
          const bgClass = HIGHLIGHT_BG_COLORS[h.color];
          // Use CSS to highlight matching text - this creates inline styles for the mark elements
          return `
            .highlight-${h.id} {
              background-color: ${getColorValue(h.color)};
              padding: 0.1em 0.2em;
              border-radius: 0.2em;
              cursor: pointer;
            }
          `;
        }).join('\n')}
      </style>
      <HighlightApplier highlights={highlights}>
        {children}
      </HighlightApplier>
    </div>
  );
}

function getColorValue(color: Highlight['color']): string {
  const colors = {
    green: 'rgb(167, 243, 208)', // emerald-200
    blue: 'rgb(191, 219, 254)', // blue-200
    red: 'rgb(254, 202, 202)', // red-200
    purple: 'rgb(221, 214, 254)', // purple-200
  };
  return colors[color];
}

interface HighlightApplierProps {
  children: React.ReactNode;
  highlights: Highlight[];
}

function HighlightApplier({ children, highlights }: HighlightApplierProps) {
  // Use effect to apply highlights after render
  // For now, we'll use a simpler approach with marks
  return (
    <div className="relative">
      {children}
      {/* Overlay to show highlights */}
      <HighlightOverlay highlights={highlights} />
    </div>
  );
}

function HighlightOverlay({ highlights }: { highlights: Highlight[] }) {
  // This component will find and highlight text in the document
  // For MVP, we'll show a subtle indicator that highlights exist
  
  useMemo(() => {
    // Apply highlights after a short delay to ensure content is rendered
    const timer = setTimeout(() => {
      highlights.forEach(highlight => {
        applyHighlightToText(highlight);
      });
    }, 100);
    
    return () => clearTimeout(timer);
  }, [highlights]);

  return null;
}

function applyHighlightToText(highlight: Highlight) {
  // Find all text nodes in the document content
  const contentArea = document.querySelector('.highlighted-content');
  if (!contentArea) return;

  const walker = document.createTreeWalker(
    contentArea,
    NodeFilter.SHOW_TEXT,
    null
  );

  const nodesToHighlight: { node: Text; startIndex: number; endIndex: number }[] = [];
  let node: Text | null;
  
  // Normalize the highlight text for comparison
  const normalizedHighlightText = highlight.text.replace(/\s+/g, ' ').trim();
  
  while ((node = walker.nextNode() as Text | null)) {
    const textContent = node.textContent || '';
    const normalizedText = textContent.replace(/\s+/g, ' ');
    
    // Check if this text node contains part of the highlight
    // We'll use a simple substring match for now
    const index = normalizedText.indexOf(normalizedHighlightText);
    if (index !== -1) {
      nodesToHighlight.push({
        node,
        startIndex: index,
        endIndex: index + normalizedHighlightText.length
      });
    }
  }

  // Apply highlighting to found nodes
  nodesToHighlight.forEach(({ node, startIndex, endIndex }) => {
    try {
      const range = document.createRange();
      range.setStart(node, startIndex);
      range.setEnd(node, Math.min(endIndex, node.textContent?.length || 0));
      
      const highlightSpan = document.createElement('mark');
      highlightSpan.className = `highlight-${highlight.id}`;
      highlightSpan.style.backgroundColor = getColorValue(highlight.color);
      highlightSpan.style.padding = '0.1em 0.2em';
      highlightSpan.style.borderRadius = '0.2em';
      highlightSpan.style.cursor = 'pointer';
      highlightSpan.dataset.highlightId = highlight.id;
      
      range.surroundContents(highlightSpan);
    } catch (e) {
      // Range operations can fail with complex DOM structures
      console.debug('Could not apply highlight:', e);
    }
  });
}
