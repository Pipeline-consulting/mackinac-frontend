import { useCallback } from "react";
import { useOptionalResourcePanel } from "@/contexts/ResourcePanelContext";
import { buildCopyPayload } from "@/utils/chatCopy";

interface DocumentLinkWrapperProps
  extends Omit<React.HTMLAttributes<HTMLDivElement>, "onClick" | "onAuxClick" | "onCopy"> {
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
 * - A link marked `data-open-in-new-tab` (a document's original source, PIP-896)
 *
 * Also cleans what a selection copy puts on the clipboard: presentation styles
 * go so pasting into Word does not introduce unwanted borders (PIP-797), and
 * links become absolute and lose the app's conversation id (PIP-1399).
 */
export function DocumentLinkWrapper({ children, className, ...rest }: DocumentLinkWrapperProps) {
  const resourcePanel = useOptionalResourcePanel();

  const handleClick = useCallback(
    (e: React.MouseEvent) => {
      const link = (e.target as HTMLElement).closest("a") as HTMLAnchorElement | null;
      if (!link) return;

      const rawHref = link.getAttribute("href");
      if (!rawHref) return;

      // The original source opens in a browser tab, not the preview panel.
      if (link.hasAttribute("data-open-in-new-tab")) return;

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
        resourcePanel.openResource({ url: href, title, opener: link });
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
  // border lines around paragraphs. Links are rewritten as well: the rendered ones are
  // app-relative paths that carry the conversation id and go dead once pasted elsewhere.
  const handleCopy = useCallback((e: React.ClipboardEvent<HTMLDivElement>) => {
    const selection = window.getSelection();
    if (!selection || selection.rangeCount === 0 || selection.isCollapsed) return;

    const fragment = selection.getRangeAt(0).cloneContents();
    const text = selection.toString();
    const { html } = buildCopyPayload(fragment, {
      base: document.baseURI,
      plainText: text,
    });

    e.clipboardData.setData("text/html", html);
    e.clipboardData.setData("text/plain", text);
    e.preventDefault();
  }, []);

  return (
    <div
      {...rest}
      className={className}
      onClick={handleClick}
      onAuxClick={handleAuxClick}
      onCopy={handleCopy}
    >
      {children}
    </div>
  );
}
