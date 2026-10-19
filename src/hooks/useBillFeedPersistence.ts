import { useEffect, useRef, useState } from "react";
import {
  useBillFeedState,
  useBillFeedViews,
  useSaveBillFeedState,
} from "@/hooks/useBillFeedViews";
import {
  applyFeedQuery,
  canonicalFeedQuery,
  hasFeedParams,
} from "@/lib/billFeedQuery";

type Phase = "loading" | "restoring" | "ready";

/**
 * Keeps the feed's filters, sort and search across visits.
 *
 * Opening the feed with none of them in the URL restores what the user last had.
 * The default view is used only when nothing was ever saved; otherwise it is
 * where the Clear buttons go. A URL that names any feed param is shown as-is, so
 * shared links and deep links behave as before; `bill_id` is never touched.
 *
 * Only changes the user makes on this visit are saved. Landing on a link (e.g.
 * Backfill's `/feed?cycle=…`) must not replace the remembered filters, so the
 * URL the visit starts on is the baseline, not something to save.
 *
 * Returns `true` once the URL is settled and the feed can fetch. Until then the
 * page should not query bills, or it would flash the unfiltered list first.
 */
export function useBillFeedPersistence(
  searchParams: URLSearchParams,
  updateParams: (mutate: (params: URLSearchParams) => void) => void
): boolean {
  const state = useBillFeedState();
  const views = useBillFeedViews();
  const save = useSaveBillFeedState();
  const [phase, setPhase] = useState<Phase>("loading");
  const lastSaved = useRef("");
  const update = useRef(updateParams);
  update.current = updateParams;

  const current = canonicalFeedQuery(searchParams);
  const bare = !hasFeedParams(searchParams);
  // A failed load counts as loaded: the feed must work without persistence.
  const loaded = !state.isPending && !state.isFetching && !views.isPending;

  useEffect(() => {
    if (phase !== "loading" || !loaded) return;

    // `undefined` means the read failed, so what was saved is unknown. Restoring
    // nothing (not even the default view) keeps the stored filters intact.
    // `??`, not `||`: a saved "" means the user cleared everything on purpose.
    const defaultQuery = views.data?.find((view) => view.isDefault)?.query;
    const target =
      state.data === undefined
        ? ""
        : canonicalFeedQuery(state.data ?? defaultQuery ?? "");
    if (!bare || !target) {
      lastSaved.current = current;
      setPhase("ready");
      return;
    }
    update.current((params) => applyFeedQuery(params, target));
    setPhase("restoring");
  }, [phase, loaded, bare, current, state.data, views.data]);

  // Hold the feed back until the URL carries the restored query. Any non-empty
  // query ends the wait, so a click that lands first cannot leave it stuck.
  useEffect(() => {
    if (phase === "restoring" && current !== "") {
      lastSaved.current = current;
      setPhase("ready");
    }
  }, [phase, current]);

  useEffect(() => {
    if (phase !== "ready" || current === lastSaved.current) return;
    lastSaved.current = current;
    void save(current);
  }, [phase, current, save]);

  return phase === "ready";
}
