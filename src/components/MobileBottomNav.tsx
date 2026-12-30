import { Link, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../contexts/AuthContext";
import { useNewUI } from "../hooks/useNewUI";
import { Calendar, Settings, Home } from "lucide-react";

export function MobileBottomNav() {
  const location = useLocation();
  const navigate = useNavigate();
  const { user } = useAuth();
  const { enabled: newUI } = useNewUI();

  const isActive = (path: string) => {
    return location.pathname === path || location.pathname.startsWith(path + "/");
  };

  const handleHomeClick = () => {
    navigate('/ai-notes');
  };

  const isHomeActive = () => {
    return location.pathname === "/ai-notes" || location.pathname.startsWith("/ai-notes/");
  };

  return (
    <nav
      className={`fixed bottom-0 left-0 right-0 z-50 border-t md:hidden safe-area-bottom ${
        // The labels use the sidebar text colour, so the New UI bar uses the sidebar background.
        newUI ? 'bg-sidebar border-border' : 'bg-mine-shaft-900 border-mine-shaft-700'
      }`}
    >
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

        {/* Manage - Admin only */}
        {user?.roles?.includes('admin') && (
          <NavItem
            to="/ai-notes-management"
            icon={<Calendar className="h-5 w-5" />}
            label="Manage"
            isActive={isActive("/ai-notes-management")}
          />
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
