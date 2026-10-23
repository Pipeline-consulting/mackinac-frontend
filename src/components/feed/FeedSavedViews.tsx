import { useState } from "react";
import { Bookmark, Check, Pencil, Star, Trash2, X } from "lucide-react";

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import {
  BILL_FEED_VIEW_NAME_MAX,
  useCreateBillFeedView,
  useDeleteBillFeedView,
  useRenameBillFeedView,
  useSetDefaultBillFeedView,
  type BillFeedView,
} from "@/hooks/useBillFeedViews";
import { canonicalFeedQuery } from "@/lib/billFeedQuery";
import { cn } from "@/lib/utils";

interface FeedSavedViewsProps {
  /** Canonical query for what the feed shows right now. */
  currentQuery: string;
  views: BillFeedView[];
  onApply: (query: string) => void;
}

export function FeedSavedViews({ currentQuery, views, onApply }: FeedSavedViewsProps) {
  const [open, setOpen] = useState(false);
  const [newName, setNewName] = useState("");
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameValue, setRenameValue] = useState("");
  const [deleting, setDeleting] = useState<BillFeedView | null>(null);

  const createView = useCreateBillFeedView();
  const renameView = useRenameBillFeedView();
  const deleteView = useDeleteBillFeedView();
  const setDefault = useSetDefaultBillFeedView();

  const activeView = views.find(
    (view) => canonicalFeedQuery(view.query) === currentQuery
  );

  const handleOpenChange = (next: boolean) => {
    setOpen(next);
    if (!next) setRenamingId(null);
  };

  const handleSave = () => {
    createView.mutate(
      { name: newName, query: currentQuery },
      { onSuccess: () => setNewName("") }
    );
  };

  const startRename = (view: BillFeedView) => {
    setRenamingId(view.id);
    setRenameValue(view.name);
  };

  const commitRename = (view: BillFeedView) => {
    if (!renameValue.trim() || renameValue.trim() === view.name) {
      setRenamingId(null);
      return;
    }
    renameView.mutate(
      { id: view.id, name: renameValue },
      { onSuccess: () => setRenamingId(null) }
    );
  };

  const iconButton = "h-7 w-7 shrink-0 text-muted-foreground hover:text-foreground";

  return (
    <>
      <Popover open={open} onOpenChange={handleOpenChange}>
        <PopoverTrigger asChild>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="h-8 gap-1.5 text-xs max-w-[200px]"
          >
            <Bookmark
              className={cn("h-3.5 w-3.5 shrink-0", activeView && "fill-current")}
            />
            <span className="truncate">{activeView?.name ?? "Saved views"}</span>
          </Button>
        </PopoverTrigger>
        <PopoverContent
          align="end"
          className="w-80 p-3 space-y-3"
          onEscapeKeyDown={(e) => {
            // While renaming, Escape cancels the rename and keeps the menu open.
            if (renamingId) {
              e.preventDefault();
              setRenamingId(null);
            }
          }}
        >
          {views.length === 0 ? (
            <p className="text-xs text-muted-foreground">
              No saved views yet. Set filters and a sort, then name the view below.
            </p>
          ) : (
            <ul className="space-y-1 max-h-64 overflow-y-auto">
              {views.map((view) => (
                <li key={view.id} className="flex items-center gap-1">
                  {renamingId === view.id ? (
                    <>
                      <Input
                        autoFocus
                        value={renameValue}
                        maxLength={BILL_FEED_VIEW_NAME_MAX}
                        onChange={(e) => setRenameValue(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") commitRename(view);
                        }}
                        className="h-7 text-xs"
                        aria-label={`Rename ${view.name}`}
                      />
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className={iconButton}
                        onClick={() => commitRename(view)}
                        disabled={renameView.isPending}
                        aria-label="Save name"
                      >
                        <Check className="h-3.5 w-3.5" />
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className={iconButton}
                        onClick={() => setRenamingId(null)}
                        aria-label="Cancel rename"
                      >
                        <X className="h-3.5 w-3.5" />
                      </Button>
                    </>
                  ) : (
                    <>
                      <button
                        type="button"
                        onClick={() => {
                          onApply(view.query);
                          setOpen(false);
                        }}
                        className={cn(
                          "flex-1 min-w-0 flex items-center gap-1.5 rounded-md px-2 py-1.5 text-left text-xs hover:bg-muted",
                          activeView?.id === view.id && "bg-muted font-medium"
                        )}
                      >
                        <span className="truncate">{view.name}</span>
                        {activeView?.id === view.id && (
                          <Check className="h-3 w-3 shrink-0 text-muted-foreground" />
                        )}
                      </button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className={iconButton}
                        onClick={() => setDefault.mutate(view.isDefault ? null : view.id)}
                        disabled={setDefault.isPending}
                        aria-label={
                          view.isDefault
                            ? `Stop using ${view.name} as the default view`
                            : `Use ${view.name} as the default view`
                        }
                        aria-pressed={view.isDefault}
                        title={
                          view.isDefault
                            ? "Default view: Clear filters returns here"
                            : "Make default: Clear filters will return here"
                        }
                      >
                        <Star
                          className={cn(
                            "h-3.5 w-3.5",
                            view.isDefault && "fill-amber-400 text-amber-500"
                          )}
                        />
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className={iconButton}
                        onClick={() => startRename(view)}
                        aria-label={`Rename ${view.name}`}
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className={iconButton}
                        onClick={() => setDeleting(view)}
                        aria-label={`Delete ${view.name}`}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </>
                  )}
                </li>
              ))}
            </ul>
          )}

          <div className="border-t pt-3 space-y-1.5">
            <div className="flex items-center gap-2">
              <Input
                value={newName}
                maxLength={BILL_FEED_VIEW_NAME_MAX}
                onChange={(e) => setNewName(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && newName.trim() && currentQuery && !createView.isPending) {
                    handleSave();
                  }
                }}
                placeholder="Name this view"
                className="h-8 text-xs"
                aria-label="Name for the new view"
              />
              <Button
                type="button"
                size="sm"
                className="h-8 text-xs"
                onClick={handleSave}
                disabled={!newName.trim() || !currentQuery || createView.isPending}
              >
                Save
              </Button>
            </div>
            <p className="text-[11px] text-muted-foreground">
              {currentQuery
                ? "Saves the filters, sort and search you have now."
                : "Set a filter, sort or search first, then save it as a view."}
            </p>
          </div>
        </PopoverContent>
      </Popover>

      <AlertDialog
        open={Boolean(deleting)}
        onOpenChange={(next) => {
          if (!next) setDeleting(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete this view?</AlertDialogTitle>
            <AlertDialogDescription>
              "{deleting?.name}" will be removed from your saved views. Your current
              filters stay as they are.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                if (deleting) deleteView.mutate(deleting.id);
              }}
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
