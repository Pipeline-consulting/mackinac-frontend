import { useEffect, useRef } from "react";
import { ExternalLink, Sparkles } from "lucide-react";
import { cn } from "@/lib/utils";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { RelevanceBadge } from "@/components/feed/RelevanceBadge";
import { SponsorLink } from "@/components/feed/SponsorLink";
import { POSITION_STYLES } from "@/components/feed/PositionSelect";
import { useAiPositionSuggestion } from "@/hooks/useAiPositionSuggestion";
import {
  POSITION_OPTIONS,
  STATUS_BADGE_COLORS,
  trimFeedCardTitle,
  type FeedBill,
  type McppPositionValue,
} from "@/data/bills";

export type BackfillNoteStatus = "idle" | "dirty" | "saving" | "saved" | "error";

/**
 * AI suggestion stances match the human value set (PIP-993) — the backend
 * returns support / oppose / neutral / no_position. The last two entries are
 * pre-PIP-993 values that may still exist on older stored suggestions.
 */
const AI_POSITION_LABELS: Record<string, string> = {
  support: "Support",
  oppose: "Oppose",
  neutral: "Neutral",
  no_position: "No position",
  watching: "Watch",
  no_position_found: "No position found",
};

const NOTE_DOT_CLASSES: Record<BackfillNoteStatus, string | null> = {
  idle: null,
  dirty: "bg-amber-500",
  saving: "bg-amber-500 animate-pulse",
  saved: "bg-emerald-500",
  error: "bg-red-500",
};

interface BackfillRowProps {
  bill: FeedBill;
  isActive: boolean;
  noteDraft: string;
  noteStatus: BackfillNoteStatus;
  positionPending: boolean;
  onActivate: () => void;
  onSetPosition: (position: McppPositionValue) => void;
  onNoteChange: (value: string) => void;
  onNoteFlush: () => void;
  /** Cmd/Ctrl+Enter in the note: flush and move to the next row. */
  onNoteAdvance: () => void;
  onOpenDetail: () => void;
  noteTextareaRef: (el: HTMLTextAreaElement | null) => void;
}

export function BackfillRow({
  bill,
  isActive,
  noteDraft,
  noteStatus,
  positionPending,
  onActivate,
  onSetPosition,
  onNoteChange,
  onNoteFlush,
  onNoteAdvance,
  onOpenDetail,
  noteTextareaRef,
}: BackfillRowProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const { data: suggestion } = useAiPositionSuggestion(
    isActive ? bill.id : undefined
  );

  useEffect(() => {
    if (isActive) {
      containerRef.current?.scrollIntoView({ block: "nearest" });
    }
  }, [isActive]);

  const positionStyle = bill.position ? POSITION_STYLES[bill.position] : null;
  const noteDot = NOTE_DOT_CLASSES[noteStatus];

  return (
    <div
      ref={containerRef}
      onClick={onActivate}
      className={cn(
        "rounded-lg border bg-card transition-colors cursor-pointer",
        isActive
          ? "border-primary ring-1 ring-primary"
          : "hover:border-muted-foreground/40"
      )}
    >
      <div className="flex items-center gap-3 px-3 py-2 min-w-0">
        <span className="text-xs font-semibold whitespace-nowrap shrink-0 w-20">
          {bill.billNumber}
        </span>
        <span className="text-sm truncate flex-1 min-w-0" title={bill.title}>
          {trimFeedCardTitle(bill.title)}
        </span>
        <span
          className={cn(
            "rounded-full border px-2 py-0.5 text-[10px] font-medium whitespace-nowrap shrink-0 hidden sm:inline",
            STATUS_BADGE_COLORS[bill.statusLabel] ??
              "bg-slate-100 text-slate-700 border-slate-200"
          )}
        >
          {bill.statusLabel}
        </span>
        <RelevanceBadge
          billId={bill.id}
          score={bill.relevanceScore}
          dataCompleteness={bill.relevanceDataCompleteness}
          isExcluded={bill.relevanceExcluded}
          exclusionTopics={bill.relevanceExclusionTopics}
          algoVersion={bill.relevanceAlgoVersion}
          className="hidden sm:inline-flex"
        />
        {positionStyle ? (
          <span
            className={cn(
              "inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-medium whitespace-nowrap shrink-0",
              positionStyle.button
            )}
          >
            {positionStyle.label}
          </span>
        ) : (
          <span className="text-xs text-muted-foreground shrink-0 w-8 text-center">
            —
          </span>
        )}
        <span
          className={cn(
            "h-2 w-2 rounded-full shrink-0",
            noteDot ?? "bg-transparent"
          )}
          title={noteDot ? `Note: ${noteStatus}` : undefined}
        />
      </div>

      {isActive && (
        <div className="border-t px-3 py-3 space-y-3">
          {bill.officialDescription && (
            <p className="text-sm text-muted-foreground line-clamp-3">
              {bill.officialDescription}
            </p>
          )}
          <p className="text-xs text-muted-foreground">
            <SponsorLink name={bill.sponsorName ?? bill.sponsor} roster={bill} /> · {bill.committee}
            {bill.lastAction ? ` · ${bill.lastAction}` : ""}
          </p>

          {suggestion && (
            <p className="text-xs text-muted-foreground flex items-center gap-1.5 line-clamp-1">
              <Sparkles className="h-3 w-3 shrink-0 text-primary" />
              <span>
                AI suggests{" "}
                <span className="font-medium text-foreground">
                  {AI_POSITION_LABELS[suggestion.position] ??
                    suggestion.position}
                </span>
                {suggestion.basis_summary
                  ? ` — ${suggestion.basis_summary}`
                  : ""}
              </span>
            </p>
          )}

          <div className="flex items-center gap-2 flex-wrap">
            {POSITION_OPTIONS.map((opt, index) => {
              const style = POSITION_STYLES[opt.value];
              const selected = bill.position === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  disabled={positionPending}
                  onClick={(e) => {
                    e.stopPropagation();
                    onSetPosition(opt.value);
                  }}
                  className={cn(
                    "inline-flex items-center gap-1.5 rounded-lg border px-2.5 h-8 text-xs font-medium transition-colors disabled:opacity-60",
                    selected
                      ? style.button
                      : "bg-white hover:bg-muted/50 text-foreground border-border"
                  )}
                >
                  <kbd
                    className={cn(
                      "rounded border px-1 text-[10px] font-mono",
                      selected
                        ? "border-white/40 bg-white/10"
                        : "border-border bg-muted"
                    )}
                  >
                    {index + 1}
                  </kbd>
                  {style.icon}
                  {opt.label}
                </button>
              );
            })}
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="h-8 gap-1.5 text-xs text-muted-foreground ml-auto"
              onClick={(e) => {
                e.stopPropagation();
                onOpenDetail();
              }}
            >
              <ExternalLink className="h-3.5 w-3.5" />
              Open details
              <kbd className="rounded border border-border bg-muted px-1 text-[10px] font-mono">
                o
              </kbd>
            </Button>
          </div>

          <div className="space-y-1">
            <Textarea
              ref={noteTextareaRef}
              value={noteDraft}
              placeholder="Why this position? Rationale feeds the position-learning corpus…"
              className="min-h-[72px] text-sm"
              onClick={(e) => e.stopPropagation()}
              onChange={(e) => onNoteChange(e.target.value)}
              onBlur={onNoteFlush}
              onKeyDown={(e) => {
                e.stopPropagation();
                if (e.key === "Escape") {
                  e.preventDefault();
                  e.currentTarget.blur();
                } else if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
                  e.preventDefault();
                  e.currentTarget.blur();
                  onNoteAdvance();
                }
              }}
            />
            <div className="flex items-center justify-between text-[11px] text-muted-foreground">
              <span>
                {noteStatus === "saving"
                  ? "Saving…"
                  : noteStatus === "saved"
                    ? "Saved"
                    : noteStatus === "dirty"
                      ? "Unsaved changes"
                      : noteStatus === "error"
                        ? "Save failed"
                        : ""}
                {noteStatus === "error" && (
                  <button
                    type="button"
                    className="ml-1.5 underline hover:text-foreground"
                    onClick={(e) => {
                      e.stopPropagation();
                      onNoteFlush();
                    }}
                  >
                    Retry
                  </button>
                )}
              </span>
              <span className="hidden sm:inline">
                ⌘Enter save & next · Esc back to list
              </span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
