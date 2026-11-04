import { Fragment, useEffect, useMemo, type MouseEvent, type ReactNode } from 'react';
import { scrollToMatch } from '@/utils/textHighlighter';
import { findSearchMatches, highlightHtml, type SearchMatch } from '@/utils/htmlSearchHighlight';
import { useMclSectionDocs } from '@/hooks/useMclRefDocs';
import type { MclDocs } from '@/utils/mclReferences';
import {
  MCL_NOT_IN_LIBRARY,
  MCL_XREF_LINK_CLASS,
  MCL_XREF_MISSING_CLASS,
  linkMclReferencesInHtml,
  mclSectionsInHtml,
  mclSectionsInPlainText,
  splitMclReaderText,
} from '@/utils/mclReaderLinks';
import type { OpenReaderDocument } from '@/components/feed/useDocumentTabs';

interface MCLDocumentFormatterProps {
  content: string;
  title?: string;
  actDescription?: string;
  actDocument?: string;
  sectionNumber?: string;
  /** Link the sections the text cites to their records (the side reader, PIP-1381). Off elsewhere. */
  linkReferences?: boolean;
  /** The record being read, so its own citation is not linked to itself. */
  docId?: string;
  /** Opens a cross-referenced section in a tab of the reader (PIP-1381); without it a link opens a browser tab. */
  onOpenDocument?: OpenReaderDocument;
  /** Reports the linked markup, so saved highlights can be put back when it changes. */
  onLinksChange?: (version: string) => void;
  searchQuery?: string;
  currentMatchIndex?: number;
  onMatchesFound?: (count: number) => void;
}

function isHtmlContent(value: string): boolean {
  const trimmed = value.trim();
  return trimmed.length > 0 && /<\s*\/?\s*[a-z][^>]*>/i.test(trimmed);
}

/**
 * Each run of plain text with the search matches inside it marked. A match can
 * run from one run into the next (a phrase through a link); its pieces share the
 * match number.
 */
function markRuns(
  runs: ReadonlyArray<{ text: string }>,
  matches: SearchMatch[],
  currentMatchIndex: number
): ReactNode[][] {
  let runStart = 0;
  let first = 0;
  return runs.map((run) => {
    const runEnd = runStart + run.text.length;
    // Matches are in order; skip those that ended before this run.
    while (first < matches.length && matches[first].end <= runStart) first += 1;
    const nodes: ReactNode[] = [];
    let cursor = runStart;
    for (let m = first; m < matches.length && matches[m].start < runEnd; m += 1) {
      const start = Math.max(matches[m].start, runStart);
      const end = Math.min(matches[m].end, runEnd);
      if (start > cursor) nodes.push(run.text.slice(cursor - runStart, start - runStart));
      nodes.push(
        <mark
          key={m}
          data-search-match={m}
          className={m === currentMatchIndex ? 'bg-amber-400 dark:bg-amber-600' : 'bg-yellow-200 dark:bg-yellow-900'}
        >
          {run.text.slice(start - runStart, end - runStart)}
        </mark>
      );
      cursor = end;
    }
    if (cursor < runEnd) nodes.push(run.text.slice(cursor - runStart));
    runStart = runEnd;
    return nodes;
  });
}

function CitationHeader({
  actDescription,
  actDocument,
  sectionNumber,
}: {
  actDescription?: string;
  actDocument?: string;
  sectionNumber?: string;
}) {
  if (!actDescription && !actDocument && !sectionNumber) return null;

  return (
    <div className="legal-content legal-html-content">
      <div className="excerpt" style={{ textAlign: 'center', fontWeight: 'bold' }}>
        {actDescription && <h1 className="h2">{actDescription}</h1>}
        {actDocument && (
          <>
            <br />
            <h1 className="h3">{actDocument}</h1>
          </>
        )}
        {sectionNumber && (
          <>
            <br />
            <h1 className="h3">MCL {sectionNumber}</h1>
          </>
        )}
      </div>
      <br />
    </div>
  );
}

const NO_SECTIONS: string[] = [];
const NO_DOCS: MclDocs = new Map();

export function MCLDocumentFormatter({
  content,
  title,
  actDescription,
  actDocument,
  sectionNumber,
  linkReferences = false,
  docId,
  onOpenDocument,
  onLinksChange,
  searchQuery = '',
  currentMatchIndex = 0,
  onMatchesFound,
}: MCLDocumentFormatterProps) {
  const isHtml = isHtmlContent(content);

  // Cross-references (PIP-1381): the sections this text cites are looked up once
  // for the session, then linked in place of the plain citation.
  const sections = useMemo(() => {
    if (!linkReferences || !content) return NO_SECTIONS;
    return isHtml ? mclSectionsInHtml(content) : mclSectionsInPlainText(content);
  }, [content, isHtml, linkReferences]);
  const looked = useMclSectionDocs(sections);
  const mclDocs = linkReferences ? looked : NO_DOCS;
  const linkedHtml = useMemo(() => {
    if (!isHtml) return '';
    if (!linkReferences) return content;
    return linkMclReferencesInHtml(content, mclDocs, { sectionNumber, docId });
  }, [content, isHtml, linkReferences, mclDocs, sectionNumber, docId]);
  // Linking off keeps the text whole; it is not run through the reference splitter.
  const textRuns = useMemo(() => {
    if (isHtml || !content) return [];
    if (!linkReferences) return [{ text: content }];
    return splitMclReaderText(content, mclDocs, { sectionNumber, docId });
  }, [content, isHtml, linkReferences, mclDocs, sectionNumber, docId]);

  // Any change to the linked markup, not just to the number of links: a
  // highlight has to be put back even when one link replaces another.
  const linkedVersion = useMemo(
    () =>
      isHtml
        ? linkedHtml
        : textRuns.map((run) => `${run.section ?? ''}\u0000${run.docId ?? ''}\u0000${run.text}`).join('\u0000'),
    [isHtml, linkedHtml, textRuns]
  );

  useEffect(() => {
    if (linkReferences) onLinksChange?.(linkedVersion);
  }, [linkReferences, linkedVersion, onLinksChange]);

  // The count is the number of matches marked on the page, a phrase that runs
  // through a link included.
  const highlighted = useMemo(
    () => (isHtml ? highlightHtml(linkedHtml, searchQuery, currentMatchIndex) : null),
    [isHtml, linkedHtml, searchQuery, currentMatchIndex]
  );
  const textMatches = useMemo(
    () => (isHtml ? [] : findSearchMatches(content || '', searchQuery)),
    [isHtml, content, searchQuery]
  );
  const matchCount = highlighted ? highlighted.count : textMatches.length;
  const markedRuns = useMemo(
    () => markRuns(textRuns, textMatches, currentMatchIndex),
    [textRuns, textMatches, currentMatchIndex]
  );

  useEffect(() => {
    if (!onMatchesFound) return;
    onMatchesFound(matchCount);
  }, [content, searchQuery, matchCount, onMatchesFound]);

  useEffect(() => {
    if (searchQuery) scrollToMatch(currentMatchIndex);
  }, [currentMatchIndex, searchQuery]);

  if (!content) return null;

  const openCrossReference = (event: MouseEvent, id: string, section?: string) => {
    if (!onOpenDocument) return;
    // Keep the browser's own new-tab gestures.
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) return;
    event.preventDefault();
    onOpenDocument({ id, title: section ? `MCL ${section}` : 'MCL' });
  };

  const handleHtmlClick = (event: MouseEvent<HTMLDivElement>) => {
    const link = (event.target as HTMLElement).closest<HTMLAnchorElement>('a[data-mcl-doc]');
    if (!link) return;
    openCrossReference(event, link.dataset.mclDoc ?? '', link.dataset.mclSection);
  };

  const mclLabel = sectionNumber ? `MCL ${sectionNumber}` : '';
  const lowerContent = content.toLowerCase();
  const hasExcerptHeading =
    lowerContent.includes('class="excerpt"') || lowerContent.includes("class='excerpt'");
  const hasActDescription =
    !!actDescription && lowerContent.includes(actDescription.toLowerCase());
  const hasActDocument = !!actDocument && lowerContent.includes(actDocument.toLowerCase());
  const hasMclLabel = !!mclLabel && lowerContent.includes(mclLabel.toLowerCase());
  const actAlreadyInContent =
    hasExcerptHeading || (hasActDescription && hasActDocument);

  // Always surface Act + title + MCL together when we have structured citation fields.
  // If the HTML already has an excerpt with Act info, still inject MCL when missing.
  const showFullCitationHeader =
    !actAlreadyInContent && !!(actDescription || actDocument || sectionNumber);
  const showMclOnlyHeader = actAlreadyInContent && !!sectionNumber && !hasMclLabel;

  if (highlighted) {
    return (
      <div className="legal-document">
        {showFullCitationHeader && (
          <CitationHeader
            actDescription={actDescription}
            actDocument={actDocument}
            sectionNumber={sectionNumber}
          />
        )}
        {showMclOnlyHeader && (
          <CitationHeader sectionNumber={sectionNumber} />
        )}
        <div
          className="legal-content legal-html-content min-w-0"
          onClick={handleHtmlClick}
          dangerouslySetInnerHTML={{ __html: highlighted.html }}
        />
      </div>
    );
  }

  // Plain-text MCL content does not carry excerpt/act headers the HTML path can
  // duplicate, so the showFullCitationHeader / showMclOnlyHeader dedup logic
  // above does not apply — render CitationHeader whenever citation fields exist.
  return (
    <div className="legal-document">
      {(actDescription || actDocument || sectionNumber) && (
        <CitationHeader
          actDescription={actDescription}
          actDocument={actDocument}
          sectionNumber={sectionNumber}
        />
      )}
      {title && <h2 className="legal-heading-main">{title}</h2>}
      <div className="legal-content">
        {/* A new key rebuilds the paragraph when links arrive: a saved highlight
            may already have split its text nodes, which React cannot reconcile. */}
        <p key={linkedVersion} className="legal-paragraph whitespace-pre-line">
          {textRuns.map((run, index) => {
            const shown = markedRuns[index];
            if (!run.section) return <Fragment key={index}>{shown}</Fragment>;
            if (run.docId === null || run.docId === undefined) {
              return (
                <span
                  key={index}
                  className={MCL_XREF_MISSING_CLASS}
                  data-mcl-section={run.section}
                  title={MCL_NOT_IN_LIBRARY}
                  aria-disabled="true"
                >
                  {shown}
                </span>
              );
            }
            return (
              <a
                key={index}
                className={MCL_XREF_LINK_CLASS}
                href={`/regulation/${run.docId}`}
                target="_blank"
                rel="noopener noreferrer"
                data-mcl-doc={run.docId}
                data-mcl-section={run.section}
                onClick={(event) => openCrossReference(event, run.docId as string, run.section)}
              >
                {shown}
              </a>
            );
          })}
        </p>
      </div>
    </div>
  );
}
