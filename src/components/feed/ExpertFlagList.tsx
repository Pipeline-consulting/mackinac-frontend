import { format } from "date-fns";
import { Flag, Loader2, X } from "lucide-react";
import { useBillFlags, useRemoveFlag } from "@/hooks/useExpertFlags";

interface ExpertFlagListProps {
  billId: string;
}

/**
 * Experts flagged for awareness, listed under the assignment block and apart
 * from the assigned expert: amber and flag-marked where assignment is sky and
 * carries a reply. Flags are added from the Assign an Expert dialog, so this
 * shows nothing until someone is flagged.
 */
export function ExpertFlagList({ billId }: ExpertFlagListProps) {
  const { data: flags = [], isError } = useBillFlags(billId);
  const remove = useRemoveFlag();

  // A failed read is said out loud, so it never passes for "nobody flagged".
  if (isError) {
    return (
      <p className="mt-3 rounded-xl border border-amber-200 bg-amber-50/50 px-[18px] py-3 text-[13px] text-amber-900 dark:border-amber-800 dark:bg-amber-950/30 dark:text-amber-200">
        Could not load the experts flagged on this bill. Refresh to try again.
      </p>
    );
  }
  if (flags.length === 0) return null;

  return (
    <div className="mt-3 rounded-xl border border-amber-200 bg-amber-50/50 dark:border-amber-800 dark:bg-amber-950/30">
      <div className="px-[18px] py-3">
        <div className="text-[11px] font-bold uppercase tracking-wide text-amber-800 dark:text-amber-200">
          On their radar
        </div>
        <p className="text-[13.5px] text-slate-600 dark:text-slate-300">
          Flagged for awareness. No reply is needed.
        </p>
      </div>

      <ul className="divide-y divide-amber-100 border-t border-amber-100 dark:divide-amber-900 dark:border-amber-900">
        {flags.map((flag) => {
          const removing =
            remove.isPending && remove.variables?.flagId === flag.id;
          return (
            <li key={flag.id} className="flex items-start gap-2.5 px-[18px] py-2.5">
              <Flag className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-700 dark:text-amber-300" />
              <div className="min-w-0 flex-1">
                <p className="text-[13.5px] font-semibold">
                  {flag.expertName}
                  {!flag.expertActive && (
                    <span className="ml-1.5 text-[11px] font-medium text-muted-foreground">
                      inactive
                    </span>
                  )}
                </p>
                <p className="text-xs text-muted-foreground">
                  Flagged{flag.flaggedBy ? ` by ${flag.flaggedBy}` : ""} ·{" "}
                  {format(new Date(flag.flaggedAt), "MMM d, yyyy")}
                  {flag.emailError ? " · email not delivered" : ""}
                </p>
                {flag.note && (
                  <p className="mt-1 whitespace-pre-wrap text-[12.5px] leading-relaxed text-slate-700 dark:text-slate-300">
                    {flag.note}
                  </p>
                )}
              </div>
              <button
                type="button"
                aria-label={`Remove flag for ${flag.expertName}`}
                title="Remove flag"
                className="mt-0.5 rounded p-1 text-muted-foreground hover:bg-amber-100 hover:text-foreground disabled:opacity-50 dark:hover:bg-amber-900"
                disabled={remove.isPending}
                onClick={() =>
                  remove.mutate({ flagId: flag.id, expertName: flag.expertName })
                }
              >
                {removing ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <X className="h-3.5 w-3.5" />
                )}
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
