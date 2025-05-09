
import { Link, useLocation } from "react-router-dom";
import { useAuth } from "../contexts/AuthContext";
import { Button } from "./ui/button";
import { 
  Search, 
  BarChart2,
  MessageSquare, 
  Database, 
  History,
  User, 
} from "lucide-react";

export function Sidebar() {
  const location = useLocation();
  const { user } = useAuth();
  
  const isActive = (path: string) => {
    return location.pathname === path || location.pathname.startsWith(path + "/");
  };

  return (
    <div className="w-56 min-h-screen bg-sidebar text-sidebar-foreground border-r">
      <div className="p-4 border-b border-gray-800">
        <h1 className="text-lg font-semibold">Mackinaw Center</h1>
      </div>
      
      <div className="p-3">
        <div className="relative">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
          <input 
            className="w-full pl-9 pr-3 py-2 bg-sidebar-foreground/10 rounded-md text-sm"
            placeholder="Search"
            type="search"
          />
        </div>
      </div>

      <nav className="p-2">
        <NavItem 
          to="/" 
          icon={<BarChart2 className="h-5 w-5" />} 
          label="Feed" 
          isActive={isActive("/")}
        />
        <NavItem 
          to="/agents" 
          icon={<MessageSquare className="h-5 w-5" />} 
          label="AI Agent" 
          isActive={isActive("/agents")}
        />
        <NavItem 
          to="/sources" 
          icon={<Database className="h-5 w-5" />} 
          label="Sources" 
          isActive={isActive("/sources")}
        />
        <NavItem 
          to="/history" 
          icon={<History className="h-5 w-5" />} 
          label="History" 
          isActive={isActive("/history")}
        />
      </nav>

      <div className="absolute bottom-0 left-0 w-56 p-3 border-t border-gray-800">
        <Link to="/settings">
          <Button variant="ghost" className="w-full justify-start gap-3">
            <User className="h-5 w-5" />
            <span>User Profile</span>
          </Button>
        </Link>
      </div>
    </div>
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
    <Link to={to}>
      <Button 
        variant={isActive ? "secondary" : "ghost"} 
        className="w-full justify-start gap-3 mb-1"
      >
        {icon}
        <span>{label}</span>
      </Button>
    </Link>
  );
}
