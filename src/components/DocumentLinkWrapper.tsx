import { useCallback } from "react";
import { useOptionalResourcePanel } from "@/contexts/ResourcePanelContext";

interface DocumentLinkWrapperProps {
  children: React.ReactNode;
  className?: string;
}

/**
 * Intercepts clicks on external http(s) anchors and opens them in ResourcePanel.
 *
 * Preserves the previous new-tab flow for:
 * - Cmd/Ctrl + click
 * - Shift + click
 * - Middle mouse button (button === 1)
 * - Native browser "Open Link in New Tab" via right-click (we don't preventDefault on contextmenu)
 *
 * Also strips presentation styles on copy so pasting into Word does not
 * introduce unwanted borders (PIP-797).
 */
export function DocumentLinkWrapper({ children, className }: DocumentLinkWrapperProps) {
  const resourcePanel = useOptionalResourcePanel();

  const handleClick = useCallback(
    (e: React.MouseEvent) => {
      const link = (e.target as HTMLElement).closest("a") as HTMLAnchorElement | null;
      if (!link) return;

      const rawHref = link.getAttribute("href");
      if (!rawHref) return;

      // Only intercept external http/https links — let internal paths and fragments work normally
      if (!rawHref.startsWith("http://") && !rawHref.startsWith("https://")) return;

      // Let users keep the classic new-tab flow when they ask for it explicitly
      if (e.metaKey || e.ctrlKey || e.shiftKey || e.button === 1) {
        return;
      }

      e.preventDefault();
      e.stopPropagation();

      const href = link.href || rawHref;
      const title =
        link.getAttribute("title") ||
        link.textContent?.trim() ||
        undefined;

      if (resourcePanel) {
        resourcePanel.openResource({ url: href, title });
        return;
      }

      // Fallback when provider is unavailable
      window.open(href, "_blank", "noopener,noreferrer");
    },
    [resourcePanel]
  );

  const handleAuxClick = useCallback((e: React.MouseEvent) => {
    // Middle-click: allow default browser new-tab behavior
    if (e.button === 1) return;
  }, []);

  // Strip Tailwind classes and inline styles from copied content so borders/backgrounds
  // used for on-screen styling (tables, blockquotes, code blocks, bordered cards) don't
  // get carried into the clipboard HTML — pasting that into Word renders them as visible
  // border lines around paragraphs.
  const handleCopy = useCallback((e: React.ClipboardEvent<HTMLDivElement>) => {
    const selection = window.getSelection();
    if (!selection || selection.rangeCount === 0 || selection.isCollapsed) return;

    const range = selection.getRangeAt(0);
    const fragment = range.cloneContents();

    const stripPresentation = (node: Node) => {
      if (node.nodeType === Node.ELEMENT_NODE) {
        const el = node as HTMLElement;
        el.removeAttribute("style");
        el.removeAttribute("class");
      }
      node.childNodes.forEach(stripPresentation);
    };
    stripPresentation(fragment);

    const container = document.createElement("div");
    container.appendChild(fragment);

    e.clipboardData.setData("text/html", container.innerHTML);
    e.clipboardData.setData("text/plain", selection.toString());
    e.preventDefault();
  }, []);

  return (
    <div
      className={className}
      onClick={handleClick}
      onAuxClick={handleAuxClick}
      onCopy={handleCopy}
    >
      {children}
    </div>
  );
}
