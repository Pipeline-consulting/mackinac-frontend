/**
 * Attorney General opinion constants (PIP-1059).
 *
 * The opinions on michigan.gov are informational copies; the official version
 * is the signed opinion on file with the Department of Attorney General. The
 * backend puts that caveat in the model's context, but a model can choose not
 * to repeat it — Brian's staging review saw it appear on some turns and not
 * others. Rendering it here makes it deterministic.
 *
 * Two forms (PIP-1637): the document page shows the full disclaimers in a
 * box; chat shows one short grey note per notice under the answer (a note can
 * wrap). Both keep every legal point, which agOpinions.test.ts checks.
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

/** The short forms shown under a chat answer. Plural, since one answer can link several opinions. */
export const AG_OPINION_CHAT_NOTE =
  'Informational copies from michigan.gov, not the signed official opinions. ' +
  'AG opinions interpret law; they are not enacted law or a Mackinac Center position.';

export const AG_HISTORICAL_CHAT_NOTE =
  'Historical AG reports (1838–1962) are informational copies, not current michigan.gov opinions or a Mackinac Center position.';

type AgSource = {
  id?: unknown;
  url?: unknown;
  metadata?: {
    id?: unknown;
    url?: unknown;
    source?: string;
    is_historical?: boolean | string;
  } | null;
} | null;

/** The document id in a link: /regulation/<id>, /document/<id> or ?doc_id=<id> (raw or `&amp;`-escaped). */
const DOC_ID_IN_LINK = /(?:\/(?:regulation|document)\/|[?&;]doc_id=)([\w-]+)/g;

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

export type AgNotices = { current: boolean; historical: boolean };

const NO_NOTICES: AgNotices = { current: false, historical: false };

/** Document id → which kinds of AG opinion carry it. */
type AgKindsById = Map<string, AgNotices>;

/** Add the AG opinions among `sources` to `kinds`, by every id they can be linked by. */
function addAgSources(kinds: AgKindsById, sources: unknown): void {
  if (!Array.isArray(sources)) return;
  for (const source of sources as AgSource[]) {
    if (source?.metadata?.source !== AG_OPINIONS_SOURCE) continue;
    const historical = isHistoricalAgRecord(source.metadata);
    for (const id of sourceDocIds(source)) {
      const known = kinds.get(id) ?? NO_NOTICES;
      kinds.set(id, { current: known.current || !historical, historical: known.historical || historical });
    }
  }
}

/** The notices for the AG opinions an answer links to, among those `kinds` knows. */
function noticesFor(answer: unknown, kinds: AgKindsById): AgNotices {
  if (kinds.size === 0) return NO_NOTICES;
  let current = false;
  let historical = false;
  for (const id of docIdsLinkedIn(answer)) {
    const kind = kinds.get(id);
    if (!kind) continue;
    current ||= kind.current;
    historical ||= kind.historical;
  }
  return current || historical ? { current, historical } : NO_NOTICES;
}

/**
 * Which notices an answer needs: one for each kind of AG opinion it links to. A
 * retrieved opinion it does not link to needs none. `sources` is what describes
 * the linked documents.
 */
export function agOpinionNotices(answer: unknown, sources: unknown): AgNotices {
  const kinds: AgKindsById = new Map();
  addAgSources(kinds, sources);
  return noticesFor(answer, kinds);
}

/**
 * The notices for each message of a chat. An answer can link an opinion an earlier
 * turn retrieved (the model sees the earlier answers, but each turn's sources hold
 * only what that turn searched), so every answer is read against the sources of
 * the conversation up to and including it. This runs on every streamed token, so
 * each source is read once, into one lookup that grows turn by turn.
 */
export function agOpinionNoticesByMessage(
  messages: ReadonlyArray<{ id: string; content?: unknown; sources?: unknown }>
): Map<string, AgNotices> {
  const notices = new Map<string, AgNotices>();
  const kinds: AgKindsById = new Map();
  for (const message of messages) {
    addAgSources(kinds, message.sources);
    notices.set(message.id, noticesFor(message.content, kinds));
  }
  return notices;
}

type HistoricalLike = {
  is_historical?: boolean | string;
  document_type?: string;
} | null | undefined;

/** One check for the document page and the chat notes. */
export function isHistoricalAgRecord(doc: HistoricalLike): boolean {
  if (!doc) return false;
  if (doc.is_historical === true || doc.is_historical === 'true') return true;
  return doc.document_type === 'ag_historical_report';
}
