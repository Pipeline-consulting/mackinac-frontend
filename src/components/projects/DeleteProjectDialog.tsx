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
import { useProjects } from "@/contexts/ProjectsContext";
import { describeProjectContents } from "@/lib/projectContents";

interface DeleteProjectDialogProps {
  /** The project to delete, or null when the dialog is closed. */
  project: { id: string; title: string } | null;
  onOpenChange: (open: boolean) => void;
  onConfirm: () => void;
}

/** The one confirmation before a project is deleted, from its page or from the Projects list (PIP-1636). */
export function DeleteProjectDialog({ project, onOpenChange, onConfirm }: DeleteProjectDialogProps) {
  const {
    getProjectDocuments,
    getProjectLinkedDocuments,
    getProjectLinks,
    getProjectFiles,
    getProjectScreenshots,
    getProjectNotes,
  } = useProjects();
  // The dialog fades out after the parent clears `project`; it keeps the last
  // title and contents until then, so it never reads 'delete ""?'.
  const shown = useRef({ title: "", contents: "" });
  if (project) {
    shown.current = {
      title: project.title,
      contents: describeProjectContents({
        documents: getProjectDocuments(project.id).length,
        libraryDocuments: getProjectLinkedDocuments(project.id).length,
        links: getProjectLinks(project.id).length,
        files: getProjectFiles(project.id).length + getProjectScreenshots(project.id).length,
        notes: getProjectNotes(project.id).length,
      }),
    };
  }
  const { title, contents } = shown.current;
  return (
    <AlertDialog open={project !== null} onOpenChange={onOpenChange}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Delete Project</AlertDialogTitle>
          <AlertDialogDescription>
            Are you sure you want to delete "{title}"? This will also delete
            everything in it{contents && `: ${contents}`}. This action cannot be undone.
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
