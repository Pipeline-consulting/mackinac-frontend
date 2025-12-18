import { Link, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../contexts/AuthContext";
import { User, LogOut, Star } from "lucide-react";
import { useState, useRef } from "react";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "./ui/popover";
import {
  HoverCard,
  HoverCardContent,
  HoverCardTrigger,
} from "./ui/hover-card";
import MackniacLogo from "@/assets/MackniacLogo.svg";
import { useStarredConversations } from "@/contexts/StarredConversationsContext";
import { 
  MessageCircleMoreIcon, 
  FileTextIcon, 
  ZapIcon, 
  HeartIcon, 
  ArrowUpIcon, 
  PlusIcon 
} from "./icons";

export function Sidebar() {
  const location = useLocation();
  const navigate = useNavigate();
  const { user, logout } = useAuth();
  const { starredConversations, toggleStar } = useStarredConversations();
  
  const isActive = (path: string) => {
    return location.pathname === path || location.pathname.startsWith(path + "/");
  };

  const handleNewChat = () => {
    sessionStorage.removeItem('activeConversationId');
    navigate('/chat', { replace: true });
  };

  const activeConversationId = sessionStorage.getItem('activeConversationId');
  const chatUrl = activeConversationId ? `/chat?conversation=${activeConversationId}` : '/';
  
  return (
    <div className="w-16 h-screen flex flex-col text-sidebar-foreground border-r bg-mine-shaft-900 overflow-hidden">
      {/* Logo */}
      <div className="p-3 flex justify-center">
        <div className="group cursor-pointer">
          <img 
            src={MackniacLogo} 
            alt="Mackinac Logo" 
            className="h-10 w-10 object-contain transition-all duration-200 
              brightness-0 invert 
              group-hover:scale-110 group-hover:brightness-100 group-hover:invert-0 
              group-hover:[filter:invert(48%)_sepia(79%)_saturate(383%)_hue-rotate(156deg)_brightness(94%)_contrast(91%)]"
          />
        </div>
      </div>

      {/* New Chat Button */}
      <div className="w-full flex justify-center py-2">
        <button onClick={handleNewChat}>
          <div className="rounded-full bg-shakespeare-500 hover:bg-shakespeare-600 transition-colors cursor-pointer flex items-center p-2.5 justify-center">
            <PlusIcon size={24} className="text-white" />
          </div>
        </button>
      </div>

      {/* Navigation */}
      <nav className="px-2 py-3 flex-1 overflow-y-auto flex flex-col">
        <div className="flex flex-col items-center">
          <AnimatedNavItem 
            to={chatUrl}
            icon={MessageCircleMoreIcon} 
            label="Chat" 
            isActive={isActive("/") || isActive("/chat")} 
          />
          <AnimatedNavItem 
            to="/feed" 
            icon={FileTextIcon} 
            label="Library" 
            isActive={isActive("/feed")} 
          />
          
          {user?.roles?.includes('admin') && (
            <AnimatedNavItem 
              to="/agents" 
              icon={ZapIcon} 
              label="Agent" 
              isActive={isActive("/agents")} 
            />
          )}

          {/* Starred Conversations - Only show if there are starred items */}
          {starredConversations.length > 0 && (
            <StarredNavItem 
              starredConversations={starredConversations} 
              toggleStar={toggleStar} 
            />
          )}
        </div>

        {/* Feedback - positioned at bottom of nav, above user section */}
        <div className="mt-auto flex flex-col items-center">
          <AnimatedNavItem 
            to="/ideas" 
            icon={ArrowUpIcon} 
            label="Feedback" 
            isActive={isActive("/ideas")} 
          />
        </div>
      </nav>

      {/* User Section */}
      <div className="p-3 flex justify-center">
        <UserProfileSection user={user} logout={logout} />
      </div>
    </div>
  );
}

interface AnimatedNavItemProps {
  to: string;
  icon: React.ComponentType<{ size?: number; className?: string }>;
  label: string;
  isActive: boolean;
}

function AnimatedNavItem({ to, icon: Icon, label, isActive }: AnimatedNavItemProps) {
  const containerRef = useRef<HTMLDivElement>(null);

  const handleMouseEnter = () => {
    // Trigger the icon's animation by dispatching a mouseenter event to the icon container
    const iconElement = containerRef.current?.querySelector('.cursor-pointer');
    if (iconElement) {
      iconElement.dispatchEvent(new MouseEvent('mouseenter', { bubbles: true }));
    }
  };

  const handleMouseLeave = () => {
    const iconElement = containerRef.current?.querySelector('.cursor-pointer');
    if (iconElement) {
      iconElement.dispatchEvent(new MouseEvent('mouseleave', { bubbles: true }));
    }
  };

  return (
    <Link to={to} className="w-full flex justify-center mb-2">
      <div 
        ref={containerRef}
        className={`flex flex-col items-center gap-1 w-full transition-opacity duration-200 ${
          isActive ? 'text-sidebar-foreground' : 'opacity-60 hover:opacity-100 text-sidebar-foreground'
        }`}
        onMouseEnter={handleMouseEnter}
        onMouseLeave={handleMouseLeave}
      >
        <div className={`p-2.5 rounded-xl transition-colors ${
          isActive ? 'bg-mine-shaft-800' : 'hover:bg-mine-shaft-800/50'
        }`}>
          <Icon size={24} />
        </div>
        <span className="text-[10px] font-medium">{label}</span>
      </div>
    </Link>
  );
}

interface StarredNavItemProps {
  starredConversations: Array<{ external_conversation_id: string; title: string }>;
  toggleStar: (id: string, title: string) => void;
}

function StarredNavItem({ starredConversations, toggleStar }: StarredNavItemProps) {
  const containerRef = useRef<HTMLDivElement>(null);

  const handleMouseEnter = () => {
    const iconElement = containerRef.current?.querySelector('.cursor-pointer');
    if (iconElement) {
      iconElement.dispatchEvent(new MouseEvent('mouseenter', { bubbles: true }));
    }
  };

  const handleMouseLeave = () => {
    const iconElement = containerRef.current?.querySelector('.cursor-pointer');
    if (iconElement) {
      iconElement.dispatchEvent(new MouseEvent('mouseleave', { bubbles: true }));
    }
  };

  return (
    <HoverCard openDelay={100} closeDelay={200}>
      <HoverCardTrigger asChild>
        <div 
          ref={containerRef}
          className="w-full flex justify-center mb-2 cursor-pointer"
          onMouseEnter={handleMouseEnter}
          onMouseLeave={handleMouseLeave}
        >
          <div className="flex flex-col items-center gap-1 w-full transition-opacity duration-200 opacity-60 hover:opacity-100 text-sidebar-foreground">
            <div className="p-2.5 rounded-xl transition-colors hover:bg-mine-shaft-800/50">
              <HeartIcon size={24} />
            </div>
            <span className="text-[10px] font-medium">Starred</span>
          </div>
        </div>
      </HoverCardTrigger>
      <HoverCardContent 
        side="right" 
        align="start"
        className="w-56 bg-mine-shaft-800 border-mine-shaft-700 p-2"
      >
        <div className="text-xs font-medium text-sidebar-foreground/60 uppercase tracking-wider mb-2 px-2">
          Starred Conversations
        </div>
        <div className="max-h-64 overflow-y-auto">
          {starredConversations.map((conv) => (
            <div
              key={conv.external_conversation_id}
              className="group relative flex items-center"
            >
              <Link
                to={`/chat?conversation=${conv.external_conversation_id}`}
                className="flex-1 px-2 py-1.5 pr-8 text-sm text-sidebar-foreground/80 hover:text-sidebar-foreground hover:bg-mine-shaft-700 rounded-lg truncate transition-colors"
              >
                {conv.title || 'Untitled'}
              </Link>
              <button
                onClick={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  toggleStar(conv.external_conversation_id, conv.title || 'Untitled');
                }}
                className="absolute right-1 p-1 opacity-0 group-hover:opacity-100 hover:bg-mine-shaft-600 rounded transition-all"
                title="Unstar conversation"
              >
                <Star className="h-3.5 w-3.5 fill-yellow-500 text-yellow-500" />
              </button>
            </div>
          ))}
        </div>
      </HoverCardContent>
    </HoverCard>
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
        <button className="p-1 rounded-full hover:bg-mine-shaft-700 transition-colors flex-shrink-0">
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
