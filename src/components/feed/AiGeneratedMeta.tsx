import { Loader2, RefreshCw } from "lucide-react";
import { formatLocalDate } from "@/utils/dateUtils";

interface AiGeneratedMetaProps {
  /** `created_at` of the stored suggestion or summary. */
  date: string;
  /** Shown after the date, e.g. "Requires human review". */
  note?: string;
  regenerating: boolean;
  onRegenerate: () => void;
}

/**
 * Footer under an AI suggestion or summary: when it was generated, and a
 * Regenerate control. The text above stays on screen while it runs, so a
 * failed run leaves it as it was.
 */
export function AiGeneratedMeta({
  date,
  note,
  regenerating,
  onRegenerate,
}: AiGeneratedMetaProps) {
  return (
    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[10px] text-muted-foreground">
      <span>
        Generated on {formatLocalDate(date)}
        {note ? ` · ${note}` : ""}
      </span>
      <button
        type="button"
        onClick={onRegenerate}
        disabled={regenerating}
        aria-busy={regenerating}
        className="inline-flex items-center gap-1 hover:underline disabled:opacity-60 disabled:no-underline"
      >
        {regenerating ? (
          <>
            <Loader2 className="h-3 w-3 animate-spin" />
            Regenerating…
          </>
        ) : (
          <>
            <RefreshCw className="h-3 w-3" />
            Regenerate
          </>
        )}
      </button>
    </div>
  );
}
