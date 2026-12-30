import { useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Plus, FolderOpen, Check, Loader2 } from "lucide-react";
import { useProjects } from "@/contexts/ProjectsContext";
import { useProjectArchives } from "@/hooks/useProjectArchives";
import { emptyPickerMessage, withoutArchived } from "@/lib/projectArchives";
import { MCL_SOURCE_ID, MAC_SOURCE_ID } from "@/lib/api";

export type SaveTarget =
  | { kind: 'section'; docId: string; title: string; sourceType: 'mcl' | 'mac'; sectionNumber?: string }
  | { kind: 'chapter'; chapter: string; title: string; sectionCount?: number }
  | { kind: 'act'; chapter: string; actName: string; title: string; sectionCount?: number };

interface SaveToProjectDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  target: SaveTarget;
  onSave?: () => void;
}

export function SaveToProjectDialog({
  open,
  onOpenChange,
  target,
  onSave,
}: SaveToProjectDialogProps) {
  const { projects: allProjects, isLoading, createProject, addLinkedDocument, getProjectLinkedDocuments, isScopeLinked } = useProjects();
  const { archivedIds } = useProjectArchives();
  const [isCreatingProject, setIsCreatingProject] = useState(false);
  const [newProjectTitle, setNewProjectTitle] = useState("");
  const [isSaving, setIsSaving] = useState(false);

  const handleCreateProject = async () => {
    if (!newProjectTitle.trim()) return;

    const projectId = await createProject(newProjectTitle.trim(), "");
    if (projectId) {
      await handleSaveToProject(projectId);
    }
    setNewProjectTitle("");
    setIsCreatingProject(false);
  };

  const handleSaveToProject = async (projectId: string) => {
    setIsSaving(true);
    try {
      if (target.kind === 'section') {
        await addLinkedDocument(projectId, {
          docId: target.docId,
          sourceId: target.sourceType === 'mac' ? MAC_SOURCE_ID : MCL_SOURCE_ID,
          sourceType: target.sourceType,
          title: target.title,
          sectionNumber: target.sectionNumber,
          description: "",
          linkScope: 'section',
        });
      } else if (target.kind === 'chapter') {
        await addLinkedDocument(projectId, {
          docId: null,
          sourceId: MCL_SOURCE_ID,
          sourceType: 'mcl',
          title: target.title,
          description: `All sections of MCL Chapter ${target.chapter}`,
          linkScope: 'chapter',
          chapter: target.chapter,
          sectionCount: target.sectionCount,
        });
      } else {
        await addLinkedDocument(projectId, {
          docId: null,
          sourceId: MCL_SOURCE_ID,
          sourceType: 'mcl',
          title: target.title,
          description: `All sections of ${target.actName}`,
          linkScope: 'act',
          chapter: target.chapter,
          actName: target.actName,
          sectionCount: target.sectionCount,
        });
      }
      onSave?.();
      onOpenChange(false);
    } catch (error) {
      console.error("Error saving to project:", error);
    } finally {
      setIsSaving(false);
    }
  };

  const isDocumentInProject = (projectId: string) => {
    if (target.kind === 'section') {
      const linkedDocs = getProjectLinkedDocuments(projectId);
      return linkedDocs.some((doc) => doc.docId === target.docId);
    }
    if (target.kind === 'chapter') {
      return isScopeLinked(projectId, 'chapter', target.chapter);
    }
    return isScopeLinked(projectId, 'act', target.chapter, target.actName);
  };

  const dialogDescription = (() => {
    if (target.kind === 'chapter') {
      const countLabel = target.sectionCount != null
        ? ` — ${target.sectionCount} ${target.sectionCount === 1 ? 'section' : 'sections'}`
        : '';
      return `Save entire chapter${countLabel}`;
    }
    if (target.kind === 'act') {
      const countLabel = target.sectionCount != null
        ? ` — ${target.sectionCount} ${target.sectionCount === 1 ? 'section' : 'sections'}`
        : '';
      return `Save entire Public Act${countLabel}`;
    }
    return null;
  })();

  // Archived projects stay out of the picker, unless the document is already there (PIP-1636).
  const projects = withoutArchived(
    allProjects,
    archivedIds,
    allProjects.filter((project) => isDocumentInProject(project.id)).map((project) => project.id)
  );

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md max-h-[90vh] overflow-hidden flex flex-col">
        <DialogHeader>
          <DialogTitle>Save to Project</DialogTitle>
          {dialogDescription && (
            <DialogDescription>{dialogDescription}</DialogDescription>
          )}
        </DialogHeader>

        <div className="space-y-4 min-h-0 flex-1 flex flex-col">
          {isLoading ? (
            <div className="flex items-center justify-center py-8">
              <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
            </div>
          ) : projects.length === 0 && !isCreatingProject ? (
            <div className="text-center py-6">
              <p className="text-sm text-muted-foreground mb-4">
                {emptyPickerMessage(allProjects.length, "document")}
              </p>
            </div>
          ) : (
            <div className="min-h-0 max-h-[min(300px,calc(70vh-12rem))] overflow-y-auto overscroll-y-contain pr-1">
              <div className="space-y-2 pr-2">
                {projects.map((project) => {
                  const isInProject = isDocumentInProject(project.id);
                  return (
                    <Button
                      key={project.id}
                      variant="outline"
                      className={`w-full justify-start h-auto p-3 ${
                        isInProject
                          ? "bg-muted cursor-default"
                          : "hover:bg-accent"
                      }`}
                      onClick={() => !isInProject && handleSaveToProject(project.id)}
                      disabled={isInProject || isSaving}
                    >
                      <FolderOpen className="h-4 w-4 mr-3 shrink-0" />
                      <span className="truncate flex-1 text-left">{project.title}</span>
                      {isInProject && (
                        <Check className="h-4 w-4 ml-2 text-primary shrink-0" />
                      )}
                    </Button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Create New Project */}
          {!isCreatingProject ? (
            <Button
              variant="outline"
              className="w-full h-auto p-3 flex items-center gap-2 border-dashed"
              onClick={() => setIsCreatingProject(true)}
            >
              <Plus className="h-4 w-4" />
              <span className="text-sm">Create New Project</span>
            </Button>
          ) : (
            <div className="space-y-2">
              <Input
                placeholder="Project title"
                value={newProjectTitle}
                onChange={(e) => setNewProjectTitle(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    handleCreateProject();
                  }
                  if (e.key === "Escape") {
                    setIsCreatingProject(false);
                    setNewProjectTitle("");
                  }
                }}
                autoFocus
              />
              <div className="flex gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  className="flex-1"
                  onClick={() => {
                    setIsCreatingProject(false);
                    setNewProjectTitle("");
                  }}
                >
                  Cancel
                </Button>
                <Button
                  size="sm"
                  className="flex-1"
                  onClick={handleCreateProject}
                  disabled={!newProjectTitle.trim()}
                >
                  Create & Save
                </Button>
              </div>
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
