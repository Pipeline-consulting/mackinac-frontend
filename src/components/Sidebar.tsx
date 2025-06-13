
import { Link, useLocation } from "react-router-dom";
import { useAuth } from "../contexts/AuthContext";
import { Button } from "./ui/button";
import { Search, BarChart2, MessageSquare, Database, History, User } from "lucide-react";
import { CommandBar } from "./CommandBar";

export function Sidebar() {
  const location = useLocation();
  const {
    user
  } = useAuth();
  const isActive = (path: string) => {
    return location.pathname === path || location.pathname.startsWith(path + "/");
  };
  return <div className="w-56 h-screen flex flex-col text-sidebar-foreground border-r bg-mine-shaft-900 overflow-hidden">
      <div className="p-4 border-b border-mine-shaft-800">
        <img 
          src="/lovable-uploads/966fde04-772c-41e2-b419-dfdaa54503c3.png" 
          alt="Mackinac Center Logo" 
          className="h-8 w-full object-contain"
        />
      </div>
      
      <div className="p-3">
        <CommandBar />
      </div>

      <nav className="p-2 flex-1 overflow-y-auto">
        <NavItem to="/chat" icon={<MessageSquare className="h-5 w-5" />} label="Chat" isActive={isActive("/chat")} />
        <NavItem to="/" icon={<BarChart2 className="h-5 w-5" />} label="Feed" isActive={isActive("/")} />
        <NavItem to="/agents" icon={<MessageSquare className="h-5 w-5" />} label="AI Agent" isActive={isActive("/agents")} />
        <NavItem to="/sources" icon={<Database className="h-5 w-5" />} label="Sources" isActive={isActive("/sources")} />
        <NavItem to="/history" icon={<History className="h-5 w-5" />} label="History" isActive={isActive("/history")} />
      </nav>

      <div className="p-3 border-t border-mine-shaft-800">
        <Link to="/settings">
          <Button variant="ghost" className="w-full justify-start gap-3 hover:bg-mine-shaft-700 hover:text-sidebar-foreground">
            <User className="h-5 w-5" />
            <span>User Profile</span>
          </Button>
        </Link>
      </div>
    </div>;
}

interface NavItemProps {
  to: string;
  icon: React.ReactNode;
  label: string;
  isActive: boolean;
}

function NavItem({
  to,
  icon,
  label,
  isActive
}: NavItemProps) {
  return <Link to={to}>
      <Button 
        variant={isActive ? "default" : "ghost"} 
        className={`w-full justify-start gap-3 mb-1 ${
          isActive 
            ? 'bg-primary text-primary-foreground hover:bg-primary/90' 
            : 'hover:bg-mine-shaft-700 hover:text-sidebar-foreground'
        }`}
      >
        {icon}
        <span>{label}</span>
      </Button>
    </Link>;
}
