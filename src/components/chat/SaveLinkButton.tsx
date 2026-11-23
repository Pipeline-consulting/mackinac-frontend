import { useRef, useState } from "react";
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
import { captureFailureMessage, linkMatchKey, projectsWithLink } from "@/utils/savedLinks";

/** A web link in a chat answer that can be saved to a project. */
export interface SaveLinkTarget {
  url: string;
  /** The link's text, used as the saved resource's title. */
  title: string;
}

/** What a button asks the picker to save, and which of the link's buttons it is. */
export interface SaveLinkRequest extends SaveLinkTarget {
  position: number;
}

/** The buttons of one link on the page: an answer, its References and its Sources can each have one. */
function buttonsForLink(url: string): HTMLElement[] {
  return [...document.querySelectorAll<HTMLElement>("[data-save-link]")].filter(
    (button) => button.dataset.saveLink === url
  );
}

const NOT_SAVED: ReadonlySet<string> = new Set();

/** The projects that already hold this page, under any spelling of its address. */
function useProjectsWithLink(url: string | undefined): ReadonlySet<string> {
  const { projectLinks } = useProjects();
  return url ? projectsWithLink(projectLinks, url) : NOT_SAVED;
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
  onSave: (request: SaveLinkRequest) => void;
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
      data-save-link={url}
      aria-label={label}
      title={label}
      onClick={(event) => {
        // Beside a link inside clickable chat content: never follow the link.
        event.preventDefault();
        event.stopPropagation();
        onSave({ url, title, position: buttonsForLink(url).indexOf(event.currentTarget) });
      }}
      className={cn(
        // A 20px target, larger than its icon, so it is not tapped in place of the link.
        "ml-0.5 -my-1 inline-flex h-5 w-5 items-center justify-center rounded align-middle transition-colors",
        "hover:bg-muted hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
        isSaved ? "text-primary" : "text-muted-foreground/70"
      )}
    >
      <Icon className="h-3 w-3" />
    </button>
  );
}

interface SaveLinkDialogProps {
  /** The link being saved; null when the picker is closed. */
  target: SaveLinkRequest | null;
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
  // The saves in progress: project id (or "new") by page. Kept by page, not by
  // target, so closing and reopening the picker during a slow save does not
  // offer it again, while another link's picker stays usable.
  const [pendingSaves, setPendingSaves] = useState<ReadonlyMap<string, string>>(new Map());
  const saving = target ? pendingSaves.get(linkMatchKey(target.url)) ?? null : null;
  const targetRef = useRef(target);
  targetRef.current = target;
  const lastTargetRef = useRef(target);
  if (target) lastTargetRef.current = target;
  const [isCreating, setIsCreating] = useState(false);
  const [newTitle, setNewTitle] = useState("");

  const close = () => {
    setIsCreating(false);
    setNewTitle("");
    onClose();
  };

  // The button that opened the picker is gone by now, rebuilt with the chat's
  // links, so focus goes to the one in its place.
  const focusOpener = (event: Event) => {
    const opener = lastTargetRef.current;
    const button = opener && buttonsForLink(opener.url)[opener.position];
    if (!button) return;
    event.preventDefault();
    button.focus({ preventScroll: true });
  };

  const openProjectAction = (projectId: string) => ({
    label: "Open project",
    onClick: () => navigate(`/projects/${projectId}`),
  });

  // This warning covers the "Saved to" toast, so it opens the project too.
  const warnNotCaptured = (projectId: string, status: number | null, body: unknown) =>
    toast.warning("The link is saved, but its page could not be captured", {
      description: captureFailureMessage(status, body),
      action: openProjectAction(projectId),
    });

  const captureInBackground = async ({ url, title }: SaveLinkTarget, projectId: string, linkId: string) => {
    try {
      const { data, error } = await supabase.functions.invoke("archive-url", {
        body: { url, projectId, title: title || undefined },
      });
      if (error || !data?.archiveId) {
        const { status, body } = await readFunctionError(error);
        await updateProjectLink(linkId, { archiveStatus: "failed" });
        warnNotCaptured(projectId, status, body);
        return;
      }
      await updateProjectLink(linkId, { archiveId: data.archiveId, archiveStatus: "success" });
    } catch (err) {
      console.error("Capturing a saved chat link failed", err);
      await updateProjectLink(linkId, { archiveStatus: "failed" });
      warnNotCaptured(projectId, null, null);
    }
  };

  const startSaving = (link: SaveLinkTarget, projectId: string) =>
    setPendingSaves((current) => new Map(current).set(linkMatchKey(link.url), projectId));

  const finishSaving = (link: SaveLinkTarget) =>
    setPendingSaves((current) => {
      const next = new Map(current);
      next.delete(linkMatchKey(link.url));
      return next;
    });

  const saveTo = async (link: SaveLinkTarget, projectId: string, projectTitle: string) => {
    startSaving(link, projectId);
    try {
      // addProjectLink shows its own error toast and returns null on failure.
      const linkId = await addProjectLink(projectId, link.url, link.title || link.url);
      if (!linkId) return;
      if (targetRef.current === link) close();
      toast.success(`Saved to ${projectTitle}`, {
        description: link.title && link.title !== link.url ? link.title : undefined,
        action: openProjectAction(projectId),
      });
      void captureInBackground(link, projectId, linkId);
    } finally {
      finishSaving(link);
    }
  };

  const saveToProject = (projectId: string, projectTitle: string) => {
    if (!target || savedIn.has(projectId) || saving) return;
    void saveTo(target, projectId, projectTitle);
  };

  const createAndSave = async () => {
    const projectTitle = newTitle.trim();
    if (!target || !projectTitle || saving) return;
    const link = target;
    startSaving(link, "new");
    const projectId = await createProject(projectTitle, "");
    if (!projectId) {
      finishSaving(link);
      return;
    }
    // The project exists now and is in the list: if saving the link fails, the
    // user retries by picking it there, not by creating it a second time.
    if (targetRef.current === link) cancelCreate();
    // Closing the picker does not cancel a save already started, here as for a
    // listed project: stopping now would leave an empty project behind.
    await saveTo(link, projectId, projectTitle);
  };

  const cancelCreate = () => {
    setIsCreating(false);
    setNewTitle("");
  };

  return (
    <Dialog open={target !== null} onOpenChange={(next) => !next && close()}>
      <DialogContent
        className="sm:max-w-md max-h-[90vh] overflow-hidden flex flex-col"
        onCloseAutoFocus={focusOpener}
      >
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
                      onClick={() => saveToProject(project.id, project.title)}
                      disabled={saved || saving !== null}
                    >
                      <FolderOpen className="h-4 w-4 mr-3 shrink-0" />
                      <span className="truncate flex-1 text-left">{project.title}</span>
                      {saved ? (
                        <span className="ml-2 flex shrink-0 items-center gap-1 text-xs text-primary">
                          <Check className="h-3.5 w-3.5" />
                          Saved
                        </span>
                      ) : saving === project.id ? (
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
              disabled={saving !== null}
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
                <Button size="sm" className="flex-1" onClick={() => void createAndSave()} disabled={!newTitle.trim() || saving !== null}>
                  {saving === "new" ? <Loader2 className="h-4 w-4 animate-spin" /> : "Create & Save"}
                </Button>
              </div>
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
