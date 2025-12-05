import { useEffect } from "react";
import { useLocation, useNavigate } from "react-router-dom";

export const URLDecoder = ({ children }: { children: React.ReactNode }) => {
  const location = useLocation();
  const navigate = useNavigate();

  useEffect(() => {
    // Check if the pathname contains encoded query string characters
    if (location.pathname.includes("%3F") || location.pathname.includes("%3D")) {
      try {
        const decoded = decodeURIComponent(location.pathname);
        const questionMarkIndex = decoded.indexOf("?");
        
        if (questionMarkIndex !== -1) {
          const path = decoded.substring(0, questionMarkIndex);
          const queryString = decoded.substring(questionMarkIndex);
          navigate(path + queryString, { replace: true });
        }
      } catch (e) {
        // If decoding fails, let normal routing handle it
        console.error("URL decode error:", e);
      }
    }
  }, [location.pathname, navigate]);

  return <>{children}</>;
};
