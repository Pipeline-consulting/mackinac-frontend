import { useMemo, useState, type KeyboardEvent } from "react";
import { X } from "lucide-react";
import { Input } from "@/components/ui/input";
import { useNewUI } from "@/hooks/useNewUI";
import {
  BILL_TAG_NAME_MAX,
  normalizeTagName,
  useAssignBillTag,
  useBillTagsForBills,
  useUnassignBillTag,
  useUserBillTags,
  type BillUserTag,
} from "@/hooks/useBillUserTags";

interface BillUserTagsProps {
  billId: string;
}

const NO_TAGS: BillUserTag[] = [];

export function BillUserTags({ billId }: BillUserTagsProps) {
  const { enabled: newUI } = useNewUI();
  const { data: catalog = [] } = useUserBillTags();
  const { data: tagsByBill } = useBillTagsForBills([billId]);
  const onBill = tagsByBill?.[billId] ?? NO_TAGS;
  const assign = useAssignBillTag();
  const unassign = useUnassignBillTag();
  const [draft, setDraft] = useState("");
  const [editing, setEditing] = useState(false);
  const [open, setOpen] = useState(false);

  const onBillIds = useMemo(() => new Set(onBill.map((tag) => tag.id)), [onBill]);
  const query = draft.trim().toLowerCase();
  const suggestions = catalog.filter(
    (tag) => !onBillIds.has(tag.id) && (!query || tag.name.toLowerCase().includes(query))
  );

  const addName = (raw: string) => {
    const name = normalizeTagName(raw);
    if (!name) return;
    assign.mutate({ billId, name });
    setDraft("");
    setOpen(false);
    setEditing(false);
  };

  const closeEditor = () => {
    setDraft("");
    setOpen(false);
    setEditing(false);
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "Enter") {
      event.preventDefault();
      const exact = suggestions.find(
        (tag) => tag.name.toLowerCase() === query
      );
      addName(exact?.name ?? draft);
    } else if (event.key === "Escape") {
      event.preventDefault();
      closeEditor();
    }
  };

  const handleChange = (value: string) => {
    if (value.includes(",")) {
      const [first, ...rest] = value.split(",");
      const name = normalizeTagName(first);
      if (name) assign.mutate({ billId, name });
      const leftover = rest.join(",");
      setDraft(leftover);
      if (!leftover.trim()) closeEditor();
      return;
    }
    setDraft(value);
    setOpen(true);
  };

  return (
    <div className="space-y-1.5 min-w-0 pt-1">
      <p className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
        Your tags
      </p>
      <div className="flex flex-wrap items-center gap-1.5">
        {onBill.map((tag) => (
          <span
            key={tag.id}
            className={
              newUI
                ? "inline-flex max-w-full items-center gap-1 rounded-md border border-shakespeare-200 bg-shakespeare-50 px-2 py-0.5 text-xs font-medium text-shakespeare-800 dark:border-shakespeare-400/30 dark:bg-shakespeare-500/10 dark:text-shakespeare-300"
                : "inline-flex max-w-full items-center gap-1 rounded-none border border-violet-200 bg-violet-50 px-2 py-0.5 text-xs font-medium text-violet-800"
            }
          >
            <span className="truncate">{tag.name}</span>
            <button
              type="button"
              className={
                newUI
                  ? "text-shakespeare-700 hover:bg-shakespeare-100 disabled:opacity-50 dark:text-shakespeare-300 dark:hover:bg-shakespeare-500/20"
                  : "text-violet-700 hover:bg-violet-100 disabled:opacity-50"
              }
              aria-label={`Remove tag ${tag.name}`}
              disabled={unassign.isPending}
              onClick={() => unassign.mutate({ billId, tagId: tag.id })}
            >
              <X className="h-3 w-3" />
            </button>
          </span>
        ))}
        {editing ? (
          <div className="relative">
            <Input
              autoFocus
              value={draft}
              maxLength={BILL_TAG_NAME_MAX}
              placeholder="New tag"
              className="h-[22px] w-36 rounded-none px-2 py-0 text-xs"
              disabled={assign.isPending}
              onChange={(event) => handleChange(event.target.value)}
              onKeyDown={handleKeyDown}
              onFocus={() => setOpen(true)}
              onBlur={closeEditor}
              aria-label="New tag"
            />
            {open && suggestions.length > 0 && (
              <ul className="absolute z-20 mt-1 max-h-40 w-48 overflow-auto rounded-md border bg-popover p-1 text-sm shadow-md">
                {suggestions.map((tag) => (
                  <li key={tag.id}>
                    <button
                      type="button"
                      className="w-full rounded-sm px-2 py-1.5 text-left hover:bg-accent"
                      onMouseDown={(event) => {
                        event.preventDefault();
                        addName(tag.name);
                      }}
                    >
                      {tag.name}
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        ) : (
          <button
            type="button"
            className={
              newUI
                ? "inline-flex h-7 items-center rounded-md border border-dashed border-shakespeare-300 px-2 text-xs font-medium text-shakespeare-700 hover:bg-shakespeare-50 disabled:opacity-50 dark:border-shakespeare-400/40 dark:text-shakespeare-300 dark:hover:bg-shakespeare-500/10"
                : "inline-flex h-[22px] items-center rounded-none border border-dashed border-violet-300 px-2 text-xs font-medium text-violet-700 hover:bg-violet-50 disabled:opacity-50"
            }
            disabled={assign.isPending}
            onClick={() => {
              setEditing(true);
              setOpen(true);
            }}
          >
            + Add tag
          </button>
        )}
      </div>
    </div>
  );
}
