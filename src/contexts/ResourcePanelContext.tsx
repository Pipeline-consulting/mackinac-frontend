import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { useAuth } from "@/contexts/AuthContext";
import { titleFromUrl } from "@/utils/resourceUrl";

export interface ResourcePanelResource {
  url: string;
  title: string;
}

export interface ResourcePanelSessionState {
  scrollTop: number;
  archiveId: string | null;
  /** When the snapshot was taken, for the "Saved snapshot from …" line. */
  archivedAt: string | null;
  archivePdfPath: string | null;
  /** The snapshot's HTML file, so the viewer need not read the manifest again. */
  archiveHtmlPath: string | null;
  archiveText: string | null;
  /** The snapshot was read and has something to show, so reopening skips the lookup. */
  archiveReady: boolean;
}

interface ResourcePanelContextValue {
  isOpen: boolean;
  resource: ResourcePanelResource | null;
  /** `opener` is the link that was clicked; closing the panel focuses it again. */
  openResource: (input: { url: string; title?: string; opener?: HTMLElement }) => void;
  closeResource: () => void;
  /** Focus the link that opened the panel; false when it is not on the page. */
  focusOpener: () => boolean;
  getSessionState: (url: string) => ResourcePanelSessionState | undefined;
  setSessionState: (url: string, patch: Partial<ResourcePanelSessionState>) => void;
}

const EMPTY_SESSION: ResourcePanelSessionState = {
  scrollTop: 0,
  archiveId: null,
  archivedAt: null,
  archivePdfPath: null,
  archiveHtmlPath: null,
  archiveText: null,
  archiveReady: false,
};

/** The link that opened the panel, and which of the page's links to its address it is. */
interface Opener {
  link: HTMLElement;
  href: string;
  position: number;
  count: number;
}

function linksTo(href: string): HTMLElement[] {
  return [...document.querySelectorAll<HTMLElement>("a[href]")].filter((link) => link.getAttribute("href") === href);
}

function openerFor(link: HTMLElement | undefined): Opener | null {
  const href = link?.getAttribute("href");
  if (!link || !href) return null;
  const links = linksTo(href);
  return { link, href, position: links.indexOf(link), count: links.length };
}

const ResourcePanelContext = createContext<ResourcePanelContextValue | undefined>(
  undefined
);

export function ResourcePanelProvider({ children }: { children: ReactNode }) {
  const [isOpen, setIsOpen] = useState(false);
  const [resource, setResource] = useState<ResourcePanelResource | null>(null);
  const sessionCacheRef = useRef<Map<string, ResourcePanelSessionState>>(new Map());
  const openerRef = useRef<Opener | null>(null);
  const userId = useAuth().user?.id ?? null;

  // What one user opened (snapshots included) is not shown to the next one
  // who signs in on this tab (PIP-965). The session loading (null to the first
  // user) is not a switch: a panel opened meanwhile stays open.
  const lastUserIdRef = useRef(userId);
  useEffect(() => {
    const lastUserId = lastUserIdRef.current;
    lastUserIdRef.current = userId;
    if (lastUserId === null || lastUserId === userId) return;
    sessionCacheRef.current = new Map();
    setIsOpen(false);
    setResource(null);
  }, [userId]);

  const openResource = useCallback((input: { url: string; title?: string; opener?: HTMLElement }) => {
    const url = input.url.trim();
    if (!url) return;
    openerRef.current = openerFor(input.opener);
    setResource({
      url,
      title: titleFromUrl(url, input.title),
    });
    setIsOpen(true);
  }, []);

  const closeResource = useCallback(() => {
    setIsOpen(false);
  }, []);

  // The chat rebuilds its answer links on every render, so the link may be
  // gone by now: then the one in its place gets the focus, unless links to
  // that address were added or removed and its place is no longer known.
  const focusOpener = useCallback(() => {
    const opener = openerRef.current;
    if (!opener) return false;
    let link: HTMLElement | undefined = opener.link;
    if (!link.isConnected) {
      const links = linksTo(opener.href);
      link = links.length === opener.count ? links[opener.position] : undefined;
    }
    if (!link) return false;
    link.focus({ preventScroll: true });
    return document.activeElement === link;
  }, []);

  const getSessionState = useCallback((url: string) => {
    return sessionCacheRef.current.get(url);
  }, []);

  const setSessionState = useCallback(
    (url: string, patch: Partial<ResourcePanelSessionState>) => {
      const prev = sessionCacheRef.current.get(url) ?? EMPTY_SESSION;
      sessionCacheRef.current.set(url, { ...prev, ...patch });
    },
    []
  );

  const value = useMemo(
    () => ({
      isOpen,
      resource,
      openResource,
      closeResource,
      focusOpener,
      getSessionState,
      setSessionState,
    }),
    [isOpen, resource, openResource, closeResource, focusOpener, getSessionState, setSessionState]
  );

  return (
    <ResourcePanelContext.Provider value={value}>
      {children}
    </ResourcePanelContext.Provider>
  );
}

export function useResourcePanel() {
  const ctx = useContext(ResourcePanelContext);
  if (!ctx) {
    throw new Error("useResourcePanel must be used within ResourcePanelProvider");
  }
  return ctx;
}

/** Safe hook for components that may render outside the provider (e.g. tests). */
export function useOptionalResourcePanel() {
  return useContext(ResourcePanelContext);
}
