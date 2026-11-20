import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { BookmarkCheck, BookmarkPlus, Check, FolderOpen, Loader2, Plus } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { useProjects } from "@/contexts/ProjectsContext";
import { supabase } from "@/integrations/supabase/client";
import { cn } from "@/lib/utils";
import { captureFailureMessage, isSameLink } from "@/utils/savedLinks";

/** A web link in a chat answer that can be saved to a project. */
export interface SaveLinkTarget {
  url: string;
  /** The link's text, used as the saved resource's title. */
  title: string;
}

/** The projects that already hold this page, under any spelling of its address. */
function useProjectsWithLink(url: string | undefined): Set<string> {
  const { projectLinks } = useProjects();
  return useMemo(
    () =>
      new Set(
        url ? projectLinks.filter((link) => isSameLink(link.url, url)).map((link) => link.projectId) : []
      ),
    [projectLinks, url]
  );
}

/** The archive-url failure's HTTP status and JSON body, when there is one. */
async function readFunctionError(error: unknown): Promise<{ status: number | null; body: unknown }> {
  const response = (error as { context?: unknown })?.context;
  if (response instanceof Response) {
    let body: unknown = null;
    try {
      body = await response.clone().json();
    } catch {
      // Not JSON.
    }
    return { status: response.status, body };
  }
  return { status: null, body: null };
}

interface SaveLinkButtonProps extends SaveLinkTarget {
  onSave: (target: SaveLinkTarget) => void;
}

/**
 * "Save to project" after an external link in a chat answer (PIP-660). A filled
 * icon marks a link already saved to a project. It only asks for the picker:
 * ChatPage rebuilds its answer links on every render, so the picker lives in
 * one SaveLinkDialog that ChatPage owns. The icon has no text of its own and
 * is left out of copies (`data-copy-ignore`), so the answer's text is unchanged.
 */
export function SaveLinkButton({ url, title, onSave }: SaveLinkButtonProps) {
  const { projects } = useProjects();
  const savedIn = useProjectsWithLink(url);
  const isSaved = savedIn.size > 0;
  const savedProjectNames = projects.filter((p) => savedIn.has(p.id)).map((p) => p.title);
  const label = isSaved
    ? `Saved to ${savedProjectNames.join(", ") || "a project"}. Save to another project`
    : "Save to project";
  const Icon = isSaved ? BookmarkCheck : BookmarkPlus;

  return (
    <button
      type="button"
      data-copy-ignore
      aria-label={label}
      title={label}
      onClick={(event) => {
        // Beside a link inside clickable chat content: never follow the link.
        event.preventDefault();
        event.stopPropagation();
        onSave({ url, title });
      }}
      className={cn(
        "ml-0.5 inline-flex h-4 w-4 items-center justify-center rounded-sm align-[-0.125em] transition-colors",
        "hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
        isSaved ? "text-primary" : "text-muted-foreground/70"
      )}
    >
      <Icon className="h-3 w-3" />
    </button>
  );
}

interface SaveLinkDialogProps {
  /** The link being saved; null when the picker is closed. */
  target: SaveLinkTarget | null;
  onClose: () => void;
}

/**
 * The project picker for a chat link (PIP-660). The link is saved at once as a
 * project resource, as the project's own Add URL does, and its page is
 * captured in the background; the chat stays where it is.
 */
export function SaveLinkDialog({ target, onClose }: SaveLinkDialogProps) {
  const navigate = useNavigate();
  const { projects, isLoading, createProject, addProjectLink, updateProjectLink } = useProjects();
  const savedIn = useProjectsWithLink(target?.url);
  const [savingTo, setSavingTo] = useState<string | null>(null);
  const [isCreating, setIsCreating] = useState(false);
  const [newTitle, setNewTitle] = useState("");

  const close = () => {
    setIsCreating(false);
    setNewTitle("");
    onClose();
  };

  const captureInBackground = async ({ url, title }: SaveLinkTarget, projectId: string, linkId: string) => {
    try {
      const { data, error } = await supabase.functions.invoke("archive-url", {
        body: { url, projectId, title: title || undefined },
      });
      if (error || !data?.archiveId) {
        const { status, body } = await readFunctionError(error);
        await updateProjectLink(linkId, { archiveStatus: "failed" });
        toast.warning("The link is saved, but its page could not be captured", {
          description: captureFailureMessage(status, body),
        });
        return;
      }
      await updateProjectLink(linkId, { archiveId: data.archiveId, archiveStatus: "success" });
    } catch (err) {
      console.error("Capturing a saved chat link failed", err);
      await updateProjectLink(linkId, { archiveStatus: "failed" });
      toast.warning("The link is saved, but its page could not be captured", {
        description: captureFailureMessage(null, null),
      });
    }
  };

  const saveTo = async (projectId: string, projectTitle: string) => {
    if (!target || savedIn.has(projectId) || savingTo) return;
    const link = target;
    setSavingTo(projectId);
    try {
      // addProjectLink shows its own error toast and returns null on failure.
      const linkId = await addProjectLink(projectId, link.url, link.title || link.url);
      if (!linkId) return;
      close();
      toast.success(`Saved to ${projectTitle}`, {
        description: link.title && link.title !== link.url ? link.title : undefined,
        action: { label: "Open project", onClick: () => navigate(`/projects/${projectId}`) },
      });
      void captureInBackground(link, projectId, linkId);
    } finally {
      setSavingTo(null);
    }
  };

  const createAndSave = async () => {
    const projectTitle = newTitle.trim();
    if (!projectTitle || savingTo) return;
    setSavingTo("new");
    const projectId = await createProject(projectTitle, "");
    setSavingTo(null);
    if (!projectId) return;
    await saveTo(projectId, projectTitle);
  };

  const cancelCreate = () => {
    setIsCreating(false);
    setNewTitle("");
  };

  return (
    <Dialog open={target !== null} onOpenChange={(next) => !next && close()}>
      <DialogContent className="sm:max-w-md max-h-[90vh] overflow-hidden flex flex-col">
        <DialogHeader>
          <DialogTitle>Save to Project</DialogTitle>
          <DialogDescription className="break-all">
            {target && (target.title && target.title !== target.url ? `${target.title} · ${target.url}` : target.url)}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 min-h-0 flex-1 flex flex-col">
          {isLoading ? (
            <div className="flex items-center justify-center py-8">
              <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
            </div>
          ) : projects.length === 0 && !isCreating ? (
            <p className="py-6 text-center text-sm text-muted-foreground">
              No projects yet. Create one to save this link.
            </p>
          ) : (
            <div className="min-h-0 max-h-[min(300px,calc(70vh-12rem))] overflow-y-auto overscroll-y-contain">
              <div className="space-y-2">
                {projects.map((project) => {
                  const saved = savedIn.has(project.id);
                  return (
                    <Button
                      key={project.id}
                      variant="outline"
                      className={cn("w-full justify-start h-auto p-3", saved ? "bg-muted cursor-default" : "hover:bg-accent")}
                      onClick={() => saveTo(project.id, project.title)}
                      disabled={saved || savingTo !== null}
                    >
                      <FolderOpen className="h-4 w-4 mr-3 shrink-0" />
                      <span className="truncate flex-1 text-left">{project.title}</span>
                      {saved ? (
                        <span className="ml-2 flex shrink-0 items-center gap-1 text-xs text-primary">
                          <Check className="h-3.5 w-3.5" />
                          Saved
                        </span>
                      ) : savingTo === project.id ? (
                        <Loader2 className="h-4 w-4 ml-2 animate-spin shrink-0" />
                      ) : null}
                    </Button>
                  );
                })}
              </div>
            </div>
          )}

          {!isCreating ? (
            <Button
              variant="outline"
              className="w-full h-auto p-3 flex items-center gap-2 border-dashed"
              onClick={() => setIsCreating(true)}
              disabled={savingTo !== null}
            >
              <Plus className="h-4 w-4" />
              <span className="text-sm">Create New Project</span>
            </Button>
          ) : (
            <div className="space-y-2">
              <Input
                placeholder="Project title"
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") void createAndSave();
                }}
                autoFocus
              />
              <div className="flex gap-2">
                <Button size="sm" variant="outline" className="flex-1" onClick={cancelCreate}>
                  Cancel
                </Button>
                <Button size="sm" className="flex-1" onClick={() => void createAndSave()} disabled={!newTitle.trim() || savingTo !== null}>
                  {savingTo === "new" ? <Loader2 className="h-4 w-4 animate-spin" /> : "Create & Save"}
                </Button>
              </div>
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
