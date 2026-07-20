import { useMemo, useEffect } from 'react';
import { highlightSearchTerm, countSearchMatches, scrollToMatch } from '@/utils/textHighlighter';

interface MACDocumentFormatterProps {
  content: string;
  title?: string;
  ruleStart?: string;
  ruleEnd?: string;
  searchQuery?: string;
  currentMatchIndex?: number;
  onMatchesFound?: (count: number) => void;
}

function formatMacCodeRange(ruleStart?: string, ruleEnd?: string): string {
  const start = (ruleStart || '').trim();
  const end = (ruleEnd || '').trim();
  if (!start && !end) return '';
  if (start && end && start !== end) return `${start} to ${end}`;
  return start || end;
}

function isHtmlContent(value: string): boolean {
  const trimmed = value.trim();
  return trimmed.length > 0 && trimmed.startsWith("<") && trimmed.includes(">");
}

function stripHtmlTags(html: string): string {
  return html.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
}

function highlightInHtml(html: string, searchQuery: string, currentMatchIndex: number): string {
  if (!searchQuery) return html;
  const escapedQuery = searchQuery.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  let matchCounter = 0;
  return html.replace(/(<[^>]*>)|([^<]+)/g, (match, tag, text) => {
    if (tag) return tag;
    if (!text) return match;
    const regex = new RegExp(`(${escapedQuery})`, 'gi');
    return text.replace(regex, (m: string) => {
      const idx = matchCounter++;
      const isActive = idx === currentMatchIndex;
      return `<mark data-search-match="${idx}" class="${isActive ? 'bg-amber-400 dark:bg-amber-600' : 'bg-yellow-200 dark:bg-yellow-900'}">${m}</mark>`;
    });
  });
}

export function MACDocumentFormatter({
  content,
  title,
  ruleStart,
  ruleEnd,
  searchQuery = "",
  currentMatchIndex = 0,
  onMatchesFound,
}: MACDocumentFormatterProps) {
  const htmlMode = !!(content && isHtmlContent(content));
  const macCodeRange = formatMacCodeRange(ruleStart, ruleEnd);

  const parsedContent = useMemo(() => {
    if (htmlMode) return { headerLines: [], body: '' };
    const rawLines = content.split(/\r?\n/);
    let index = 0;
    while (index < rawLines.length && !rawLines[index].trim()) {
      index += 1;
    }

    const headerLines: string[] = [];
    const isAllCaps = (line: string) =>
      line === line.toUpperCase() && /[A-Z]/.test(line) && line.length <= 120;

    let cursor = index;
    while (cursor < rawLines.length) {
      const trimmed = rawLines[cursor].trim();
      if (!trimmed) {
        cursor += 1;
        break;
      }
      if (!isAllCaps(trimmed)) {
        break;
      }
      headerLines.push(trimmed);
      cursor += 1;
    }

    const bodyStart = headerLines.length ? cursor : index;
    const body = rawLines.slice(bodyStart).join('\n').trim();

    return { headerLines, body };
  }, [content, htmlMode]);

  // Count matches when search query changes
  useEffect(() => {
    if (!searchQuery || !content) {
      onMatchesFound?.(0);
      return;
    }

    if (htmlMode) {
      onMatchesFound?.(countSearchMatches(stripHtmlTags(content), searchQuery));
      return;
    }

    const headerMatches = parsedContent.headerLines.reduce(
      (total, line) => total + countSearchMatches(line, searchQuery),
      0
    );
    const titleMatches = parsedContent.headerLines.length ? 0 : countSearchMatches(title || '', searchQuery);
    const contentMatches = countSearchMatches(parsedContent.body, searchQuery);
    onMatchesFound?.(headerMatches + titleMatches + contentMatches);
  }, [searchQuery, content, title, onMatchesFound, parsedContent, htmlMode]);

  // Scroll to current match when it changes
  useEffect(() => {
    if (searchQuery && currentMatchIndex >= 0) {
      // Small delay to ensure DOM is updated
      const timer = setTimeout(() => {
        scrollToMatch(currentMatchIndex);
      }, 50);
      return () => clearTimeout(timer);
    }
  }, [currentMatchIndex, searchQuery]);

  // Track match offset for each element
  const formattedContent = useMemo(() => {
    if (!parsedContent.body && !parsedContent.headerLines.length) return null;

    const headerMatchCount = parsedContent.headerLines.reduce(
      (total, line) => total + countSearchMatches(line, searchQuery),
      0
    );
    const titleMatchCount = parsedContent.headerLines.length ? 0 : countSearchMatches(title || '', searchQuery);
    let runningMatchOffset = headerMatchCount + titleMatchCount;

    // Split content into paragraphs
    const rawParagraphs = parsedContent.body.split(/\n\n+/).filter(p => p.trim());

    // Merge consecutive paragraphs that are fragments of the same numbered list.
    // The API sometimes inserts \n\n between list items like (12), (14), (15),
    // causing each to become its own paragraph. splitInlineList() needs 2+ markers
    // in a single paragraph to detect a list, so we consolidate them here first.
    const markerPattern = /^\([0-9a-z]+\)/i;
    const sentenceEnding = /[.!?]\s*$/;
    const listCueEnding = /[:;]\s*$|,\s+and\s*$|;\s+and\s*$/i;

    const isMarkerStart = (text: string) => markerPattern.test(text);
    const isJoiner = (text: string) => /^(,|;|\.|,?\s*(and|or))$/i.test(text.trim());
    const isRuleHeader = (text: string) => /^R\s+\d+(?:\.\d+)*\b/i.test(text);
    const isAllCapsHeading = (text: string) =>
      text === text.toUpperCase() && /[A-Z]/.test(text) && text.length <= 120;

    const shouldMergeLeadIn = (text: string, next?: string) => {
      if (!next || !isMarkerStart(next)) return false;
      if (isRuleHeader(text) || isAllCapsHeading(text) || /^History:/i.test(text)) {
        return false;
      }
      if (listCueEnding.test(text)) return true;
      return !sentenceEnding.test(text);
    };

    const paragraphs: string[] = [];
    let i = 0;
    while (i < rawParagraphs.length) {
      const current = rawParagraphs[i].trim();
      if (!current) {
        i += 1;
        continue;
      }

      const next = rawParagraphs[i + 1]?.trim();

      if (shouldMergeLeadIn(current, next)) {
        const merged = [current];
        let j = i + 1;
        while (j < rawParagraphs.length) {
          const candidate = rawParagraphs[j].trim();
          if (isMarkerStart(candidate) || isJoiner(candidate)) {
            merged.push(candidate);
            j += 1;
            continue;
          }
          break;
        }
        paragraphs.push(merged.join(' '));
        i = j;
        continue;
      }

      if (isMarkerStart(current)) {
        const merged = [current];
        let j = i + 1;
        while (j < rawParagraphs.length) {
          const candidate = rawParagraphs[j].trim();
          if (isMarkerStart(candidate) || isJoiner(candidate)) {
            merged.push(candidate);
            j += 1;
            continue;
          }
          break;
        }
        if (merged.length > 1) {
          paragraphs.push(merged.join(' '));
          i = j;
          continue;
        }
      }

      paragraphs.push(current);
      i += 1;
    }

    // Helper to parse inline markdown (bold) with search highlighting
    const parseInlineMarkdown = (text: string, offset: number): React.ReactNode => {
      const parts = text.split(/(\*\*[^*]+\*\*)/g);
      let internalOffset = offset;

      return parts.map((part, i) => {
        if (part.startsWith('**') && part.endsWith('**')) {
          const boldText = part.slice(2, -2);
          const boldMatchCount = countSearchMatches(boldText, searchQuery);
          const boldOffset = internalOffset;
          internalOffset += boldMatchCount;
          return (
            <strong key={i}>
              {searchQuery ? highlightSearchTerm(boldText, searchQuery, boldOffset, currentMatchIndex) : boldText}
            </strong>
          );
        }
        const partMatchCount = countSearchMatches(part, searchQuery);
        const partOffset = internalOffset;
        internalOffset += partMatchCount;
        return searchQuery ? highlightSearchTerm(part, searchQuery, partOffset, currentMatchIndex) : part;
      });
    };

    const normalizeWhitespace = (text: string) =>
      text.replace(/\s*\n\s*/g, ' ').replace(/\s{2,}/g, ' ').trim();

    const splitInlineMarkers = (text: string) => {
      const markerRegex = /(History:|\bR\s+\d+(?:\.\d+)*\b)/i;
      const match = text.match(markerRegex);
      if (!match || match.index === undefined) {
        return { mainText: text, blocks: [] as Array<{ type: 'history' | 'rule' | 'page' | 'text'; text: string }> };
      }

      const mainText = text.slice(0, match.index).trim();
      let remainder = text.slice(match.index).trim();
      const blocks: Array<{ type: 'history' | 'rule' | 'page' | 'text'; text: string }> = [];

      while (remainder) {
        if (/^History:/i.test(remainder)) {
          const historyMatch = remainder.match(/^History:\s*([\s\S]*?)(?=\bR\s+\d+(?:\.\d+)*\b|\bPage\s+\d+\b|$)/i);
          if (historyMatch) {
            const fullText = `History: ${historyMatch[1].trim()}`.trim();
            blocks.push({ type: 'history', text: fullText });
            remainder = remainder.slice(historyMatch[0].length).trim();
            continue;
          }
        }

        const ruleMatch = remainder.match(/^(R\s+\d+(?:\.\d+)*\b[\s\S]*?)(?=\bHistory:|$)/i);
        if (ruleMatch) {
          blocks.push({ type: 'rule', text: ruleMatch[1].trim() });
          remainder = remainder.slice(ruleMatch[0].length).trim();
          continue;
        }

        blocks.push({ type: 'text', text: remainder });
        break;
      }

      return { mainText, blocks };
    };

    const splitInlineList = (text: string) => {
      const markerRegex = /\([0-9a-z]+\)/gi;
      const matches = Array.from(text.matchAll(markerRegex));
      if (matches.length < 2) return null;

      const isValidMarker = (marker: string) => {
        const value = marker.slice(1, -1).toLowerCase();
        if (/^[a-z]$/.test(value)) return true;
        if (/^(i|ii|iii|iv|v|vi|vii|viii|ix|x|xi|xii|xiii|xiv|xv|xvi|xvii|xviii|xix|xx)$/.test(value)) return true;
        return /^\d{1,2}$/.test(value);
      };

      const validMarkers = matches
        .map(match => ({ marker: match[0], index: match.index ?? 0 }))
        .filter(match => isValidMarker(match.marker));

      if (validMarkers.length < 2) return null;

      const firstMarker = validMarkers[0];
      const leadIn = text.slice(0, firstMarker.index).trim();
      const leadInListCue = /:\s*$|\b(as follows|following)\s*:?$/i;
      const referenceLeadIn = /\b(subrule|subrules|subsection|subsections|section|sections|paragraph|paragraphs|clause|clauses|part|parts|item|items|subpart|subparts)\b/i;

      const listRegex = /\((?:[a-z]|\d{1,2}|i|ii|iii|iv|v|vi|vii|viii|ix|x|xi|xii|xiii|xiv|xv|xvi|xvii|xviii|xix|xx)\)/gi;

      const listText = text.slice(firstMarker.index);
      const listMatches = Array.from(listText.matchAll(listRegex));

      const items = listMatches
        .map((match, i) => {
          const marker = match[0];
          const start = (match.index ?? 0) + marker.length;
          const end = i + 1 < listMatches.length ? (listMatches[i + 1].index ?? listText.length) : listText.length;
          const itemText = listText.slice(start, end).trim();
          return { marker, text: itemText };
        })
        .filter(item => item.text);

      if (items.length < 2) return null;

      const isTrivialItemText = (value: string) => {
        const trimmed = value.trim();
        if (!trimmed) return true;
        return /^([,.;]|,?\s*(and|or))$/i.test(trimmed);
      };

      const substantiveItems = items.filter(item => !isTrivialItemText(item.text));

      // Avoid turning inline references like "subrules (1) and (2)" into lists.
      if (leadIn && referenceLeadIn.test(leadIn) && !leadInListCue.test(leadIn)) {
        return null;
      }

      if (leadIn && !leadInListCue.test(leadIn) && substantiveItems.length <= 1) {
        return null;
      }

      return { leadIn, items };
    };

    const splitRuleHeader = (text: string) => {
      const ruleMatch = text.match(/^(R\s+\d+(?:\.\d+)*\b[^.]*\.)\s*(.+)?/i);
      if (!ruleMatch) return null;
      return {
        header: ruleMatch[1].trim(),
        rest: (ruleMatch[2] || '').trim()
      };
    };

    const renderStandardParagraph = (text: string, offset: number, key: string) => {
      // Detect rule numbers at start of line (e.g., "R 338.1234")
      const ruleNumberMatch = text.match(/^(R\s+\d+(?:\.\d+)*)/);
      if (ruleNumberMatch) {
        const ruleNum = ruleNumberMatch[1];
        const rest = text.substring(ruleNum.length).trim();
        const ruleNumMatchCount = countSearchMatches(ruleNum, searchQuery);

        return (
          <p key={key} className="legal-paragraph legal-rule-number">
            <span className="legal-section-number">
              {searchQuery ? highlightSearchTerm(ruleNum, searchQuery, offset, currentMatchIndex) : ruleNum}
            </span>
            {rest && <span className="ml-2">{parseInlineMarkdown(rest, offset + ruleNumMatchCount)}</span>}
          </p>
        );
      }

      // Detect numbered items like "(1)", "(a)", "(i)"
      const numberedMatch = text.match(/^(\([0-9a-z]+\))\s*(.+)/i);
      if (numberedMatch) {
        const number = numberedMatch[1];
        const itemText = numberedMatch[2];
        const indent = number.match(/\([0-9]+\)/) ? 'legal-indent-1' : 'legal-indent-2';
        const numberMatchCount = countSearchMatches(number, searchQuery);

        return (
          <p key={key} className={`legal-paragraph ${indent}`}>
            <span className="legal-section-number">{number}</span>
            <span className="ml-2">{parseInlineMarkdown(itemText, offset + numberMatchCount)}</span>
          </p>
        );
      }

      // Detect section headings (ALL CAPS lines)
      if (text === text.toUpperCase() && text.length < 100 && /[A-Z]/.test(text)) {
        return (
          <h3 key={key} className="legal-heading-section">
            {searchQuery ? highlightSearchTerm(text, searchQuery, offset, currentMatchIndex) : text}
          </h3>
        );
      }

      // Regular paragraph - parse markdown
      return (
        <p key={key} className="legal-paragraph">
          {parseInlineMarkdown(text, offset)}
        </p>
      );
    };

    const stripPageMarkers = (text: string) => text.replace(/\bPage\s+\d+\b/gi, '').trim();

    return paragraphs.flatMap((paragraph, index) => {
      const trimmedParagraph = paragraph.trim();
      if (!trimmedParagraph) return [];

      const normalized = stripPageMarkers(normalizeWhitespace(trimmedParagraph));
      if (!normalized) return [];

      const { mainText, blocks } = splitInlineMarkers(normalized);
      const nodes: React.ReactNode[] = [];

      const renderInlineListBlock = (text: string, keyPrefix: string) => {
        const ruleHeader = splitRuleHeader(text);
        if (ruleHeader) {
          const headerMatchCount = countSearchMatches(ruleHeader.header, searchQuery);
          const headerOffset = runningMatchOffset;
          runningMatchOffset += headerMatchCount;

          const headerNode = renderStandardParagraph(ruleHeader.header, headerOffset, `${keyPrefix}-rule-header`);
          if (!ruleHeader.rest) {
            return [headerNode];
          }

          const restNodes = renderInlineListBlock(ruleHeader.rest, `${keyPrefix}-rule-rest`);
          return [headerNode, ...restNodes];
        }

        const inlineList = splitInlineList(text);
        if (!inlineList) {
          const paragraphMatchCount = countSearchMatches(text, searchQuery);
          const currentOffset = runningMatchOffset;
          runningMatchOffset += paragraphMatchCount;
          return [renderStandardParagraph(text, currentOffset, keyPrefix)];
        }

        const listNodes: React.ReactNode[] = [];

        if (inlineList.leadIn) {
          const leadInOffset = runningMatchOffset;
          const leadInMatchCount = countSearchMatches(inlineList.leadIn, searchQuery);
          runningMatchOffset += leadInMatchCount;
          listNodes.push(renderStandardParagraph(inlineList.leadIn, leadInOffset, `${keyPrefix}-lead`));
        }

        if (inlineList.items.length) {
          listNodes.push(
            <ul key={`${keyPrefix}-list`} className="legal-list">
              {inlineList.items.map((item, itemIndex) => {
                const markerMatchCount = countSearchMatches(item.marker, searchQuery);
                const itemTextMatchCount = countSearchMatches(item.text, searchQuery);
                const itemOffset = runningMatchOffset;
                runningMatchOffset += markerMatchCount + itemTextMatchCount;

                return (
                  <li key={`${keyPrefix}-item-${itemIndex}`} className="legal-list-item">
                    <span className="legal-list-marker">
                      {searchQuery ? highlightSearchTerm(item.marker, searchQuery, itemOffset, currentMatchIndex) : item.marker}
                    </span>
                    <span className="legal-list-text">
                      {parseInlineMarkdown(item.text, itemOffset + markerMatchCount)}
                    </span>
                  </li>
                );
              })}
            </ul>
          );
        }

        return listNodes;
      };

      if (mainText) {
        nodes.push(...renderInlineListBlock(mainText, `${index}`));
      }

      blocks.forEach((block, blockIndex) => {
        if (block.type === 'history') {
          const blockMatchCount = countSearchMatches(block.text, searchQuery);
          const blockOffset = runningMatchOffset;
          runningMatchOffset += blockMatchCount;
          nodes.push(
            <p key={`${index}-history-${blockIndex}`} className="legal-history">
              {searchQuery ? highlightSearchTerm(block.text, searchQuery, blockOffset, currentMatchIndex) : block.text}
            </p>
          );
          return;
        }

        if (block.type === 'rule') {
          nodes.push(...renderInlineListBlock(block.text, `${index}-rule-${blockIndex}`));
          return;
        }

        nodes.push(...renderInlineListBlock(block.text, `${index}-text-${blockIndex}`));
      });

      return nodes;
    });
  }, [parsedContent, searchQuery, currentMatchIndex, title]);

  // Calculate title offset (always 0 for title)
  const titleElement = useMemo(() => {
    if (parsedContent.headerLines.length > 0) {
      let headerOffset = 0;
      return (
        <div className="legal-heading-stack">
          {parsedContent.headerLines.map((line, index) => {
            const lineOffset = headerOffset;
            headerOffset += countSearchMatches(line, searchQuery);
            return (
              <h2 key={index} className="legal-heading-main">
                {searchQuery ? highlightSearchTerm(line, searchQuery, lineOffset, currentMatchIndex) : line}
              </h2>
            );
          })}
        </div>
      );
    }

    if (!title) return null;
    return (
      <h2 className="legal-heading-main">
        {searchQuery ? highlightSearchTerm(title, searchQuery, 0, currentMatchIndex) : title}
      </h2>
    );
  }, [parsedContent, title, searchQuery, currentMatchIndex]);

  const macRangeHeader = macCodeRange ? (
    <div className="legal-content legal-html-content mb-2">
      <div className="excerpt" style={{ textAlign: 'center', fontWeight: 'bold' }}>
        <h1 className="h3">{macCodeRange}</h1>
      </div>
    </div>
  ) : null;
  const rangeAlreadyPresent =
    !!macCodeRange && content.toLowerCase().includes(macCodeRange.toLowerCase());

  if (htmlMode) {
    const responsiveHtml = content.replace(
      /(<[^>]+)style\s*=\s*["']([^"']*)["']/gi,
      (_match, tag, styles) => {
        const cleaned = styles
          .replace(/\b(width|min-width)\s*:\s*[^;]+;?/gi, '')
          .trim();
        return cleaned ? `${tag}style="${cleaned}"` : tag;
      }
    );
    const displayHtml = searchQuery
      ? highlightInHtml(responsiveHtml, searchQuery, currentMatchIndex)
      : responsiveHtml;

    return (
      <div className="legal-document">
        {!rangeAlreadyPresent && macRangeHeader}
        <div
          className="legal-content legal-html-content min-w-0"
          dangerouslySetInnerHTML={{ __html: displayHtml }}
        />
      </div>
    );
  }

  return (
    <div className="legal-document">
      {!rangeAlreadyPresent && macRangeHeader}
      {titleElement}
      <div className="legal-content">
        {formattedContent}
      </div>
    </div>
  );
}
