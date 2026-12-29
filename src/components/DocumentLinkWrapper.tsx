import { useCallback, useState } from "react";
import { LinkActionMenu, type LinkActionTarget } from "@/components/LinkActionMenu";
import { useLinkActionsProject } from "@/contexts/LinkActionsContext";
import { useOptionalResourcePanel } from "@/contexts/ResourcePanelContext";
import { buildCopyPayload } from "@/utils/chatCopy";
import { normalizeInternalLinks } from "@/utils/linkTransform";
import { linkTitle } from "@/utils/linkActions";
import { openLink } from "@/utils/openLink";
import { isExternalHttpUrl, isWebsiteUrl } from "@/utils/resourceUrl";

interface DocumentLinkWrapperProps
  extends Omit<React.HTMLAttributes<HTMLDivElement>, "onClick" | "onAuxClick" | "onCopy"> {
  children: React.ReactNode;
  className?: string;
  /**
   * A link to another website opens that page in a new tab, with no panel and
   * no snapshot (PIP-1626). Set in a chat answer, whose links have a Save
   * button for keeping a copy. Links to the app's own pages still open in the panel.
   */
  webLinksInNewTab?: boolean;
}

/**
 * Intercepts clicks on external http(s) anchors and opens them in ResourcePanel.
 * Inside a project's saved resource (LinkActionsProvider, PIP-522) a click opens
 * a small menu instead, "Open in new tab" and "Save to project", at the link.
 * With `webLinksInNewTab`, a link to another website is left to open in a new tab.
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
export function DocumentLinkWrapper({ children, className, webLinksInNewTab = false, ...rest }: DocumentLinkWrapperProps) {
  const resourcePanel = useOptionalResourcePanel();
  const savedResourceProject = useLinkActionsProject();
  const [menu, setMenu] = useState<LinkActionTarget | null>(null);
  const closeMenu = useCallback(() => setMenu(null), []);

  const handleClick = useCallback(
    (e: React.MouseEvent) => {
      const link = (e.target as HTMLElement).closest("a") as HTMLAnchorElement | null;
      if (!link) return;

      const rawHref = link.getAttribute("href");
      if (!rawHref) return;

      // The original source opens in a browser tab, not the preview panel.
      if (link.hasAttribute("data-open-in-new-tab")) return;

      // Only intercept external http/https links — let internal paths and fragments work normally
      if (!isExternalHttpUrl(rawHref)) return;

      // Let users keep the classic new-tab flow when they ask for it explicitly
      if (e.metaKey || e.ctrlKey || e.shiftKey || e.button === 1) {
        return;
      }

      // A web page opens as it is, in a new tab (PIP-1626). The link's own
      // target does that; one without it is opened here.
      if (webLinksInNewTab && !savedResourceProject && isWebsiteUrl(rawHref)) {
        if (link.target !== "_blank") {
          e.preventDefault();
          openLink(link.href || rawHref);
        }
        return;
      }

      e.preventDefault();
      e.stopPropagation();

      const href = link.href || rawHref;
      const title =
        link.getAttribute("title") ||
        link.textContent?.trim() ||
        undefined;

      if (savedResourceProject) {
        // A click from the keyboard (Enter on the link) has no position: use the link's.
        const rect = link.getBoundingClientRect();
        const fromKeyboard = e.detail === 0;
        setMenu({
          href,
          title: linkTitle(title, rawHref, href),
          x: fromKeyboard ? rect.left + rect.width / 2 : e.clientX,
          y: fromKeyboard ? rect.bottom : e.clientY,
          opener: link,
        });
        return;
      }

      if (resourcePanel) {
        // An app page under another host opens on this one (PIP-1713).
        resourcePanel.openResource({ url: normalizeInternalLinks(href) ?? href, title, opener: link });
        return;
      }

      // Fallback when provider is unavailable
      window.open(href, "_blank", "noopener,noreferrer");
    },
    [resourcePanel, savedResourceProject, webLinksInNewTab]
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
      {menu && savedResourceProject && (
        <LinkActionMenu
          // A new menu for each click, so one link's save in progress never shows on another.
          key={`${menu.href}@${menu.x},${menu.y}`}
          target={menu}
          projectId={savedResourceProject}
          onClose={closeMenu}
        />
      )}
    </div>
  );
}
