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

export const AG_HISTORICAL_DISCLAIMER =
  'Informational copy from a historical bound report of the Michigan Attorney General, ' +
  '1838–1962. It is not a current opinion from michigan.gov, and it is not a Mackinac ' +
  'Center position.';

type AgSource = { metadata?: { source?: string; is_historical?: boolean | string } } | null;

function sourceMetadata(source: unknown): AgSource {
  return (source as AgSource) ?? null;
}

type HistoricalLike = {
  is_historical?: boolean | string;
  document_type?: string;
} | null | undefined;

/** One check for the document page and the chat banners. */
export function isHistoricalAgRecord(doc: HistoricalLike): boolean {
  if (!doc) return false;
  if (doc.is_historical === true || doc.is_historical === 'true') return true;
  return doc.document_type === 'ag_historical_report';
}

/** A current michigan.gov opinion, not one of the 1838–1962 bound reports. */
export function citesCurrentAgOpinion(sources: unknown): boolean {
  if (!Array.isArray(sources)) return false;
  return sources.some((source) => {
    const meta = sourceMetadata(source)?.metadata;
    return meta?.source === AG_OPINIONS_SOURCE && !isHistoricalAgRecord(meta);
  });
}

/** A letter or book from the 1838–1962 bound reports. */
export function citesHistoricalAgOpinion(sources: unknown): boolean {
  if (!Array.isArray(sources)) return false;
  return sources.some((source) => {
    const meta = sourceMetadata(source)?.metadata;
    return meta?.source === AG_OPINIONS_SOURCE && isHistoricalAgRecord(meta);
  });
}
