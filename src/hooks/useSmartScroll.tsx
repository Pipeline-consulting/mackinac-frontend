import { useState, useEffect, useCallback, useRef, RefObject } from 'react';

interface UseSmartScrollOptions {
  scrollAreaRef: RefObject<HTMLElement>;
  threshold?: number; // Distance from bottom to consider "near bottom" (default: 100)
  throttleMs?: number; // Throttle time for streaming updates (default: 150)
  dependencies?: any[]; // Dependencies to trigger scroll
}

interface UseSmartScrollReturn {
  scrollToBottom: (force?: boolean, smooth?: boolean) => void;
  isNearBottom: boolean;
  shouldAutoScroll: boolean;
  showScrollButton: boolean;
  handleUserScroll: () => void;
}

export function useSmartScroll({
  scrollAreaRef,
  threshold = 100,
  throttleMs = 150,
  dependencies = []
}: UseSmartScrollOptions): UseSmartScrollReturn {
  const [isNearBottom, setIsNearBottom] = useState(true);
  const [shouldAutoScroll, setShouldAutoScroll] = useState(true);
  const [showScrollButton, setShowScrollButton] = useState(false);
  const lastScrollTop = useRef(0);
  const throttleTimer = useRef<NodeJS.Timeout | null>(null);
  const isScrollingProgrammatically = useRef(false);

  // Check if user is near the bottom
  const checkScrollPosition = useCallback(() => {
    const element = scrollAreaRef.current;
    if (!element) return;

    const { scrollTop, scrollHeight, clientHeight } = element;
    const distanceFromBottom = scrollHeight - scrollTop - clientHeight;
    const nearBottom = distanceFromBottom <= threshold;

    setIsNearBottom(nearBottom);
    setShowScrollButton(!nearBottom);

    // If user scrolled up manually (not programmatically), disable auto-scroll
    if (!isScrollingProgrammatically.current && scrollTop < lastScrollTop.current) {
      setShouldAutoScroll(false);
    }

    // If user scrolled back to bottom, re-enable auto-scroll
    if (nearBottom && !shouldAutoScroll) {
      setShouldAutoScroll(true);
    }

    lastScrollTop.current = scrollTop;
  }, [scrollAreaRef, threshold, shouldAutoScroll]);

  // Handle user scroll event
  const handleUserScroll = useCallback(() => {
    if (throttleTimer.current) {
      clearTimeout(throttleTimer.current);
    }

    throttleTimer.current = setTimeout(() => {
      checkScrollPosition();
    }, 50); // Short debounce for scroll position checking
  }, [checkScrollPosition]);

  // Scroll to bottom function
  const scrollToBottom = useCallback((force = false, smooth = true) => {
    const element = scrollAreaRef.current;
    if (!element) return;

    // Only scroll if forced or auto-scroll is enabled
    if (!force && !shouldAutoScroll && !isNearBottom) {
      return;
    }

    isScrollingProgrammatically.current = true;
    
    element.scrollTo({
      top: element.scrollHeight,
      behavior: smooth ? 'smooth' : 'auto'
    });

    // Reset the flag after a short delay
    setTimeout(() => {
      isScrollingProgrammatically.current = false;
    }, 100);

    setIsNearBottom(true);
    setShowScrollButton(false);
  }, [scrollAreaRef, shouldAutoScroll, isNearBottom]);

  // Auto-scroll on dependencies change (e.g., new messages)
  useEffect(() => {
    if (dependencies.length === 0) return;

    // Use throttle for streaming updates
    if (throttleTimer.current) {
      clearTimeout(throttleTimer.current);
    }

    throttleTimer.current = setTimeout(() => {
      if (shouldAutoScroll || isNearBottom) {
        scrollToBottom(false, true);
      }
    }, throttleMs);

    return () => {
      if (throttleTimer.current) {
        clearTimeout(throttleTimer.current);
      }
    };
  }, dependencies);

  // Cleanup
  useEffect(() => {
    return () => {
      if (throttleTimer.current) {
        clearTimeout(throttleTimer.current);
      }
    };
  }, []);

  return {
    scrollToBottom,
    isNearBottom,
    shouldAutoScroll,
    showScrollButton,
    handleUserScroll
  };
}
