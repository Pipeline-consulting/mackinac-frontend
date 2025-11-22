import { useState, useEffect, useCallback, useRef, RefObject } from 'react';

interface UseSmartScrollOptions {
  scrollAreaRef: RefObject<HTMLElement>;
  threshold?: number; // Distance from bottom to consider "near bottom" (default: 200)
  throttleMs?: number; // Throttle time for normal updates (default: 150)
  streamingThrottleMs?: number; // Slower throttle during streaming (default: 800)
  dependencies?: any[]; // Dependencies to trigger scroll
}

interface UseSmartScrollReturn {
  scrollToBottom: (force?: boolean, speed?: 'instant' | 'fast' | 'gentle') => void;
  scrollToShowNewMessage: () => void;
  isNearBottom: boolean;
  shouldAutoScroll: boolean;
  showScrollButton: boolean;
  handleUserScroll: () => void;
  startStreaming: () => void;
  stopStreaming: () => void;
  resetForNewMessage: () => void;
}

export function useSmartScroll({
  scrollAreaRef,
  threshold = 200,
  throttleMs = 150,
  streamingThrottleMs = 300,
  dependencies = []
}: UseSmartScrollOptions): UseSmartScrollReturn {
  const [isNearBottom, setIsNearBottom] = useState(true);
  const [shouldAutoScroll, setShouldAutoScroll] = useState(true);
  const [showScrollButton, setShowScrollButton] = useState(false);
  const lastScrollTop = useRef(0);
  const throttleTimer = useRef<NodeJS.Timeout | null>(null);
  const isScrollingProgrammatically = useRef(false);
  const userScrolledAwayRef = useRef(false);
  const isStreamingRef = useRef(false);

  // Check if user is near the bottom
  const checkScrollPosition = useCallback(() => {
    const element = scrollAreaRef.current;
    if (!element) return;

    const { scrollTop, scrollHeight, clientHeight } = element;
    const distanceFromBottom = scrollHeight - scrollTop - clientHeight;
    const nearBottom = distanceFromBottom <= threshold;

    setIsNearBottom(nearBottom);
    setShowScrollButton(!nearBottom);

    // If user scrolled back to bottom, re-enable auto-scroll
    if (nearBottom && userScrolledAwayRef.current) {
      userScrolledAwayRef.current = false;
      setShouldAutoScroll(true);
    }

    lastScrollTop.current = scrollTop;
  }, [scrollAreaRef, threshold]);

  // Handle user scroll event
  const handleUserScroll = useCallback(() => {
    const element = scrollAreaRef.current;
    if (!element) return;

    const { scrollTop } = element;
    
    // IMMEDIATE detection: if user scrolled up, stop auto-scroll NOW
    if (!isScrollingProgrammatically.current && scrollTop < lastScrollTop.current) {
      userScrolledAwayRef.current = true;
      setShouldAutoScroll(false);
    }
    
    // Debounced check for other position updates
    if (throttleTimer.current) {
      clearTimeout(throttleTimer.current);
    }

    throttleTimer.current = setTimeout(() => {
      checkScrollPosition();
    }, 50);
  }, [scrollAreaRef, checkScrollPosition]);

  // Gentle scroll function - scrolls only 60% of the way down
  const gentleScrollToBottom = useCallback(() => {
    const element = scrollAreaRef.current;
    if (!element) return;

    const { scrollTop, scrollHeight, clientHeight } = element;
    const currentBottom = scrollTop + clientHeight;
    const actualBottom = scrollHeight;
    const distanceToScroll = actualBottom - currentBottom;

    // Only scroll if there's content below
    if (distanceToScroll <= 0) return;

    isScrollingProgrammatically.current = true;

    // Gentle scroll: only go 85% of the way down, leaving context visible
    const targetScroll = scrollTop + (distanceToScroll * 0.85);
    
    element.scrollTo({
      top: Math.min(targetScroll, scrollHeight),
      behavior: 'smooth'
    });

    setTimeout(() => {
      isScrollingProgrammatically.current = false;
    }, 300); // Longer delay for gentle scroll
  }, [scrollAreaRef]);

  // Scroll to show new message at top of viewport (Claude-like behavior)
  const scrollToShowNewMessage = useCallback(() => {
    const container = scrollAreaRef.current;
    if (!container) return;

    // Find all message divs - they are direct children of the scroll container
    const messageElements = container.querySelectorAll(':scope > div');
    if (messageElements.length === 0) return;

    // Get the last message (the new AI response)
    const lastMessage = messageElements[messageElements.length - 1] as HTMLElement;
    
    // Wait a bit for the element to fully render with content
    setTimeout(() => {
      // Calculate how much to scroll to bring this message to the top
      const containerRect = container.getBoundingClientRect();
      const messageRect = lastMessage.getBoundingClientRect();
      const scrollAmount = messageRect.top - containerRect.top;
      
      // Only scroll if we need to scroll down (positive amount)
      if (scrollAmount > 0) {
        isScrollingProgrammatically.current = true;
        
        container.scrollBy({
          top: scrollAmount,
          behavior: 'smooth'
        });
        
        setTimeout(() => {
          isScrollingProgrammatically.current = false;
        }, 300);
      }
    }, 100); // Extra delay to ensure element is fully rendered
  }, [scrollAreaRef]);

  // Scroll to bottom function with speed control
  const scrollToBottom = useCallback((force = false, speed: 'instant' | 'fast' | 'gentle' = 'fast') => {
    const element = scrollAreaRef.current;
    if (!element) return;

    // Only scroll if forced or auto-scroll is enabled
    if (!force && !shouldAutoScroll) {
      return;
    }

    isScrollingProgrammatically.current = true;
    
    // Choose scroll behavior based on speed
    if (speed === 'gentle') {
      gentleScrollToBottom();
    } else {
      const behavior = speed === 'instant' ? 'auto' : 'smooth';
      element.scrollTo({
        top: element.scrollHeight,
        behavior
      });
    }

    // Reset the flag after a short delay
    setTimeout(() => {
      isScrollingProgrammatically.current = false;
    }, speed === 'gentle' ? 300 : 100);

    setIsNearBottom(true);
    setShowScrollButton(false);
  }, [scrollAreaRef, shouldAutoScroll, gentleScrollToBottom]);

  // Streaming control functions
  const startStreaming = useCallback(() => {
    isStreamingRef.current = true;
    userScrolledAwayRef.current = false;
    setShouldAutoScroll(true);
    
    // Wait for React to render the new AI message to the DOM
    setTimeout(() => {
      scrollToShowNewMessage();
      // Then IMMEDIATELY disable auto-scroll for the rest of streaming
      setTimeout(() => {
        setShouldAutoScroll(false);
      }, 50);
    }, 200); // Increased from 50ms to 200ms to allow React rendering
  }, [scrollToShowNewMessage]);

  const stopStreaming = useCallback(() => {
    isStreamingRef.current = false;
    // Do NOT auto-scroll when streaming completes
    // Let user read at their own pace
    // They can use the scroll button if they want to see the end
  }, []);

  // Reset for new user message
  const resetForNewMessage = useCallback(() => {
    userScrolledAwayRef.current = false;
    setShouldAutoScroll(true);
    isStreamingRef.current = false;
    scrollToBottom(true, 'instant');
  }, [scrollToBottom]);

  // Dependencies effect removed - no auto-scroll during streaming
  // User has full control to read at their own pace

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
    scrollToShowNewMessage,
    isNearBottom,
    shouldAutoScroll,
    showScrollButton,
    handleUserScroll,
    startStreaming,
    stopStreaming,
    resetForNewMessage
  };
}
