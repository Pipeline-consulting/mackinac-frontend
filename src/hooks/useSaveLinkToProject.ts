import { useNavigate } from "react-router-dom";
import { toast } from "sonner";

import { useProjects } from "@/contexts/ProjectsContext";
import { supabase } from "@/integrations/supabase/client";
import { readCaptureFailure } from "@/lib/urlSnapshots";
import { joinInFlight } from "@/utils/linkActions";
import { captureFailureMessage, duplicateLinkKey } from "@/utils/savedLinks";

/** Saves still on their way, by project and link: the new link's id, or null when the save failed. */
const savesInFlight = new Map<string, Promise<string | null>>();

interface LinkToSave {
  url: string;
  /** Used as the saved resource's title; the address when empty. */
  title: string;
}

interface SaveLinkOptions {
  /** Called as soon as the link is added, before the confirmation. */
  onAdded?: () => void;
  /** Offers "Open project" with the confirmation. Off where the user is already in the project. */
  offerOpenProject?: boolean;
}

/**
 * Saves a web link as a resource of a project, the way the project's own Add
 * URL does (PIP-660, PIP-522): the link is added at once and its page is
 * captured in the background. Shared by the chat's project picker and the
 * menu of a link inside a saved resource.
 */
export function useSaveLinkToProject() {
  const navigate = useNavigate();
  const { addProjectLink, updateProjectLink } = useProjects();

  return async function saveLinkToProject(
    link: LinkToSave,
    projectId: string,
    projectTitle: string,
    { onAdded, offerOpenProject = true }: SaveLinkOptions = {}
  ): Promise<boolean> {
    const openProjectAction = offerOpenProject
      ? { label: "Open project", onClick: () => navigate(`/projects/${projectId}`) }
      : undefined;

    // This warning covers the "Saved to" toast, so it opens the project too.
    const warnNotCaptured = (status: number | null, body: unknown) =>
      toast.warning("The link is saved, but its page could not be captured", {
        description: captureFailureMessage(status, body),
        action: openProjectAction,
      });

    const captureInBackground = async (linkId: string) => {
      try {
        const { data, error } = await supabase.functions.invoke("archive-url", {
          body: { url: link.url, projectId, title: link.title || undefined },
        });
        if (error || !data?.archiveId) {
          const failure = await readCaptureFailure(error);
          await updateProjectLink(linkId, { archiveStatus: "failed" });
          warnNotCaptured(failure?.status ?? null, failure?.body ?? null);
          return;
        }
        await updateProjectLink(linkId, { archiveId: data.archiveId, archiveStatus: "success" });
      } catch (err) {
        console.error("Capturing a saved link failed", err);
        await updateProjectLink(linkId, { archiveStatus: "failed" });
        warnNotCaptured(null, null);
      }
    };

    // addProjectLink shows its own error toast and returns null on failure.
    const { result, joined } = joinInFlight(savesInFlight, `${projectId} ${duplicateLinkKey(link.url)}`, () =>
      addProjectLink(projectId, link.url, link.title || link.url)
    );
    const linkId = await result;
    if (!linkId) return false;
    onAdded?.();
    // The first save confirms it and captures the page.
    if (joined) return true;
    toast.success(`Saved to ${projectTitle}`, {
      description: link.title && link.title !== link.url ? link.title : undefined,
      action: openProjectAction,
    });
    void captureInBackground(linkId);
    return true;
  };
}
