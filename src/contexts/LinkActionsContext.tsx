import { createContext, useContext, type ReactNode } from "react";

/**
 * The project whose saved resource is on screen (PIP-522). A link clicked in
 * the resource then offers "Open in new tab" and "Save to project", and the
 * link is saved to this project. Outside a project there is no value, and a
 * link opens as it did before.
 */
const LinkActionsContext = createContext<string | null>(null);

export function LinkActionsProvider({ projectId, children }: { projectId: string; children: ReactNode }) {
  return <LinkActionsContext.Provider value={projectId}>{children}</LinkActionsContext.Provider>;
}

/** The project a clicked link is saved to, or null outside a project's saved resources. */
export function useLinkActionsProject(): string | null {
  return useContext(LinkActionsContext);
}
