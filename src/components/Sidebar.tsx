import { Link, useLocation } from "react-router-dom";
import { useAuth } from "../contexts/AuthContext";
import { Button } from "./ui/button";
import { Search, BarChart2, MessageSquare, Database, History, User, LogOut } from "lucide-react";
import { CommandBar } from "./CommandBar";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "./ui/dropdown-menu";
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
      <div className="p-4 border-b border-mine-shaft-800">
        <img src="/lovable-uploads/966fde04-772c-41e2-b419-dfdaa54503c3.png" alt="Mackinac Center Logo" className="h-8 w-full object-contain" />
      </div>
      
      <div className="p-3">
        <CommandBar />
      </div>

      <nav className="p-2 flex-1 overflow-y-auto">
        <NavItem to="/" icon={<BarChart2 className="h-5 w-5" />} label="Feed" isActive={isActive("/")} />
        <NavItem to="/chat" icon={<MessageSquare className="h-5 w-5" />} label="Chat" isActive={isActive("/chat")} />
        {/* Only show AI Agents to Admin users */}
        {user?.role === "Admin" && (
          <NavItem to="/agents" icon={<MessageSquare className="h-5 w-5" />} label="AI Agent" isActive={isActive("/agents")} />
        )}
        {/* <NavItem to="/sources" icon={<Database className="h-5 w-5" />} label="Sources" isActive={isActive("/sources")} /> */}

        <NavItem to="/history" icon={<History className="h-5 w-5" />} label="History" isActive={isActive("/history")} />
      </nav>

      <div className="p-3 border-t border-mine-shaft-800 py-[15px]">
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" className="w-full justify-start gap-3 hover:bg-shakespeare-50 hover:text-shakespeare-700">
              <img 
                src={user?.avatar_url || "/lovable-uploads/0b174375-f83e-4959-95f0-a2efbf5738f9.png"} 
                alt="User Avatar" 
                className="h-5 w-5 rounded-full object-cover" 
              />
              <div className="flex flex-col items-start">
                <span className="text-sm font-medium">{user?.name || 'User'}</span>
                <span className="text-xs text-muted-foreground">{user?.email}</span>
              </div>
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-56">
            <DropdownMenuItem asChild>
              <Link to="/settings" className="flex items-center gap-2">
                <User className="h-4 w-4" />
                Settings
              </Link>
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem onClick={async () => {
              try {
                await logout();
              } catch (error) {
                console.error('Logout failed:', error);
              }
            }} className="flex items-center gap-2 text-red-600 focus:text-red-600">
              <LogOut className="h-4 w-4" />
              Sign out
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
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