import { useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { useWorkspace } from "@/contexts/WorkspaceContext";
import { useIsMobile } from "@/hooks/use-mobile";

interface MobileAdvancementRedirectProps {
  children: React.ReactNode;
  /** False renders the children as they are, without the redirect. */
  enabled?: boolean;
}

export function MobileAdvancementRedirect({ children, enabled = true }: MobileAdvancementRedirectProps) {
  const navigate = useNavigate();
  const { workspace } = useWorkspace();
  const isMobile = useIsMobile();
  const redirects = enabled && isMobile && workspace === "advancement";

  useEffect(() => {
    // If on mobile and in Advancement workspace, redirect to AI Notes
    if (redirects) {
      navigate("/ai-notes", { replace: true });
    }
  }, [redirects, navigate]);

  // If we're about to redirect, don't render children to avoid flash
  if (redirects) {
    return null;
  }

  return <>{children}</>;
}
