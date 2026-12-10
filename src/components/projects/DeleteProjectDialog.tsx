import { useRef } from "react";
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

interface DeleteProjectDialogProps {
  /** The project to delete, or null when the dialog is closed. */
  project: { title: string } | null;
  documentCount: number;
  onOpenChange: (open: boolean) => void;
  onConfirm: () => void;
}

/** The one confirmation before a project is deleted, from its page or from the Projects list (PIP-1636). */
export function DeleteProjectDialog({ project, documentCount, onOpenChange, onConfirm }: DeleteProjectDialogProps) {
  // The dialog fades out after the parent clears `project`; it keeps the last
  // title and count until then, so it never reads 'delete ""? … 0 documents'.
  const shown = useRef({ title: "", documentCount: 0 });
  if (project) shown.current = { title: project.title, documentCount };
  const { title, documentCount: count } = shown.current;
  return (
    <AlertDialog open={project !== null} onOpenChange={onOpenChange}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Delete Project</AlertDialogTitle>
          <AlertDialogDescription>
            Are you sure you want to delete "{title}"? This will also delete
            all {count} document{count !== 1 ? "s" : ""} in this
            project. This action cannot be undone.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Cancel</AlertDialogCancel>
          <AlertDialogAction
            onClick={onConfirm}
            className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
          >
            Delete
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
