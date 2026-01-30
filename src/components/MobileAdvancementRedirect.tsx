import { useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { useWorkspace } from "@/contexts/WorkspaceContext";
import { useIsMobile } from "@/hooks/use-mobile";

interface MobileAdvancementRedirectProps {
  children: React.ReactNode;
}

export function MobileAdvancementRedirect({ children }: MobileAdvancementRedirectProps) {
  const navigate = useNavigate();
  const { workspace } = useWorkspace();
  const isMobile = useIsMobile();

  useEffect(() => {
    // If on mobile and in Advancement workspace, redirect to AI Notes
    if (isMobile && workspace === "advancement") {
      navigate("/ai-notes", { replace: true });
    }
  }, [isMobile, workspace, navigate]);

  // If we're about to redirect, don't render children to avoid flash
  if (isMobile && workspace === "advancement") {
    return null;
  }

  return <>{children}</>;
}
