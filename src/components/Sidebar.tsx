import { Link, useLocation } from "react-router-dom";
import { useAuth } from "../contexts/AuthContext";
import { Library, MessageSquare, Bot, User, LogOut, MessageCircle, Plus } from "lucide-react";
import { Button } from "./ui/button";
import { useState } from "react";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "./ui/popover";
import MackniacLogo from "@/assets/MackniacLogo.svg";

export function Sidebar() {
  const location = useLocation();
  const { user, logout } = useAuth();
  
  const isActive = (path: string) => {
    return location.pathname === path || location.pathname.startsWith(path + "/");
  };
  
  return (
    <div className="w-20 h-screen flex flex-col text-sidebar-foreground border-r bg-mine-shaft-900 overflow-hidden">
      {/* Small centered logo */}
      <div className="p-3 flex justify-center">
        <img 
          src={MackniacLogo} 
          alt="Mackniac Logo" 
          className="h-10 w-10 object-contain" 
        />
      </div>

      {/* New Chat Button */}
      <div className="px-2 py-2">
        <Link to="/chat">
          <Button 
            className="w-full bg-shakespeare-500 hover:bg-shakespeare-600 text-white rounded-lg p-2 flex items-center justify-center h-10"
          >
            <Plus className="h-5 w-5" />
          </Button>
        </Link>
      </div>

      {/* Navigation */}
      <nav className="px-2 py-3 flex-1 overflow-y-auto flex flex-col items-center">
        <NavItem to="/" icon={<MessageSquare className="h-6 w-6" />} label="Chat" isActive={isActive("/") || isActive("/chat")} />
        <NavItem to="/feed" icon={<Library className="h-6 w-6" />} label="Library" isActive={isActive("/feed")} />
        
        {user?.roles?.includes('admin') && (
          <>
            <NavItem to="/agents" icon={<Bot className="h-6 w-6" />} label="Agent" isActive={isActive("/agents")} />
            <NavItem to="/feedback" icon={<MessageCircle className="h-6 w-6" />} label="Feedback" isActive={isActive("/feedback")} />
          </>
        )}
      </nav>

      {/* Avatar only user section */}
      <div className="p-3 flex justify-center">
        <UserProfileSection user={user} logout={logout} />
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
    <Link to={to} className="w-full flex justify-center mb-2">
      <div className={`flex flex-col items-center gap-1 w-full transition-opacity duration-200 ${
        isActive ? 'text-sidebar-foreground' : 'opacity-60 hover:opacity-100 text-sidebar-foreground'
      }`}>
        <div className={`p-2.5 rounded-xl transition-colors ${
          isActive ? 'bg-mine-shaft-800' : 'hover:bg-mine-shaft-800/50'
        }`}>
          {icon}
        </div>
        <span className="text-[10px] font-medium">{label}</span>
      </div>
    </Link>
  );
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
        <button className="p-1 rounded-full hover:bg-mine-shaft-700 transition-colors">
          <img 
            src={user?.avatar_url || "/lovable-uploads/0b174375-f83e-4959-95f0-a2efbf5738f9.png"} 
            alt="User Avatar" 
            className="h-10 w-10 rounded-full object-cover" 
          />
        </button>
      </PopoverTrigger>
      <PopoverContent 
        align="center" 
        side="right"
        className="w-48 bg-mine-shaft-800 border-mine-shaft-700 p-1"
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