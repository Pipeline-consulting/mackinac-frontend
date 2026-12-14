/** Remove tags that can navigate a sandboxed srcDoc iframe to a cross-origin URL. */
export function prepareSnapshotHtml(html: string): string {
  return html.replace(
    /<meta\b[^>]*http-equiv\s*=\s*["']?\s*refresh\b[^>]*>/gi,
    "",
  );
}

/**
 * Undo a pop-up that was showing when the page was saved (PIP-725): remove an
 * open modal dialog or a backdrop over the page, and lift the scroll lock the
 * site put on <html>/<body> while it was open (overflow hidden or clip,
 * pointer-events none, user-select none, a fixed body). The snapshot runs no
 * script, so nothing else can close it; the Free Press "Special offer" left the
 * page unscrollable and its text unselectable. An element holding an
 * <article>/<main> or a quarter of the page's text is content and stays (a story
 * opened as a modal over a feed is the page). A full-screen layer counts as a
 * backdrop only beside an open dialog or a lock, and at any z-index but a
 * negative one (behind the page). A page with no pop-up keeps its own
 * overflow; `pointer-events: none` on the whole page is never meant to stay, so
 * that one is lifted either way. The capture (mackinac-backend
 * `_RELEASE_OVERLAYS_JS`, keep the two in step) does the same before saving,
 * hiding rather than removing; this covers snapshots saved earlier.
 *
 * `removePopUps: false` removes nothing, because before the page's stylesheets
 * arrive a closed dialog they hide still looks open. A page that carries a
 * whole-page `pointer-events: none` still has its whole lock lifted (overflow,
 * user-select and a fixed body too), so it scrolls while its images load.
 * Returns what was changed.
 */
export function releaseSnapshotLocks(
  doc: Document,
  { removePopUps = true }: { removePopUps?: boolean } = {},
): { removed: number; unlocked: number } {
  const win = doc.defaultView;
  if (!win || !doc.body) return { removed: 0, unlocked: 0 };
  const view = { w: win.innerWidth, h: win.innerHeight };
  const pageText = doc.body.innerText.length;
  const shown = (el: Element, style: CSSStyleDeclaration) => {
    const r = el.getBoundingClientRect();
    return r.width > 0 && r.height > 0 && style.display !== "none" && style.visibility !== "hidden";
  };
  const holdsContent = (el: Element) =>
    el.querySelector('article, main, [role="main"]') !== null ||
    (pageText > 0 && ((el as HTMLElement).innerText ?? "").length > pageText * 0.25);
  const coversView = (el: Element) => {
    // A panel still opening has no size: then nothing covers it.
    if (view.w * view.h === 0) return false;
    const r = el.getBoundingClientRect();
    const w = Math.max(0, Math.min(r.right, view.w) - Math.max(r.left, 0));
    const h = Math.max(0, Math.min(r.bottom, view.h) - Math.max(r.top, 0));
    return w * h >= view.w * view.h * 0.8;
  };

  const roots = [doc.documentElement, doc.body];
  const doomed = new Set<Element>();
  if (removePopUps) {
    // An open modal dialog: it sits over the page by definition. Not a <dialog open>:
    // a saved showModal() one renders in the flow with no backdrop, and a static one
    // is the page's own notice (the capture uses `dialog:modal`, which no snapshot has).
    doc.querySelectorAll('[aria-modal="true"]').forEach((el) => {
      if (shown(el, win.getComputedStyle(el)) && !holdsContent(el)) doomed.add(el);
    });
    // A backdrop: a fixed layer above the page that covers (nearly) all of the view.
    // Only beside an open dialog or a lock: else it is the page's own (a fixed background).
    const locked = roots.some((el) => {
      const s = win.getComputedStyle(el);
      return s.overflowY === "hidden" || s.overflowY === "clip" || s.pointerEvents === "none"
        || (el === doc.body && s.position === "fixed");
    });
    if (doomed.size > 0 || locked) {
      doc.body.querySelectorAll("*").forEach((el) => {
        const style = win.getComputedStyle(el);
        if (style.position !== "fixed" || parseInt(style.zIndex, 10) < 0) return;
        if (shown(el, style) && coversView(el) && !holdsContent(el)) doomed.add(el);
      });
    }
    // Removed here, where no script runs to close it; the capture hides it.
    doomed.forEach((el) => el.remove());
  }

  const lockedByPopUp =
    doomed.size > 0 || roots.some((el) => win.getComputedStyle(el).pointerEvents === "none");
  if (!lockedByPopUp) return { removed: 0, unlocked: 0 };
  let unlocked = 0;
  for (const el of roots) {
    const style = win.getComputedStyle(el);
    const fix = (prop: string, value: string) => {
      el.style.setProperty(prop, value, "important");
      unlocked += 1;
    };
    if (style.overflowY === "hidden" || style.overflowY === "clip") fix("overflow-y", "auto");
    if (style.pointerEvents === "none") fix("pointer-events", "auto");
    if (style.userSelect === "none") fix("user-select", "text");
    if (el === doc.body && style.position === "fixed") {
      fix("position", "static");
      el.style.removeProperty("top");
    }
  }
  return { removed: doomed.size, unlocked };
}

/** Avoid SecurityError when an iframe has navigated cross-origin before cleanup. */
export function safeRemoveEventListener(
  target: EventTarget | null | undefined,
  type: string,
  listener: EventListenerOrEventListenerObject,
  options?: boolean | AddEventListenerOptions,
): void {
  try {
    target?.removeEventListener(type, listener, options);
  } catch {
    // Listener is discarded with the frame; nothing to clean up.
  }
}
