import { useEffect, useState } from "react";
import { format } from "date-fns";
import { ExternalLink, Loader2 } from "lucide-react";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ScrollArea } from "@/components/ui/scroll-area";
import { cn } from "@/lib/utils";
import { useBillDetail } from "@/hooks/useBillDetail";
import { BillTextPanel } from "@/components/feed/BillTextPanel";
import { RelevanceBadge } from "@/components/feed/RelevanceBadge";
import {
  STATUS_BADGE_COLORS,
  STATUS_LABELS,
  billDocumentLabel,
  formatCycleLabel,
  impactAreaBadgeClass,
  statusLabel,
  type BillStatusDb,
} from "@/data/bills";

const TIMELINE_STEPS: BillStatusDb[] = [
  "introduced",
  "in_committee",
  "committee_passed",
  "passed_house",
  "passed_senate",
  "enrolled",
  "signed",
];

interface BillDetailSheetProps {
  billId: string | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function BillDetailSheet({ billId, open, onOpenChange }: BillDetailSheetProps) {
  const { data, isLoading, error } = useBillDetail(billId);
  const [tab, setTab] = useState("summary");
  const [preferredDocId, setPreferredDocId] = useState<string | null>(null);

  // Reset tab/selection when opening a different bill.
  useEffect(() => {
    if (!open) return;
    setTab("summary");
    setPreferredDocId(null);
  }, [billId, open]);

  const bill = data?.bill;
  const history = data?.history ?? [];
  const documents = data?.documents ?? [];
  const fullTextUrl = data?.raw.full_text_url ?? null;

  const currentStepIndex = bill?.status
    ? TIMELINE_STEPS.indexOf(bill.status)
    : -1;

  const viewDocumentText = (documentId: string) => {
    setPreferredDocId(documentId);
    setTab("bill-text");
  };

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side="right"
        className="w-full sm:max-w-[720px] p-0 flex flex-col"
      >
        {isLoading && (
          <div className="flex flex-1 items-center justify-center">
            <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
          </div>
        )}

        {error && (
          <div className="p-6 text-sm text-destructive">
            Failed to load bill details.
          </div>
        )}

        {!isLoading && !error && bill && (
          <>
            <SheetHeader className="px-6 pt-6 pb-4 border-b space-y-3 text-left">
              <div className="flex items-start justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2 min-w-0">
                  <SheetTitle className="text-lg font-semibold">
                    {bill.billNumber}
                  </SheetTitle>
                  <Badge variant="outline">{bill.chamber}</Badge>
                  <Badge variant="secondary" className="font-normal">
                    {formatCycleLabel(bill.legislativeCycle)}
                  </Badge>
                  <span
                    className={cn(
                      "text-[10px] px-2 py-0.5 rounded-full border font-medium",
                      STATUS_BADGE_COLORS[bill.statusLabel]
                    )}
                  >
                    {bill.statusLabel}
                  </span>
                </div>
                <RelevanceBadge
                  billId={bill.id}
                  score={bill.relevanceScore}
                  dataCompleteness={bill.relevanceDataCompleteness}
                  className="mr-8"
                />
              </div>
              <p className="text-sm font-medium leading-snug">{bill.title}</p>
              <p className="text-xs text-muted-foreground">
                {bill.sponsor}
                {bill.coSponsors.length > 0 && (
                  <> · Co-sponsors: {bill.coSponsors.join(", ")}</>
                )}
              </p>
              {bill.sourceUrl && (
                <a
                  href={bill.sourceUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-xs text-shakespeare-600 hover:underline"
                  onClick={(e) => e.stopPropagation()}
                >
                  View on legislature.mi.gov
                  <ExternalLink className="h-3 w-3" />
                </a>
              )}
            </SheetHeader>

            <Tabs
              value={tab}
              onValueChange={setTab}
              className="flex-1 flex flex-col min-h-0"
            >
              <TabsList className="mx-6 mt-4 w-auto justify-start flex-wrap h-auto gap-1">
                <TabsTrigger value="summary">Summary</TabsTrigger>
                <TabsTrigger value="bill-text">Bill text</TabsTrigger>
                <TabsTrigger value="status">Status</TabsTrigger>
                <TabsTrigger value="documents">
                  Documents{documents.length > 0 ? ` (${documents.length})` : ""}
                </TabsTrigger>
              </TabsList>

              <ScrollArea className="flex-1 px-6 pb-6">
                <TabsContent value="summary" className="mt-4 space-y-4">
                  {bill.summary && (
                    <div>
                      <h4 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground mb-2">
                        Description
                      </h4>
                      <p className="text-sm leading-relaxed">{bill.summary}</p>
                    </div>
                  )}
                  {bill.summaries.length > 0 && (
                    <div>
                      <h4 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground mb-2">
                        Legislature analysis
                      </h4>
                      <ul className="space-y-2">
                        {bill.summaries.map((text, i) => (
                          <li key={i} className="text-sm leading-relaxed text-muted-foreground">
                            {text}
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                  {bill.impactAreas.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {bill.impactAreas.map((area) => (
                        <span
                          key={area}
                          className={cn(
                            "text-[10px] px-2 py-0.5 rounded-full border font-medium",
                            impactAreaBadgeClass(area)
                          )}
                        >
                          {area}
                        </span>
                      ))}
                    </div>
                  )}
                  {bill.lastAction && (
                    <div className="rounded-md border bg-muted/30 p-3">
                      <p className="text-[10px] font-semibold uppercase text-muted-foreground mb-1">
                        Last action
                      </p>
                      <p className="text-sm">{bill.lastAction}</p>
                      {bill.lastActionAt && (
                        <p className="text-xs text-muted-foreground mt-1">
                          {format(new Date(bill.lastActionAt + "T12:00:00"), "MMM d, yyyy")}
                        </p>
                      )}
                    </div>
                  )}
                </TabsContent>

                <TabsContent value="bill-text" className="mt-4">
                  <BillTextPanel
                    documents={documents}
                    fullTextUrl={fullTextUrl}
                    preferredDocumentId={preferredDocId}
                  />
                </TabsContent>

                <TabsContent value="status" className="mt-4 space-y-6">
                  <div>
                    <h4 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground mb-3">
                      Progress
                    </h4>
                    <div className="flex flex-wrap gap-2">
                      {TIMELINE_STEPS.map((step, idx) => {
                        const reached = currentStepIndex >= idx && currentStepIndex !== -1;
                        return (
                          <div
                            key={step}
                            className={cn(
                              "text-[10px] px-2 py-1 rounded border",
                              reached
                                ? "bg-shakespeare-50 border-shakespeare-200 text-shakespeare-800"
                                : "bg-muted/30 text-muted-foreground"
                            )}
                          >
                            {STATUS_LABELS[step]}
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  <div>
                    <h4 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground mb-3">
                      Action history
                    </h4>
                    <ol className="space-y-3 border-l-2 border-border ml-2 pl-4">
                      {history.map((entry) => (
                        <li key={entry.id} className="relative">
                          <span className="absolute -left-[1.35rem] top-1.5 h-2 w-2 rounded-full bg-shakespeare-500" />
                          <p className="text-sm font-medium leading-snug">{entry.action}</p>
                          <div className="flex flex-wrap gap-x-2 text-xs text-muted-foreground mt-0.5">
                            {entry.action_date && (
                              <span>
                                {format(new Date(entry.action_date + "T12:00:00"), "MMM d, yyyy")}
                              </span>
                            )}
                            {entry.journal && <span>{entry.journal}</span>}
                            {entry.status && (
                              <span>{statusLabel(entry.status)}</span>
                            )}
                          </div>
                          {entry.journal_url && (
                            <a
                              href={entry.journal_url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-xs text-shakespeare-600 hover:underline mt-1 inline-flex items-center gap-1"
                            >
                              Journal link
                              <ExternalLink className="h-3 w-3" />
                            </a>
                          )}
                        </li>
                      ))}
                      {history.length === 0 && (
                        <li className="text-sm text-muted-foreground">No history recorded.</li>
                      )}
                    </ol>
                  </div>
                </TabsContent>

                <TabsContent value="documents" className="mt-4">
                  {documents.length === 0 ? (
                    <p className="text-sm text-muted-foreground">No documents available.</p>
                  ) : (
                    <ul className="space-y-2">
                      {documents.map((doc) => (
                        <li
                          key={doc.id}
                          className="flex items-stretch gap-2 rounded-md border p-3"
                        >
                          <a
                            href={doc.file_url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="flex flex-1 items-center justify-between gap-2 min-w-0 hover:opacity-80 transition-opacity"
                          >
                            <div className="min-w-0">
                              <p className="text-sm font-medium truncate">
                                {billDocumentLabel(doc)}
                              </p>
                              {doc.document_type && (
                                <p className="text-xs text-muted-foreground capitalize">
                                  {doc.document_type}
                                </p>
                              )}
                            </div>
                            <ExternalLink className="h-4 w-4 text-muted-foreground shrink-0" />
                          </a>
                          <button
                            type="button"
                            onClick={() => viewDocumentText(doc.id)}
                            className="shrink-0 text-xs font-medium text-shakespeare-600 hover:underline px-1"
                          >
                            View text
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                  {bill.sourceUrl && (
                    <a
                      href={bill.sourceUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="mt-4 inline-flex items-center gap-1 text-sm text-shakespeare-600 hover:underline"
                    >
                      Bill page on legislature.mi.gov
                      <ExternalLink className="h-3.5 w-3.5" />
                    </a>
                  )}
                </TabsContent>
              </ScrollArea>
            </Tabs>
          </>
        )}
      </SheetContent>
    </Sheet>
  );
}
