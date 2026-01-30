import { Link, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../contexts/AuthContext";
import { useWorkspace } from "../contexts/WorkspaceContext";
import { Library, MessageSquare, FolderOpen, Calendar, Settings, Home } from "lucide-react";

export function MobileBottomNav() {
  const location = useLocation();
  const navigate = useNavigate();
  const { user } = useAuth();
  const { workspace } = useWorkspace();

  const isActive = (path: string) => {
    if (path === "/chat" || path === "/") {
      return location.pathname === "/" || location.pathname === "/chat" || location.pathname.startsWith("/chat");
    }
    return location.pathname === path || location.pathname.startsWith(path + "/");
  };

  const handleHomeClick = () => {
    if (workspace === 'research') {
      sessionStorage.removeItem('activeConversationId');
      navigate('/chat');
    } else {
      // Always go to Meeting Notes for Advancement workspace
      navigate('/ai-notes');
    }
  };

  const isHomeActive = () => {
    if (workspace === 'research') {
      return location.pathname === "/" || location.pathname === "/chat" || location.pathname.startsWith("/chat");
    }
    // For Advancement, Home is active on /ai-notes and its sub-routes
    return location.pathname === "/ai-notes" || location.pathname.startsWith("/ai-notes/");
  };

  return (
    <nav className="fixed bottom-0 left-0 right-0 z-50 bg-mine-shaft-900 border-t border-mine-shaft-700 md:hidden safe-area-bottom">
      <div className="flex items-center justify-around h-16 px-2">
        {/* Home button */}
        <button
          onClick={handleHomeClick}
          className={`flex flex-col items-center justify-center flex-1 py-2 transition-opacity ${
            isHomeActive()
              ? 'text-sidebar-foreground'
              : 'text-sidebar-foreground/60'
          }`}
        >
          <Home className="h-5 w-5" />
          <span className="text-[10px] mt-1 font-medium">Home</span>
        </button>

        {workspace === 'research' ? (
          <>
            <NavItem
              to="/projects"
              icon={<FolderOpen className="h-5 w-5" />}
              label="Projects"
              isActive={isActive("/projects")}
            />
            <NavItem
              to="/library"
              icon={<Library className="h-5 w-5" />}
              label="Library"
              isActive={isActive("/library")}
            />
          </>
        ) : (
          <>
            {user?.roles?.includes('admin') && (
              <NavItem
                to="/ai-notes-management"
                icon={<Calendar className="h-5 w-5" />}
                label="Manage"
                isActive={isActive("/ai-notes-management")}
              />
            )}
          </>
        )}

        {/* Settings */}
        <NavItem
          to="/settings"
          icon={<Settings className="h-5 w-5" />}
          label="Settings"
          isActive={isActive("/settings")}
        />
      </div>
    </nav>
  );
}

interface NavItemProps {
  to: string;
  icon: React.ReactNode;
  label: string;
  isActive: boolean;
}

function NavItem({ to, icon, label, isActive }: NavItemProps) {
  return (
    <Link
      to={to}
      className={`flex flex-col items-center justify-center flex-1 py-2 transition-opacity ${
        isActive ? 'text-sidebar-foreground' : 'text-sidebar-foreground/60'
      }`}
    >
      {icon}
      <span className="text-[10px] mt-1 font-medium">{label}</span>
    </Link>
  );
}
