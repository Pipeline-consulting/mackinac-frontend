import { useEffect, useCallback } from "react";
import { useHighlights, Highlight } from "@/contexts/HighlightsContext";

interface HighlightedContentProps {
  children: React.ReactNode;
  documentId: string;
  onHighlightClick?: (highlightId: string) => void;
}

export function HighlightedContent({ children, documentId, onHighlightClick }: HighlightedContentProps) {
  const { getHighlightsForDocument } = useHighlights();
  const highlights = getHighlightsForDocument(documentId);

  // Handle click events on highlights
  const handleClick = useCallback((e: MouseEvent) => {
    const target = e.target as HTMLElement;
    const highlightId = target.dataset.highlightId;
    
    if (highlightId && onHighlightClick) {
      e.preventDefault();
      e.stopPropagation();
      onHighlightClick(highlightId);
    }
  }, [onHighlightClick]);

  useEffect(() => {
    document.addEventListener('click', handleClick);
    return () => document.removeEventListener('click', handleClick);
  }, [handleClick]);

  // Apply highlights after render
  useEffect(() => {
    if (highlights.length === 0) return;

    // Small delay to ensure content is rendered
    const timer = setTimeout(() => {
      // Remove existing highlights first to prevent duplicates
      document.querySelectorAll('[data-highlight-id]').forEach(el => {
        const parent = el.parentNode;
        if (parent) {
          while (el.firstChild) {
            parent.insertBefore(el.firstChild, el);
          }
          parent.removeChild(el);
        }
      });

      // Apply new highlights
      highlights.forEach(highlight => {
        applyHighlightToText(highlight);
      });
    }, 150);

    return () => clearTimeout(timer);
  }, [highlights]);

  return (
    <div className="highlighted-content">
      {children}
    </div>
  );
}

function getColorValue(color: Highlight['color']): string {
  const colors = {
    green: 'rgb(167, 243, 208)', // emerald-200
    blue: 'rgb(191, 219, 254)', // blue-200
    red: 'rgb(254, 202, 202)', // red-200
    purple: 'rgb(221, 214, 254)', // purple-200
    yellow: 'rgb(254, 240, 138)', // yellow-200
  };
  return colors[color];
}

function applyHighlightToText(highlight: Highlight) {
  // Find all text nodes in the document content
  const contentArea = document.querySelector('.highlighted-content');
  if (!contentArea) return;

  // Check if this highlight is already applied
  if (document.querySelector(`[data-highlight-id="${highlight.id}"]`)) {
    return;
  }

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
    const index = normalizedText.indexOf(normalizedHighlightText);
    if (index !== -1) {
      nodesToHighlight.push({
        node,
        startIndex: index,
        endIndex: index + normalizedHighlightText.length
      });
    }
  }

  // Apply highlighting to found nodes (only first match)
  if (nodesToHighlight.length > 0) {
    const { node, startIndex, endIndex } = nodesToHighlight[0];
    try {
      const range = document.createRange();
      range.setStart(node, startIndex);
      range.setEnd(node, Math.min(endIndex, node.textContent?.length || 0));
      
      const highlightSpan = document.createElement('mark');
      highlightSpan.className = `highlight-mark`;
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
  }
}
