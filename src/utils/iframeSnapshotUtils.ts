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
 * pointer-events none, user-select none, a fixed body or html). The snapshot
 * runs no script, so nothing else can close it; the Free Press "Special offer"
 * left the page unscrollable and its text unselectable. An element that is or
 * holds an <article>/<main>, or holds a quarter of the page's text, is content
 * and stays (a story opened as a modal over a feed is the page). A dialog
 * wrapper with no box of its own (Headless UI) shows through its children. A
 * full-screen iframe, canvas, video or image, or a layer framing one (a
 * document viewer, a map), is the page too, on a page with little text of its
 * own (over an article it is a consent wall drawn in an iframe). A pop-up slid
 * off screen or faded out is closed; one still opening is not (the snapshot
 * replays its slide or fade in), though the page fading or sliding in itself
 * does not open anything. A full-screen layer
 * counts as a backdrop only beside an open dialog or a lock, and at any z-index
 * but a negative one (behind the page). A page with no pop-up keeps its own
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
// Pages whose lock this lifted: the `load` pass must still see them as locked once
// the early pass has (else a pop-up marked as no dialog is never found). Keyed by
// <html>, so it ends with the document. The capture keeps the same on `<html>`.
const liftedLocks = new WeakSet<Element>();

export function releaseSnapshotLocks(
  doc: Document,
  { removePopUps = true }: { removePopUps?: boolean } = {},
): { removed: number; unlocked: number } {
  const win = doc.defaultView;
  if (!win || !doc.body) return { removed: 0, unlocked: 0 };
  const view = { w: win.innerWidth, h: win.innerHeight };
  const pageText = doc.body.innerText.length;
  // Whether a time-based animation running on `n` changes one of `props`. Not a
  // scroll-driven one: it runs for as long as the page does.
  const animates = (n: Element, props: string[]) =>
    n.getAnimations().some(
      (a) =>
        (a.playState === "running" || a.pending) &&
        a.timeline === doc.timeline &&
        a.effect?.getComputedTiming().endTime !== Infinity &&
        // The snapshot's own KeyframeEffect: another window's class, so not `instanceof`.
        ((a.effect as KeyframeEffect | null)?.getKeyframes?.() ?? []).some((k) => props.some((p) => p in k)),
    );
  const shown = (el: Element, style: CSSStyleDeclaration) => {
    const r = el.getBoundingClientRect();
    if (!(r.width > 0 && r.height > 0 && style.display !== "none" && style.visibility !== "hidden")) return false;
    // Still opening: the snapshot replays a pop-up moving in (it or its own fixed box,
    // not the page, which may fade or slide in itself) or a layer fading in.
    let moving = false;
    for (let n: Element | null = el; n && n !== doc.documentElement && !moving; n = n.parentElement) {
      moving = animates(n, ["transform", "translate", "top", "left", "right", "bottom", "inset"]);
      if (win.getComputedStyle(n).position === "fixed") break;
    }
    // A closed pop-up kept in the page: slid off screen, or faded out here or above.
    // With no size yet (a panel still opening), nothing is on screen to test against.
    if (!moving && view.w * view.h > 0 && (r.right <= 0 || r.bottom <= 0 || r.left >= view.w || r.top >= view.h)) {
      return false;
    }
    for (let n: Element | null = el; n && n !== doc.documentElement; n = n.parentElement) {
      if (parseFloat(win.getComputedStyle(n).opacity) === 0 && !animates(n, ["opacity"])) return false;
    }
    return true;
  };
  const coversView = (el: Element) => {
    // A panel still opening has no size: then nothing covers it.
    if (view.w * view.h === 0) return false;
    const r = el.getBoundingClientRect();
    const w = Math.max(0, Math.min(r.right, view.w) - Math.max(r.left, 0));
    const h = Math.max(0, Math.min(r.bottom, view.h) - Math.max(r.top, 0));
    return w * h >= view.w * view.h * 0.8;
  };
  // A full-screen iframe, canvas, video or image is the page itself (a document
  // viewer, a map), and a layer holding one that fills the view is its frame. Not
  // over a page with text of its own: then it is a wall drawn in an iframe (consent).
  const media = "iframe, embed, object, video, canvas, img";
  const holdsContent = (el: Element) => {
    const text = ((el as HTMLElement).innerText ?? "").length;
    return (
      el.matches('article, main, [role="main"]') ||
      el.querySelector('article, main, [role="main"]') !== null ||
      (pageText > 0 && text > pageText * 0.25) ||
      (pageText - text < 500 &&
        coversView(el) &&
        (el.matches(media) || Array.from(el.querySelectorAll(media)).some(coversView)))
    );
  };

  // A dialog wrapper with no box of its own (a relative wrapper whose children are
  // all fixed, as Headless UI renders) shows through what it holds.
  const dialogShown = (el: Element) => {
    const style = win.getComputedStyle(el);
    if (shown(el, style)) return true;
    const r = el.getBoundingClientRect();
    return (
      (r.width === 0 || r.height === 0) &&
      style.display !== "none" &&
      style.visibility !== "hidden" &&
      Array.from(el.querySelectorAll("*")).some((d) => shown(d, win.getComputedStyle(d)))
    );
  };

  const roots = [doc.documentElement, doc.body];
  const doomed = new Set<Element>();
  if (removePopUps) {
    // An open modal dialog: it sits over the page by definition. Not a <dialog open>:
    // a saved showModal() one renders in the flow with no backdrop, and a static one
    // is the page's own notice (the capture uses `dialog:modal`, which no snapshot has).
    doc.querySelectorAll('[aria-modal="true"]').forEach((el) => {
      if (dialogShown(el) && !holdsContent(el)) doomed.add(el);
    });
    // A backdrop: a fixed layer above the page that covers (nearly) all of the view.
    // Only beside an open dialog or a lock: else it is the page's own (a fixed background).
    // The early pass may have lifted the lock already: it still counts.
    const locked = liftedLocks.has(doc.documentElement) || roots.some((el) => {
      const s = win.getComputedStyle(el);
      return s.overflowY === "hidden" || s.overflowY === "clip" || s.pointerEvents === "none"
        || s.position === "fixed";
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
    if (style.overflowY === "hidden" || style.overflowY === "clip") {
      if (el === doc.documentElement) fix("overflow-y", "auto");
      else {
        // <body> must not become a scroll box of its own: beside a set <html> it no
        // longer hands its overflow to the window, so a 100%-high body would scroll
        // inside itself (and print one screen).
        fix("overflow-y", "visible");
        if (style.overflowX !== "visible" && style.overflowX !== "clip") {
          el.style.setProperty("overflow-x", "clip", "important");
        }
      }
    }
    if (style.pointerEvents === "none") fix("pointer-events", "auto");
    if (style.userSelect === "none") fix("user-select", "text");
    if (style.position === "fixed") {
      fix("position", "static");
      el.style.removeProperty("top");
    }
  }
  if (unlocked > 0) liftedLocks.add(doc.documentElement);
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
