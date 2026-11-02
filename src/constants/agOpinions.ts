/**
 * Attorney General opinion constants (PIP-1059).
 *
 * The opinions on michigan.gov are informational copies; the official version
 * is the signed opinion on file with the Department of Attorney General. The
 * backend puts that caveat in the model's context, but a model can choose not
 * to repeat it — Brian's staging review saw it appear on some turns and not
 * others. Rendering it here makes it deterministic.
 *
 * The notice follows the opinions the answer itself links to, not the ones the
 * search retrieved: an AG opinion that is only in the Sources list does not
 * trigger it (PIP-1418).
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

type AgSource = {
  id?: unknown;
  url?: unknown;
  metadata?: {
    id?: unknown;
    url?: unknown;
    source?: string;
    is_historical?: boolean | string;
    document_type?: string;
  } | null;
} | null;

function sourceMetadata(source: unknown): AgSource {
  return (source as AgSource) ?? null;
}

/** The document id in a link: /regulation/<id>, /document/<id> or ?doc_id=<id>. */
const DOC_ID_IN_LINK = /(?:\/(?:regulation|document)\/|[?&]doc_id=)([\w-]+)/g;

/** Ids of the documents a text links to, whether as a markdown link, an anchor or a bare URL. */
function docIdsLinkedIn(text: unknown): Set<string> {
  if (typeof text !== 'string') return new Set();
  return new Set([...text.matchAll(DOC_ID_IN_LINK)].map((match) => match[1]));
}

/** Every id a chat source can be linked by: its id, its metadata id, and the pages it opens. */
function sourceDocIds(source: AgSource): string[] {
  const direct = [source?.id, source?.metadata?.id].filter((id): id is string => typeof id === 'string' && id !== '');
  const urls = [source?.url, source?.metadata?.url].filter((url): url is string => typeof url === 'string');
  return [...direct, ...urls.flatMap((url) => [...docIdsLinkedIn(url)])];
}

/** The AG opinions an answer links to. A retrieved one it does not link to is left out. */
function citedAgSources(answer: unknown, sources: unknown): NonNullable<AgSource>[] {
  if (!Array.isArray(sources)) return [];
  const linked = docIdsLinkedIn(answer);
  if (linked.size === 0) return [];
  return sources
    .map(sourceMetadata)
    .filter((source): source is NonNullable<AgSource> => source?.metadata?.source === AG_OPINIONS_SOURCE)
    .filter((source) => sourceDocIds(source).some((id) => linked.has(id)));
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

/** The answer cites a current michigan.gov opinion, not one of the 1838–1962 bound reports. */
export function citesCurrentAgOpinion(answer: unknown, sources: unknown): boolean {
  return citedAgSources(answer, sources).some((source) => !isHistoricalAgRecord(source.metadata));
}

/** The answer cites a letter or book from the 1838–1962 bound reports. */
export function citesHistoricalAgOpinion(answer: unknown, sources: unknown): boolean {
  return citedAgSources(answer, sources).some((source) => isHistoricalAgRecord(source.metadata));
}
