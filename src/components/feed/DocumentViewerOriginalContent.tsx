import { memo, useCallback, useState, type RefObject } from "react";
import { MACDocumentFormatter } from "@/components/MACDocumentFormatter";
import { MCLDocumentFormatter } from "@/components/MCLDocumentFormatter";
import { ConstitutionDocumentFormatter } from "@/components/ConstitutionDocumentFormatter";
import { MackinacArticleFormatter } from "@/components/MackinacArticleFormatter";
import { FiscalAnalysisFormatter } from "@/components/FiscalAnalysisFormatter";
import { BillTextFormatter } from "@/components/BillTextFormatter";
import { AgOpinionFormatter } from "@/components/AgOpinionFormatter";
import { ContentParser } from "@/components/ContentParser";
import { isFiscalAnalysisDocument } from "@/utils/formatFiscalAnalysis";
import { isBillDocument } from "@/utils/formatBillDocument";
import { agOpinionMclSections, historicalAgFormatterFields, isAgOpinionDocument } from "@/utils/formatAgOpinion";
import { HighlightedContent } from "@/components/highlights/HighlightedContent";
import { DocumentLinkWrapper } from "@/components/DocumentLinkWrapper";
import { NonCurrentDocumentBanner } from "@/components/NonCurrentMarker";
import { formatDocumentBySource } from "@/utils/documentFormatter";
import type { OpenReaderDocument } from "@/components/feed/useDocumentTabs";

type FormattedDocument = NonNullable<ReturnType<typeof formatDocumentBySource>>;

interface DocumentViewerOriginalContentProps {
  docId: string;
  formattedDocument: FormattedDocument | null;
  searchQuery: string;
  currentMatchIndex: number;
  contentRef: RefObject<HTMLDivElement>;
  onMatchesFound: (count: number) => void;
  onHighlightMarkClick: (highlightId: string) => void;
  onOpenDocument?: OpenReaderDocument;
}

export const DocumentViewerOriginalContent = memo(function DocumentViewerOriginalContent({
  docId,
  formattedDocument,
  searchQuery,
  currentMatchIndex,
  contentRef,
  onMatchesFound,
  onHighlightMarkClick,
  onOpenDocument,
}: DocumentViewerOriginalContentProps) {
  // Statute links arrive after the text and rebuild its markup; the saved
  // highlights have to be put on the new markup (PIP-1381).
  const [linkVersion, setLinkVersion] = useState('');
  const handleHighlightClick = useCallback(
    (highlightId: string) => onHighlightMarkClick(highlightId),
    [onHighlightMarkClick]
  );

  if (!formattedDocument) {
    return (
      <div className="text-center py-8">
        <p className="text-sm text-muted-foreground">No original documentation available.</p>
      </div>
    );
  }

  return (
    <>
    {/* Outside the highlight and selection area, so no highlight is saved on or placed on it (PIP-1641). */}
    <NonCurrentDocumentBanner document={formattedDocument} />
    <HighlightedContent documentId={docId} onHighlightClick={handleHighlightClick} contentVersion={linkVersion}>
      <div ref={contentRef} className="w-full">
        <DocumentLinkWrapper className="w-full min-w-0 break-words [overflow-wrap:anywhere]">
          {isFiscalAnalysisDocument(formattedDocument) ? (
            <FiscalAnalysisFormatter
              content={formattedDocument.content}
              title={formattedDocument.metadata?.title}
              agency={formattedDocument.raw_data?.agency}
              analysisStage={formattedDocument.raw_data?.analysis_stage}
              analysisDate={formattedDocument.raw_data?.analysis_date}
              bills={formattedDocument.raw_data?.bills}
              publicActs={formattedDocument.raw_data?.public_acts}
              fileUrl={formattedDocument.metadata?.source_url || formattedDocument.raw_data?.file_url}
              pageCount={formattedDocument.raw_data?.page_count}
              session={formattedDocument.raw_data?.session}
              disclaimer={formattedDocument.raw_data?.disclaimer}
              searchQuery={searchQuery}
              currentMatchIndex={currentMatchIndex}
              onMatchesFound={onMatchesFound}
            />
          ) : isBillDocument(formattedDocument) ? (
            <BillTextFormatter
              content={formattedDocument.content}
              title={formattedDocument.metadata?.title}
              billLabel={formattedDocument.raw_data?.bill_label}
              billTitle={formattedDocument.raw_data?.bill_title}
              session={formattedDocument.raw_data?.legislative_cycle}
              versionLabel={formattedDocument.raw_data?.version_label}
              status={formattedDocument.raw_data?.status}
              sponsor={formattedDocument.raw_data?.sponsor}
              billTrackerUrl={formattedDocument.raw_data?.bill_tracker_url}
              searchQuery={searchQuery}
              currentMatchIndex={currentMatchIndex}
              onMatchesFound={onMatchesFound}
            />
          ) : isAgOpinionDocument(formattedDocument) ? (
            <AgOpinionFormatter
              content={formattedDocument.content}
              title={formattedDocument.metadata?.title}
              opinionLabel={formattedDocument.raw_data?.opinion_label}
              year={formattedDocument.raw_data?.year}
              mclSections={agOpinionMclSections(formattedDocument.raw_data)}
              disclaimer={formattedDocument.raw_data?.disclaimer}
              {...historicalAgFormatterFields(formattedDocument.raw_data)}
              searchQuery={searchQuery}
              currentMatchIndex={currentMatchIndex}
              onMatchesFound={onMatchesFound}
            />
          ) : formattedDocument.source === "Michigan Administrative Code" ? (
            <MACDocumentFormatter
              content={formattedDocument.content}
              title={formattedDocument.metadata?.title}
              ruleStart={
                formattedDocument.metadata?.rule_start ||
                formattedDocument.raw_data?.start
              }
              ruleEnd={
                formattedDocument.metadata?.rule_end ||
                formattedDocument.raw_data?.end
              }
              searchQuery={searchQuery}
              currentMatchIndex={currentMatchIndex}
              onMatchesFound={onMatchesFound}
            />
          ) : formattedDocument.source?.toLowerCase().includes("mackinac website") ? (
            <MackinacArticleFormatter
              content={formattedDocument.content}
              title={formattedDocument.metadata?.title}
              authors={formattedDocument.metadata?.authors}
              searchQuery={searchQuery}
              currentMatchIndex={currentMatchIndex}
              onMatchesFound={onMatchesFound}
            />
          ) : formattedDocument.metadata?.article_name || formattedDocument.metadata?.article_title ? (
            <ConstitutionDocumentFormatter
              articleName={formattedDocument.metadata?.article_name}
              articleTitle={formattedDocument.metadata?.article_title}
              title={formattedDocument.metadata?.title}
              content={formattedDocument.content}
              searchQuery={searchQuery}
              currentMatchIndex={currentMatchIndex}
              onMatchesFound={onMatchesFound}
            />
          ) : formattedDocument.source === "Michigan Compiled Laws" ||
            formattedDocument.raw_data?.chapter ||
            formattedDocument.raw_data?.act_info ? (
            <MCLDocumentFormatter
              content={formattedDocument.content}
              title={formattedDocument.metadata?.title}
              actDescription={
                formattedDocument.raw_data?.act_info?.act_description ||
                formattedDocument.raw_data?.act_info?.description
              }
              actDocument={
                formattedDocument.raw_data?.act_info?.act_document ||
                formattedDocument.raw_data?.act_info?.act_number
              }
              sectionNumber={
                formattedDocument.metadata?.section_number ||
                formattedDocument.raw_data?.section_number
              }
              linkReferences
              docId={docId}
              onOpenDocument={onOpenDocument}
              onLinksChange={setLinkVersion}
              searchQuery={searchQuery}
              currentMatchIndex={currentMatchIndex}
              onMatchesFound={onMatchesFound}
            />
          ) : (
            <ContentParser
              content={formattedDocument.content}
              searchQuery={searchQuery}
              currentMatchIndex={currentMatchIndex}
              onMatchesFound={onMatchesFound}
            />
          )}
        </DocumentLinkWrapper>
      </div>
    </HighlightedContent>
    </>
  );
});
