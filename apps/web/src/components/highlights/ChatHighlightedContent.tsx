import { useEffect, useCallback, useMemo, useRef } from "react";
import { useHighlights, Highlight } from "@/contexts/HighlightsContext";

interface ChatHighlightedContentProps {
  children: React.ReactNode;
  conversationId: string;
  messageId: string;
  onHighlightClick?: (highlightId: string) => void;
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

export function ChatHighlightedContent({ 
  children, 
  conversationId, 
  messageId, 
  onHighlightClick 
}: ChatHighlightedContentProps) {
  const { highlights } = useHighlights();
  const containerRef = useRef<HTMLDivElement>(null);
  
  // Keep highlight derivation memoized so scroll-driven rerenders don't retrigger expensive DOM rewrites.
  const messageHighlights = useMemo(
    () =>
      highlights.filter(
        (highlight) =>
          highlight.sourceType === "conversation" &&
          highlight.conversationId === conversationId &&
          highlight.messageId === messageId
      ),
    [highlights, conversationId, messageId]
  );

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
    const container = containerRef.current;
    if (container) {
      container.addEventListener('click', handleClick);
      return () => container.removeEventListener('click', handleClick);
    }
  }, [handleClick]);

  // Apply highlights after render
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    let retryTimer: ReturnType<typeof setTimeout> | null = null;
    let attempts = 0;
    const maxAttempts = 6;

    // Remove all existing highlights first within this container
    container.querySelectorAll('[data-highlight-id]').forEach(el => {
      const parent = el.parentNode;
      if (parent) {
        while (el.firstChild) {
          parent.insertBefore(el.firstChild, el);
        }
        parent.removeChild(el);
      }
    });

    if (messageHighlights.length === 0) return;

    const applyWithRetry = () => {
      let appliedCount = 0;

      messageHighlights.forEach(highlight => {
        if (applyHighlightToContainer(container, highlight)) {
          appliedCount += 1;
        }
      });

      // Panel/layout transitions can delay markdown rendering; retry briefly until all are applied.
      if (appliedCount < messageHighlights.length && attempts < maxAttempts) {
        attempts += 1;
        retryTimer = setTimeout(applyWithRetry, 120);
      }
    };

    const initialTimer = setTimeout(applyWithRetry, 100);

    return () => {
      clearTimeout(initialTimer);
      if (retryTimer) clearTimeout(retryTimer);
    };
  }, [messageHighlights]);

  return (
    <div ref={containerRef} className="chat-highlighted-content">
      {children}
    </div>
  );
}

function applyHighlightToContainer(container: HTMLElement, highlight: Highlight): boolean {
  // Check if this highlight is already applied
  if (container.querySelector(`[data-highlight-id="${highlight.id}"]`)) {
    return true;
  }

  // Normalize the highlight text for comparison (collapse whitespace)
  const normalizedHighlightText = highlight.text.replace(/\s+/g, ' ').trim();
  
  // Get the full text content and find where the highlight should be
  const fullText = container.textContent || '';
  const normalizedFullText = fullText.replace(/\s+/g, ' ');
  
  const matchIndex = normalizedFullText.indexOf(normalizedHighlightText);
  if (matchIndex === -1) {
    // Try a more flexible match - check for substring
    console.debug('Could not find exact match for highlight in chat:', normalizedHighlightText.substring(0, 50) + '...');
    return false;
  }

  // Walk through text nodes and find those that overlap with our highlight range
  const walker = document.createTreeWalker(
    container,
    NodeFilter.SHOW_TEXT,
    null
  );

  let currentPos = 0;
  let node: Text | null;
  const nodesToProcess: { node: Text; start: number; end: number }[] = [];
  
  const highlightStart = matchIndex;
  const highlightEnd = matchIndex + normalizedHighlightText.length;

  while ((node = walker.nextNode() as Text | null)) {
    const textContent = node.textContent || '';
    const normalizedText = textContent.replace(/\s+/g, ' ');
    const nodeLength = normalizedText.length;
    const nodeStart = currentPos;
    const nodeEnd = currentPos + nodeLength;

    // Check if this node overlaps with the highlight range
    if (nodeEnd > highlightStart && nodeStart < highlightEnd) {
      const overlapStart = Math.max(0, highlightStart - nodeStart);
      const overlapEnd = Math.min(nodeLength, highlightEnd - nodeStart);
      
      if (overlapEnd > overlapStart) {
        nodesToProcess.push({
          node,
          start: overlapStart,
          end: overlapEnd
        });
      }
    }

    currentPos = nodeEnd;
    
    // Stop once we've passed the highlight
    if (currentPos >= highlightEnd) break;
  }

  // Apply highlighting to found nodes
  let hadSuccessfulApply = false;
  nodesToProcess.forEach(({ node, start, end }, index) => {
    try {
      // Re-calculate positions based on actual text content (not normalized)
      const actualText = node.textContent || '';
      
      // For simplicity, wrap the entire text node if it overlaps
      // This handles bold/italic spans better
      const range = document.createRange();
      range.setStart(node, Math.min(start, actualText.length));
      range.setEnd(node, Math.min(end, actualText.length));
      
      const highlightSpan = document.createElement('mark');
      highlightSpan.className = 'chat-highlight-mark';
      highlightSpan.style.backgroundColor = getColorValue(highlight.color);
      highlightSpan.style.padding = '0.1em 0';
      highlightSpan.style.borderRadius = index === 0 ? '0.2em 0 0 0.2em' : index === nodesToProcess.length - 1 ? '0 0.2em 0.2em 0' : '0';
      highlightSpan.style.cursor = 'pointer';
      highlightSpan.dataset.highlightId = highlight.id;
      
      range.surroundContents(highlightSpan);
      hadSuccessfulApply = true;
    } catch (e) {
      // Range operations can fail with complex DOM structures
      console.debug('Could not apply chat highlight segment:', e);
    }
  });

  return hadSuccessfulApply;
}
