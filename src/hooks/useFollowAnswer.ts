import { useEffect, useRef } from "react";
import type { AskJackMessage } from "@/hooks/useAskJackChat";

/** How close to the end counts as reading along with the answer. */
const FOLLOW_WITHIN_PX = 80;

/** Keeps the list at the newest words of an answer, unless the reader scrolled up to read. */
export function useFollowAnswer(messages: AskJackMessage[]) {
  const scroller = useRef<HTMLDivElement>(null);
  const following = useRef(true);

  useEffect(() => {
    const element = scroller.current;
    if (element && following.current) element.scrollTop = element.scrollHeight;
  }, [messages]);

  return {
    scroller,
    onScroll: (element: HTMLDivElement) => {
      following.current = element.scrollHeight - element.scrollTop - element.clientHeight < FOLLOW_WITHIN_PX;
    },
    toEnd: () => {
      following.current = true;
    },
  };
}
