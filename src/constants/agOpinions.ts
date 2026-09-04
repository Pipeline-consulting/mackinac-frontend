/**
 * Attorney General opinion constants (PIP-1059).
 *
 * The opinions on michigan.gov are informational copies; the official version
 * is the signed opinion on file with the Department of Attorney General. The
 * backend puts that caveat in the model's context, but a model can choose not
 * to repeat it — Brian's staging review saw it appear on some turns and not
 * others. Rendering it here makes it deterministic.
 *
 * `AG_OPINIONS_SOURCE` must stay byte-identical to
 * `AG_OPINIONS_DISPLAY_SOURCE` in `backend/ag_opinion_constants.py`, which is
 * the value stored in `mackinac_research_docs.source`.
 */
export const AG_OPINIONS_SOURCE = 'Michigan Attorney General Opinions';

export const AG_OPINION_DISCLAIMER =
  'Attorney General opinions shown here are informational copies from michigan.gov. ' +
  'The official version is the signed opinion on file with the Michigan Department of ' +
  'Attorney General. An AG opinion is an interpretation of law, not enacted law, and is ' +
  'not a Mackinac Center position.';

/** True when any cited source in a chat message is an AG opinion. */
export function citesAgOpinion(sources: unknown): boolean {
  if (!Array.isArray(sources)) return false;
  return sources.some(
    (source) =>
      (source as { metadata?: { source?: string } } | null)?.metadata?.source ===
      AG_OPINIONS_SOURCE,
  );
}
