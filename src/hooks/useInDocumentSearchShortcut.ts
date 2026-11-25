import { useEffect, type RefObject } from "react";

/**
 * Focuses the in-document search input when Cmd/Ctrl+F is pressed inside
 * the viewer container, preventing the browser's page-wide find.
 */
export function useInDocumentSearchShortcut(
  containerRef: RefObject<HTMLElement | null>,
  inputRef: RefObject<HTMLInputElement | null>,
  onOpen?: () => void
) {
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key === "f") {
        event.preventDefault();
        onOpen?.();
        window.requestAnimationFrame(() => {
          inputRef.current?.focus();
          inputRef.current?.select();
        });
      }
    };

    container.addEventListener("keydown", handleKeyDown);
    return () => container.removeEventListener("keydown", handleKeyDown);
  }, [containerRef, inputRef, onOpen]);
}
