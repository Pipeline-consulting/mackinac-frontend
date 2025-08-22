import { Link, useLocation } from "react-router-dom";
import { useAuth } from "../contexts/AuthContext";
import { Button } from "./ui/button";
import { Search, BarChart2, MessageSquare, Database, Bot, User, LogOut, Scale, History } from "lucide-react";
import { CommandBar } from "./CommandBar";
import { useState } from "react";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "./ui/popover";
export function Sidebar() {
  const location = useLocation();
  const {
    user,
    logout
  } = useAuth();
  const isActive = (path: string) => {
    return location.pathname === path || location.pathname.startsWith(path + "/");
  };
  return <div className="w-56 h-screen flex flex-col text-sidebar-foreground border-r bg-mine-shaft-900 overflow-hidden">
      <div className="p-4">
        <img src="/lovable-uploads/966fde04-772c-41e2-b419-dfdaa54503c3.png" alt="Mackinac Center Logo" className="h-11 w-full object-contain" />
      </div>
      
      <div className="p-3">
        <CommandBar />
      </div>

      <nav className="p-2 flex-1 overflow-y-auto">
        <NavItem to="/" icon={<BarChart2 className="h-5 w-5" />} label="Feed" isActive={isActive("/")} />
        <NavItem to="/mcl" icon={<Scale className="h-5 w-5" />} label="MCL" isActive={isActive("/mcl")} />
        <NavItem to="/chat" icon={<MessageSquare className="h-5 w-5" />} label="Chat" isActive={isActive("/chat")} />
        {/* Only show AI Agents to Admin users */}
        {user?.role === "Admin" && (
          <NavItem to="/agents" icon={<Bot className="h-5 w-5" />} label="AI Agent" isActive={isActive("/agents")} />
        )}
        {/* Only show History to Admin users */}
        {user?.role === "Admin" && (
          <NavItem to="/history" icon={<History className="h-5 w-5" />} label="History" isActive={isActive("/history")} />
        )}
        {/* <NavItem to="/sources" icon={<Database className="h-5 w-5" />} label="Sources" isActive={isActive("/sources")} /> */}
      </nav>

      <div className="p-3 py-[15px]">
        <UserProfileSection user={user} logout={logout} />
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
      <Button variant={isActive ? "default" : "ghost"} className={`w-full justify-start gap-3 mb-1 ${isActive ? 'bg-shakespeare-500 text-white hover:bg-shakespeare-600' : 'hover:bg-mine-shaft-700 hover:text-sidebar-foreground'}`}>
        {icon}
        <span>{label}</span>
      </Button>
    </Link>;
}

interface UserProfileSectionProps {
  user: any;
  logout: () => void;
}

function UserProfileSection({ user, logout }: UserProfileSectionProps) {
  const [isOpen, setIsOpen] = useState(false);

  return (
    <Popover open={isOpen} onOpenChange={setIsOpen}>
      <PopoverTrigger asChild>
        <button className="w-full flex items-center gap-3 p-2 rounded-md hover:bg-mine-shaft-700 transition-colors">
          <img 
            src={user?.avatar_url || "/lovable-uploads/0b174375-f83e-4959-95f0-a2efbf5738f9.png"} 
            alt="User Avatar" 
            className="h-6 w-6 rounded-full object-cover flex-shrink-0" 
          />
          <div className="flex flex-col text-left min-w-0">
            <span className="text-sm font-medium text-sidebar-foreground truncate w-full">{user?.name || 'User'}</span>
            <span className="text-xs text-muted-foreground truncate w-full">{user?.email}</span>
          </div>
        </button>
      </PopoverTrigger>
      <PopoverContent 
        align="end" 
        side="top"
        className="w-56 bg-mine-shaft-800 border-mine-shaft-700 p-1"
      >
        <Link 
          to="/settings" 
          className="flex items-center gap-2 px-3 py-2 text-sm rounded-md hover:bg-mine-shaft-700 transition-colors text-sidebar-foreground"
          onClick={() => setIsOpen(false)}
        >
          <User className="h-4 w-4" />
          Settings
        </Link>
        <div className="h-px bg-mine-shaft-700 my-1" />
        <button 
          onClick={() => {
            try {
              logout();
              setIsOpen(false);
            } catch (error) {
              console.error('Logout failed:', error);
            }
          }}
          className="w-full flex items-center gap-2 px-3 py-2 text-sm rounded-md hover:bg-mine-shaft-700 transition-colors text-red-400 hover:text-red-300"
        >
          <LogOut className="h-4 w-4" />
          Sign out
        </button>
      </PopoverContent>
    </Popover>
  );
}