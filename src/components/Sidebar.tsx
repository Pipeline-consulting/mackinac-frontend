import { Link, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../contexts/AuthContext";
import { Library, MessageSquare, Bot, User, LogOut, MessageCircle, Plus, ChevronRight, ChevronLeft } from "lucide-react";
import { useState, useEffect, useRef } from "react";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "./ui/popover";
import MackniacLogo from "@/assets/MackniacLogo.svg";
import MackinacLogoLight from "@/assets/MackinacLogo-Light.svg";
import { supabase } from "@/integrations/supabase/client";
import { useConversations } from "@/contexts/ConversationsContext";

interface StarredConversation {
  external_conversation_id: string;
  title: string;
}

export function Sidebar() {
  const location = useLocation();
  const navigate = useNavigate();
  const { user, logout } = useAuth();
  const [isExpanded, setIsExpanded] = useState(false);
  const [starredConversations, setStarredConversations] = useState<StarredConversation[]>([]);
  const { recentConversations, clearNewFlag } = useConversations();
  
  const isActive = (path: string) => {
    return location.pathname === path || location.pathname.startsWith(path + "/");
  };

  // Fetch starred conversations
  useEffect(() => {
    const fetchStarredConversations = async () => {
      if (!user?.id) return;
      
      const { data, error } = await supabase
        .from('agent_conversations')
        .select('external_conversation_id, title')
        .eq('user_id', user.id)
        .eq('pinned', true)
        .order('updated_at', { ascending: false });
      
      if (!error && data) {
        setStarredConversations(data.filter(c => c.external_conversation_id));
      }
    };

    fetchStarredConversations();
  }, [user?.id]);

  const handleNewChat = () => {
    sessionStorage.removeItem('activeConversationId');
    navigate('/chat', { replace: true });
  };
  
  return (
    <div className={`${isExpanded ? 'w-60' : 'w-20'} h-screen flex flex-col text-sidebar-foreground border-r bg-mine-shaft-900 overflow-hidden transition-all duration-200`}>
      {/* Logo */}
      <div className="p-3 flex justify-center">
        <img 
          src={isExpanded ? MackinacLogoLight : MackniacLogo} 
          alt="Mackinac Logo" 
          className={`object-contain transition-all duration-200 ${isExpanded ? 'h-8' : 'h-10 w-10'}`}
        />
      </div>

      {/* New Chat Button */}
      <div className={`w-full flex ${isExpanded ? 'px-3' : 'justify-center'} py-2`}>
        <button 
          onClick={handleNewChat}
          className={isExpanded ? 'w-full' : ''}
        >
          <div className={`rounded-xl bg-shakespeare-500 hover:bg-shakespeare-600 transition-colors cursor-pointer flex items-center ${isExpanded ? 'px-3 py-2 justify-center gap-2' : 'p-2.5 justify-center'}`}>
            <Plus className={`text-white ${isExpanded ? 'h-4 w-4' : 'h-6 w-6'}`} />
            {isExpanded && <span className="text-white text-sm font-medium">New Chat</span>}
          </div>
        </button>
      </div>

      {/* Navigation */}
      <nav className="px-2 py-3 flex-1 overflow-y-auto flex flex-col">
        <div className={`flex flex-col ${isExpanded ? 'items-stretch' : 'items-center'}`}>
          <NavItem 
            to={(() => {
              const activeId = sessionStorage.getItem('activeConversationId');
              return activeId ? `/chat?conversation=${activeId}` : '/';
            })()}
            icon={<MessageSquare className="h-6 w-6" />} 
            label="Chat" 
            isActive={isActive("/") || isActive("/chat")} 
            isExpanded={isExpanded} 
          />
          <NavItem to="/feed" icon={<Library className="h-6 w-6" />} label="Library" isActive={isActive("/feed")} isExpanded={isExpanded} />
          
          {user?.roles?.includes('admin') && (
            <>
              <NavItem to="/agents" icon={<Bot className="h-6 w-6" />} label="Agent" isActive={isActive("/agents")} isExpanded={isExpanded} />
              <NavItem to="/feedback" icon={<MessageCircle className="h-6 w-6" />} label="Feedback" isActive={isActive("/feedback")} isExpanded={isExpanded} />
            </>
          )}
        </div>

        {/* Starred Conversations Section - Only visible when expanded */}
        {isExpanded && starredConversations.length > 0 && (
          <div className="mt-4 px-1">
            <div className="px-2 py-1.5 text-xs font-medium text-sidebar-foreground/60 uppercase tracking-wider">
              Starred
            </div>
            <div className="max-h-48 overflow-y-auto scrollbar-thin scrollbar-thumb-mine-shaft-700 scrollbar-track-transparent">
              {starredConversations.map((conv) => (
                <Link
                  key={conv.external_conversation_id}
                  to={`/chat?conversation=${conv.external_conversation_id}`}
                  className="block px-2 py-1.5 text-sm text-sidebar-foreground/80 hover:text-sidebar-foreground hover:bg-mine-shaft-800/50 rounded-lg truncate transition-colors"
                >
                  {conv.title || 'Untitled'}
                </Link>
              ))}
            </div>
          </div>
        )}

        {/* Recent Conversations Section - Only visible when expanded */}
        {isExpanded && recentConversations.length > 0 && (
          <div className="mt-4 px-1">
            <div className="px-2 py-1.5 text-xs font-medium text-sidebar-foreground/60 uppercase tracking-wider">
              Recent
            </div>
            <div className="max-h-48 overflow-y-auto scrollbar-thin scrollbar-thumb-mine-shaft-700 scrollbar-track-transparent">
              {recentConversations.map((conv) => (
                <Link
                  key={conv.id}
                  to={`/chat?conversation=${conv.id}`}
                  className={`block px-2 py-1.5 text-sm text-sidebar-foreground/80 hover:text-sidebar-foreground hover:bg-mine-shaft-800/50 rounded-lg truncate transition-colors ${
                    conv.isNew ? 'animate-slide-in-top' : ''
                  }`}
                  onAnimationEnd={() => conv.isNew && clearNewFlag(conv.id)}
                >
                  {conv.title || 'Untitled'}
                </Link>
              ))}
            </div>
          </div>
        )}
      </nav>

      {/* User Section */}
      <div className="p-3">
        {isExpanded ? (
          <div className="flex items-center gap-3">
            <UserProfileSection user={user} logout={logout} isExpanded={isExpanded} />
            <div className="flex-1 min-w-0">
              <p className="text-sm font-medium text-sidebar-foreground truncate">
                {user?.name || 'User'}
              </p>
              <p className="text-xs text-sidebar-foreground/60 truncate">
                {user?.email || ''}
              </p>
            </div>
            <button
              onClick={() => setIsExpanded(!isExpanded)}
              className="p-1.5 rounded-lg hover:bg-mine-shaft-700 transition-colors text-sidebar-foreground/60 hover:text-sidebar-foreground flex-shrink-0"
            >
              <ChevronLeft className="h-5 w-5" />
            </button>
          </div>
        ) : (
          <div className="flex flex-col items-center gap-2">
            <button
              onClick={() => setIsExpanded(!isExpanded)}
              className="p-1.5 rounded-lg hover:bg-mine-shaft-700 transition-colors text-sidebar-foreground/60 hover:text-sidebar-foreground"
            >
              <ChevronRight className="h-5 w-5" />
            </button>
            <UserProfileSection user={user} logout={logout} isExpanded={isExpanded} />
          </div>
        )}
      </div>
    </div>
  );
}

interface NavItemProps {
  to: string;
  icon: React.ReactNode;
  label: string;
  isActive: boolean;
  isExpanded: boolean;
}

function NavItem({ to, icon, label, isActive, isExpanded }: NavItemProps) {
  if (isExpanded) {
    // Horizontal layout when expanded - compact size
    return (
      <Link to={to} className="w-full mb-0.5">
        <div className={`flex items-center gap-2 px-3 py-1.5 rounded-lg transition-colors ${
          isActive 
            ? 'bg-mine-shaft-800 text-sidebar-foreground' 
            : 'text-sidebar-foreground/60 hover:text-sidebar-foreground hover:bg-mine-shaft-800/50'
        }`}>
          <span className="[&>svg]:h-4 [&>svg]:w-4">{icon}</span>
          <span className="text-xs font-medium">{label}</span>
        </div>
      </Link>
    );
  }

  // Vertical icon-only layout when collapsed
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
  isExpanded: boolean;
}

function UserProfileSection({ user, logout, isExpanded }: UserProfileSectionProps) {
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
