import { useEffect, useState, type FormEvent } from "react";
import { Loader2, Pencil } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import {
  useAddDepartment,
  useDepartments,
  useRenameDepartment,
  useSetDepartmentActive,
  type Department,
} from "@/hooks/useDepartments";

interface ManageDepartmentsDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

/**
 * Admins rename, add and remove Bill Tracker departments (PIP-1523). Removing
 * archives a department: it leaves the pickers and the filter, bills that have
 * it keep it, and it can be restored. The table's policies are what stop
 * anyone else; this dialog is only offered to admins.
 */
export function ManageDepartmentsDialog({ open, onOpenChange }: ManageDepartmentsDialogProps) {
  const { departments, canEdit, isLoaded } = useDepartments();
  const addDepartment = useAddDepartment();
  const setActive = useSetDepartmentActive();
  const [newLabel, setNewLabel] = useState("");
  const [editing, setEditing] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setNewLabel("");
    setEditing(null);
  }, [open]);

  const active = departments.filter((department) => department.isActive);
  const removed = departments.filter((department) => !department.isActive);
  const busy = addDepartment.isPending || setActive.isPending;

  const handleAdd = (event: FormEvent) => {
    event.preventDefault();
    if (!canEdit || addDepartment.isPending) return;
    addDepartment.mutate(newLabel, { onSuccess: () => setNewLabel("") });
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className="max-w-[460px] gap-4 p-5"
        // Radix handles Escape before the field does, so a rename is cancelled
        // here, without closing the dialog.
        onEscapeKeyDown={(event) => {
          if (!editing) return;
          event.preventDefault();
          setEditing(null);
        }}
      >
        <DialogHeader className="space-y-1">
          <DialogTitle className="text-base">Manage departments</DialogTitle>
          <DialogDescription className="text-xs">
            Renaming keeps every bill&apos;s departments. Removing hides a department from the
            lists; bills that have it keep it.
          </DialogDescription>
        </DialogHeader>

        {isLoaded && !canEdit && (
          <p className="rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
            Departments can be edited once the latest database update is applied.
          </p>
        )}

        <div className="max-h-72 space-y-1 overflow-y-auto">
          {active.map((department) => (
            <DepartmentRow
              key={department.slug}
              department={department}
              editing={editing === department.slug}
              onEdit={() => setEditing(department.slug)}
              onDone={() => setEditing(null)}
              disabled={!canEdit || busy}
              action="Remove"
              onAction={() => setActive.mutate({ slug: department.slug, isActive: false })}
            />
          ))}
          {active.length === 0 && (
            <p className="px-2 py-4 text-center text-sm text-muted-foreground">
              No departments. Add one below.
            </p>
          )}
          {removed.length > 0 && (
            <>
              <p className="px-2 pt-3 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                Removed
              </p>
              {removed.map((department) => (
                <DepartmentRow
                  key={department.slug}
                  department={department}
                  editing={editing === department.slug}
                  onEdit={() => setEditing(department.slug)}
                  onDone={() => setEditing(null)}
                  disabled={!canEdit || busy}
                  action="Restore"
                  onAction={() => setActive.mutate({ slug: department.slug, isActive: true })}
                />
              ))}
            </>
          )}
        </div>

        <form onSubmit={handleAdd} className="flex items-center gap-2 border-t pt-3">
          <Input
            value={newLabel}
            onChange={(event) => setNewLabel(event.target.value)}
            placeholder="New department name"
            aria-label="New department name"
            maxLength={60}
            disabled={!canEdit}
            className="h-9 text-sm"
          />
          <Button
            type="submit"
            size="sm"
            className="h-9 shrink-0"
            disabled={!canEdit || !newLabel.trim() || addDepartment.isPending}
          >
            {addDepartment.isPending && <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />}
            Add
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function DepartmentRow({
  department,
  editing,
  onEdit,
  onDone,
  disabled,
  action,
  onAction,
}: {
  department: Department;
  editing: boolean;
  onEdit: () => void;
  onDone: () => void;
  disabled: boolean;
  action: "Remove" | "Restore";
  onAction: () => void;
}) {
  const rename = useRenameDepartment();
  const [label, setLabel] = useState(department.label);

  useEffect(() => {
    if (editing) setLabel(department.label);
  }, [editing, department.label]);

  if (editing) {
    const save = (event: FormEvent) => {
      event.preventDefault();
      if (rename.isPending) return;
      if (label.trim() === department.label) {
        onDone();
        return;
      }
      rename.mutate({ slug: department.slug, label }, { onSuccess: onDone });
    };
    return (
      <form onSubmit={save} className="flex items-center gap-2 rounded-lg px-2 py-1.5">
        <Input
          value={label}
          onChange={(event) => setLabel(event.target.value)}
          aria-label={`New name for ${department.label}`}
          maxLength={60}
          autoFocus
          className="h-8 text-sm"
        />
        <Button type="submit" size="sm" className="h-8 shrink-0 px-3 text-xs" disabled={rename.isPending}>
          {rename.isPending && <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />}
          Save
        </Button>
        <Button
          type="button"
          size="sm"
          variant="ghost"
          className="h-8 shrink-0 px-2 text-xs"
          disabled={rename.isPending}
          onClick={onDone}
        >
          Cancel
        </Button>
      </form>
    );
  }

  return (
    <div className="flex items-center gap-2 rounded-lg px-2 py-1.5 hover:bg-muted/50">
      <p
        className={
          department.isActive
            ? "min-w-0 flex-1 truncate text-[13.5px] font-medium"
            : "min-w-0 flex-1 truncate text-[13.5px] text-muted-foreground"
        }
      >
        {department.label}
      </p>
      <Button
        type="button"
        size="sm"
        variant="ghost"
        className="h-7 px-2"
        disabled={disabled}
        aria-label={`Rename ${department.label}`}
        onClick={onEdit}
      >
        <Pencil className="h-3.5 w-3.5" />
      </Button>
      <Button
        type="button"
        size="sm"
        variant="ghost"
        className="h-7 px-2 text-xs"
        disabled={disabled}
        onClick={onAction}
      >
        {action}
      </Button>
    </div>
  );
}
