import { useCallback, useEffect, useRef, useState } from "react";
import {
  clearMatches,
  collectChatText,
  matchRanges,
  paintAllMatches,
  paintCurrentMatch,
  scrollToMatch,
  type ChatText,
} from "@/utils/chatSearchDom";

/** Wait for a pause in typing before scanning a long chat. */
const QUERY_DEBOUNCE_MS = 150;
/**
 * Rescan at most this often while the chat changes. A throttle, not a debounce:
 * a streaming reply changes the text every few milliseconds, and a debounce
 * would wait for it to stop before counting anything.
 */
const CONTENT_THROTTLE_MS = 250;

/** The element inside the pane that scrolls the messages (set in ChatPage). */
const CHAT_SCROLL_ATTR = "data-chat-scroll";

const IS_MAC =
  typeof navigator !== "undefined" &&
  /Mac|iPhone|iPad|iPod/.test(navigator.platform || navigator.userAgent);

/** The shortcut as the reader's keyboard shows it, for tooltips. */
export const FIND_SHORTCUT_LABEL = IS_MAC ? "Cmd+F" : "Ctrl+F";

/**
 * Find a term in the open conversation (PIP-1419): highlight every match in the
 * questions and answers, count them, step through them and scroll to each.
 *
 * `pane` is the chat column (the search bar lives inside it). Pass `enabled`
 * false while there is nothing to search (the welcome screen), and `resetKey`
 * the conversation id, so a switch to another chat starts at its first match.
 */
export function useChatSearch(pane: HTMLElement | null, enabled: boolean, resetKey?: unknown) {
  const [open, setOpen] = useState(false);
  const [query, setQueryState] = useState("");
  // What was last scanned for: `query` after a pause in typing.
  const [searched, setSearched] = useState("");
  const [matchCount, setMatchCount] = useState(0);
  const [capped, setCapped] = useState(false);
  const [current, setCurrent] = useState(0);
  // Bumped when the chat's text changes, so the cached text is read again.
  const [contentVersion, setContentVersion] = useState(0);

  const inputRef = useRef<HTMLInputElement>(null);
  const rangesRef = useRef<Range[]>([]);
  const currentRef = useRef(0);
  const searchedRef = useRef("");
  // The query whose scan should go to the first match and scroll to it. A new
  // search does; a rescan because the chat changed keeps the reader's place.
  // Tied to the query, so a rescan of the old query in the meantime cannot use
  // it up, and it is only spent once a match is found.
  const jumpForRef = useRef<string | null>(null);
  // The chat's text, read once per content version rather than per keystroke.
  const textRef = useRef<{ version: number; container: HTMLElement; text: ChatText } | null>(null);
  // Whether the last click was in the chat column; see the shortcut below.
  const pointerInPaneRef = useRef(true);

  const scroller = useCallback(
    () => pane?.querySelector<HTMLElement>(`[${CHAT_SCROLL_ATTR}]`) ?? null,
    [pane]
  );

  const commitSearch = useCallback((value: string) => {
    searchedRef.current = value;
    setSearched(value);
  }, []);

  const setQuery = useCallback((value: string) => {
    // Typing back the query already shown changes nothing, so it must not jump.
    if (value !== searchedRef.current) jumpForRef.current = value;
    setQueryState(value);
  }, []);

  useEffect(() => {
    if (query === searched) return;
    if (!query.trim()) {
      commitSearch("");
      return;
    }
    const timer = window.setTimeout(() => commitSearch(query), QUERY_DEBOUNCE_MS);
    return () => window.clearTimeout(timer);
  }, [query, searched, commitSearch]);

  // Scan the chat and paint the matches.
  useEffect(() => {
    const container = scroller();
    if (!open || !enabled || !container || !searched.trim()) {
      rangesRef.current = [];
      currentRef.current = 0;
      setMatchCount(0);
      setCapped(false);
      setCurrent(0);
      clearMatches();
      return;
    }
    const cached = textRef.current;
    const text =
      cached && cached.version === contentVersion && cached.container === container
        ? cached.text
        : collectChatText(container);
    textRef.current = { version: contentVersion, container, text };

    const { ranges, capped: tooMany } = matchRanges(text, searched);
    const jump = jumpForRef.current === searched && ranges.length > 0;
    if (jump) jumpForRef.current = null;
    const index =
      ranges.length === 0 || jump ? 0 : Math.min(currentRef.current, ranges.length - 1);
    rangesRef.current = ranges;
    currentRef.current = index;
    setMatchCount(ranges.length);
    setCapped(tooMany);
    setCurrent(index);
    paintAllMatches(ranges);
    paintCurrentMatch(ranges[index]);
    if (jump) scrollToMatch(container, ranges[0]);
  }, [open, enabled, searched, contentVersion, scroller]);

  // New or streaming messages change the text: scan again, at most every
  // CONTENT_THROTTLE_MS while it keeps changing, and once more after it stops.
  useEffect(() => {
    const container = scroller();
    if (!open || !enabled || !container) return;
    let timer: number | undefined;
    const observer = new MutationObserver(() => {
      if (timer !== undefined) return;
      timer = window.setTimeout(() => {
        timer = undefined;
        setContentVersion((version) => version + 1);
      }, CONTENT_THROTTLE_MS);
    });
    // `open` too: expanding a <details> shows text that was skipped while hidden.
    observer.observe(container, {
      childList: true,
      subtree: true,
      characterData: true,
      attributes: true,
      attributeFilter: ["open"],
    });
    return () => {
      observer.disconnect();
      window.clearTimeout(timer);
    };
  }, [open, enabled, scroller]);

  // Another conversation: start again at its first match.
  const lastResetKey = useRef(resetKey);
  useEffect(() => {
    if (lastResetKey.current === resetKey) return;
    lastResetKey.current = resetKey;
    currentRef.current = 0;
    if (searchedRef.current) jumpForRef.current = searchedRef.current;
    setContentVersion((version) => version + 1);
  }, [resetKey]);

  // Never leave highlights behind.
  useEffect(() => clearMatches, []);

  const go = useCallback(
    (step: 1 | -1) => {
      const ranges = rangesRef.current;
      if (ranges.length === 0) return;
      const next = (currentRef.current + step + ranges.length) % ranges.length;
      currentRef.current = next;
      setCurrent(next);
      // Only the current match changes; the rest stay painted.
      paintCurrentMatch(ranges[next]);
      const container = scroller();
      if (container) scrollToMatch(container, ranges[next]);
    },
    [scroller]
  );

  /**
   * Enter, Shift+Enter and the arrows. If the typed query has not been scanned
   * yet (pressed within the typing pause), run it now and go to its first match
   * instead of stepping through the previous query's results.
   */
  const step = useCallback(
    (direction: 1 | -1) => {
      if (query.trim() && query !== searchedRef.current) {
        commitSearch(query);
        return;
      }
      go(direction);
    },
    [query, commitSearch, go]
  );
  const next = useCallback(() => step(1), [step]);
  const previous = useCallback(() => step(-1), [step]);

  const openSearch = useCallback(() => {
    if (!enabled) return;
    setOpen(true);
    // The input mounts with the bar; focus it once it is there.
    window.requestAnimationFrame(() => {
      inputRef.current?.focus();
      inputRef.current?.select();
    });
  }, [enabled]);

  const reset = useCallback(() => {
    setQueryState("");
    commitSearch("");
    jumpForRef.current = null;
    rangesRef.current = [];
    textRef.current = null;
    clearMatches();
  }, [commitSearch]);

  /** Close the bar. Focus goes back to the chat unless the close was automatic. */
  const close = useCallback(
    (restoreFocus = true) => {
      setOpen(false);
      reset();
      if (restoreFocus) pane?.focus();
    },
    [pane, reset]
  );

  const clearQuery = useCallback(() => {
    setQueryState("");
    commitSearch("");
    jumpForRef.current = null;
    inputRef.current?.focus();
  }, [commitSearch]);

  // Nothing left to search (a new chat, the welcome screen): close without
  // moving focus, which the welcome screen has just given to its own input.
  useEffect(() => {
    if (!enabled && open) close(false);
  }, [enabled, open, close]);

  // Remember whether the last click was in the chat column. A click on plain
  // text focuses nothing, so the key then arrives on <body> and only this says
  // whether the reader was in the chat or somewhere else (the side viewer's tab
  // strip, the history panel). Before any click, the chat is where they are.
  useEffect(() => {
    if (!pane) return;
    const onPointerDown = (event: PointerEvent) => {
      pointerInPaneRef.current = event.target instanceof Node && pane.contains(event.target);
    };
    document.addEventListener("pointerdown", onPointerDown, true);
    return () => document.removeEventListener("pointerdown", onPointerDown, true);
  }, [pane]);

  // Cmd+F (Ctrl+F off Mac) opens it while the reader is in the chat; Escape
  // closes it. Anywhere else (the side viewer, a dialog, the history panel) the
  // key keeps its own meaning. On a Mac, Ctrl+F stays "cursor forward".
  useEffect(() => {
    if (!pane) return;
    const inChat = (target: EventTarget | null) =>
      (target instanceof Node && pane.contains(target)) ||
      (target === document.body && pointerInPaneRef.current);
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented || !inChat(event.target)) return;
      const modifier = IS_MAC
        ? event.metaKey && !event.ctrlKey
        : event.ctrlKey && !event.metaKey;
      const isFind =
        modifier && !event.shiftKey && !event.altKey && event.key.toLowerCase() === "f";
      if (isFind) {
        // The welcome screen has nothing to search: leave the browser's own find.
        if (!enabled) return;
        event.preventDefault();
        openSearch();
        return;
      }
      if (event.key === "Escape" && open && !event.isComposing) {
        event.preventDefault();
        close();
      }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [pane, enabled, open, openSearch, close]);

  return {
    open,
    query,
    setQuery,
    matchCount,
    capped,
    current,
    inputRef,
    openSearch,
    close,
    clearQuery,
    next,
    previous,
  };
}
