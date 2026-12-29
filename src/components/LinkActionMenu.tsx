import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { BookmarkPlus, Check, ExternalLink, Loader2, X } from "lucide-react";

import { useProjects } from "@/contexts/ProjectsContext";
import { topFloatingZIndex } from "@/hooks/useFloatingWindows";
import { useSaveLinkToProject } from "@/hooks/useSaveLinkToProject";
import { cn } from "@/lib/utils";
import { menuPosition } from "@/utils/linkActions";
import { normalizeInternalLinks } from "@/utils/linkTransform";
import { openLink } from "@/utils/openLink";
import { findSavedLink, isSaveableLink } from "@/utils/savedLinks";

export interface LinkActionTarget {
  /** The link's full address. */
  href: string;
  /** The link's text, used as the saved resource's title. */
  title?: string;
  /** Where the link was clicked, in viewport coordinates. */
  x: number;
  y: number;
  /** The link that was clicked, which gets focus back when the menu is closed with the keyboard. */
  opener?: HTMLElement;
}

interface LinkActionMenuProps {
  target: LinkActionTarget;
  /** The project "Save to project" saves to; without one the menu only opens the link. */
  projectId?: string;
  onClose: () => void;
}

// A guess for the first paint; the real size is measured right after.
const GUESS = { width: 330, height: 44 };

/**
 * The menu for a link inside a saved resource (PIP-522): "Open in new tab" and
 * "Save to project". It replaces following the link inside the app's own
 * frame, which is what showed a white screen (PIP-440). The save is the one
 * the project's Add URL and the chat's bookmark do: the link is added at once
 * and its page is captured in the background.
 */
export function LinkActionMenu({ target, projectId, onClose }: LinkActionMenuProps) {
  const { projects, projectLinks } = useProjects();
  const saveLinkToProject = useSaveLinkToProject();
  const [saving, setSaving] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const [position, setPosition] = useState(() =>
    menuPosition({ x: target.x, y: target.y }, GUESS, { width: window.innerWidth, height: window.innerHeight })
  );

  const canSave = Boolean(projectId) && isSaveableLink(target.href);
  // The same rule as Add URL (PIP-1618): "http://www." and "https://" are one
  // page, and "#labor" and "#regulatory-competition" are two.
  const alreadySaved = useMemo(
    () => Boolean(projectId) && Boolean(findSavedLink(projectLinks.filter((link) => link.projectId === projectId), target.href)),
    [projectLinks, projectId, target.href]
  );
  // Above every floating resource window, whose layer rises each time one is brought forward.
  const [zIndex] = useState(() => Math.max(10000, topFloatingZIndex() + 1));
  const projectTitle = projects.find((project) => project.id === projectId)?.title ?? "this project";

  const restoreFocus = () => target.opener?.focus({ preventScroll: true });
  const close = (focusLink: boolean) => {
    if (focusLink) restoreFocus();
    onClose();
  };

  // Measure the menu and keep it on screen.
  useLayoutEffect(() => {
    const rect = menuRef.current?.getBoundingClientRect();
    if (!rect) return;
    setPosition(
      menuPosition({ x: target.x, y: target.y }, { width: rect.width, height: rect.height }, { width: window.innerWidth, height: window.innerHeight })
    );
  }, [target.x, target.y, canSave, alreadySaved]);

  // A click elsewhere, a scroll or a resize puts the menu away; Escape too.
  useEffect(() => {
    const onMouseDown = (event: MouseEvent) => {
      if (!(event.target as HTMLElement | null)?.closest?.("[data-link-tooltip]")) onClose();
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.stopPropagation();
      close(true);
    };
    // Only a scroll that moves the link: the link's own scroll parents, or the
    // frame it sits in. Another panel scrolling (the project assistant's
    // answer streaming in) leaves the menu open.
    const opener = target.opener;
    const moved = (opener?.ownerDocument.defaultView?.frameElement as HTMLElement | null) ?? opener;
    const onScroll = (event: Event) => {
      const scrolled = event.target;
      if (!moved || scrolled === document || (scrolled instanceof Node && scrolled.contains(moved))) onClose();
    };
    const dismiss = () => onClose();
    document.addEventListener("mousedown", onMouseDown);
    document.addEventListener("keydown", onKeyDown, true);
    window.addEventListener("scroll", onScroll, true);
    window.addEventListener("resize", dismiss);
    return () => {
      document.removeEventListener("mousedown", onMouseDown);
      document.removeEventListener("keydown", onKeyDown, true);
      window.removeEventListener("scroll", onScroll, true);
      window.removeEventListener("resize", dismiss);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [onClose]);

  // A link opened with the keyboard keeps the keyboard in the menu.
  useEffect(() => {
    menuRef.current?.querySelector<HTMLButtonElement>("button:not(:disabled)")?.focus({ preventScroll: true });
  }, []);

  // A save can finish after this menu was put away (a scroll, another link):
  // it must not then close the menu that is open by then.
  const open = useRef(true);
  useEffect(() => {
    open.current = true;
    return () => {
      open.current = false;
    };
  }, []);

  const openInNewTab = () => {
    // An app page under another host opens on this one (PIP-1713).
    const href = normalizeInternalLinks(target.href) ?? target.href;
    openLink(href.startsWith("/") ? window.location.origin + href : href);
    close(true);
  };

  const save = async () => {
    if (!projectId || saving || alreadySaved) return;
    setSaving(true);
    const saved = await saveLinkToProject({ url: target.href, title: target.title ?? "" }, projectId, projectTitle, {
      onAdded: () => {
        if (open.current) close(true);
      },
      offerOpenProject: false,
    });
    if (!saved && open.current) setSaving(false);
  };

  const itemClass =
    "flex items-center gap-1.5 px-2.5 py-1.5 text-sm text-foreground hover:bg-muted rounded-md transition-colors " +
    "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60 disabled:hover:bg-transparent";

  return createPortal(
    <div
      ref={menuRef}
      data-link-tooltip
      role="menu"
      aria-label="Link actions"
      style={{ left: position.left, top: position.top, zIndex }}
      className="fixed"
      // Rendered in a portal, but React events still reach the resource's own
      // handlers: a press here must not bring a floating window forward.
      onMouseDown={(event) => event.stopPropagation()}
      onClick={(event) => event.stopPropagation()}
    >
      <div className="bg-popover border border-border rounded-lg shadow-lg p-1 flex items-center gap-1">
        <button type="button" role="menuitem" className={itemClass} onClick={openInNewTab}>
          <ExternalLink className="h-4 w-4" />
          <span>Open in new tab</span>
        </button>
        {canSave && (
          <button
            type="button"
            role="menuitem"
            className={cn(itemClass, alreadySaved && "text-primary")}
            disabled={alreadySaved || saving}
            title={alreadySaved ? `Already saved to ${projectTitle}` : `Save this link to ${projectTitle}`}
            onClick={() => void save()}
          >
            {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : alreadySaved ? <Check className="h-4 w-4" /> : <BookmarkPlus className="h-4 w-4" />}
            <span>{alreadySaved ? "Saved to this project" : "Save to project"}</span>
          </button>
        )}
        <div className="w-px h-5 bg-border" />
        <button
          type="button"
          aria-label="Close"
          className="flex items-center px-1.5 py-1.5 text-muted-foreground hover:text-foreground hover:bg-muted rounded-md transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          onClick={() => close(true)}
        >
          <X className="h-4 w-4" />
        </button>
      </div>
    </div>,
    document.body
  );
}
