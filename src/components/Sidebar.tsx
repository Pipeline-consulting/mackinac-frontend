import { Link, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../contexts/AuthContext";
import { useWorkspace } from "../contexts/WorkspaceContext";
import {
  ChatBubbleLeftRightIcon,
  FolderOpenIcon,
  BookOpenIcon,
  SparklesIcon,
  StarIcon,
  CalendarDaysIcon,
  Cog6ToothIcon,
  UserIcon,
  ArrowRightStartOnRectangleIcon,
  PlusIcon,
  NewspaperIcon,
  ClipboardDocumentCheckIcon,
} from "@heroicons/react/24/solid";
import { MessageSquarePlus, ThumbsUp } from "lucide-react";
import { useState } from "react";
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
import { SubmitIdeaDialog } from "@/components/ideas/SubmitIdeaDialog";
import { useStarredConversations } from "@/contexts/StarredConversationsContext";
import { useProjects, Project } from "@/contexts/ProjectsContext";
import { WorkspaceSwitcherDialog } from "./WorkspaceSwitcherDialog";
import { NotificationsPopout } from "./NotificationsPopout";
import { canAccessBillTracker } from "@/lib/roles";
import { useRadarBadgeCount } from "@/hooks/useExpertFlags";
import { badgeLabel } from "@/lib/expertFlags";
import { useNewUI } from "@/hooks/useNewUI";
import { Switch } from "./ui/switch";

export function Sidebar() {
  const location = useLocation();
  const navigate = useNavigate();
  const { user, logout } = useAuth();
  const { workspace } = useWorkspace();
  const { starredConversations, toggleStar } = useStarredConversations();
  const { getStarredProjects, toggleProjectStar } = useProjects();
  const [workspaceSwitcherOpen, setWorkspaceSwitcherOpen] = useState(false);
  const [submitFeedbackOpen, setSubmitFeedbackOpen] = useState(false);
  const [submitKind, setSubmitKind] = useState<'feedback' | 'kudos'>('feedback');
  const [feedbackRecording, setFeedbackRecording] = useState(false);
  const newUI = useNewUI();
  // Flags added for this login since they last opened On my radar.
  const { data: radarBadge = 0 } = useRadarBadgeCount(
    user?.id,
    user?.email,
    canAccessBillTracker(user)
  );
  
  const starredProjects = getStarredProjects();
  
  const isActive = (path: string) => {
    return location.pathname === path || location.pathname.startsWith(path + "/");
  };

  const handleNewChat = () => {
    sessionStorage.removeItem('activeConversationId');
    sessionStorage.setItem('forceNewChat', '1');
    navigate('/chat?new=1', { replace: true });
  };

  const openFeedback = (kind: 'feedback' | 'kudos') => {
    // The dialog stays open while it records, only hidden. Switching kind
    // then would remount it and throw the recording away.
    if (submitFeedbackOpen) return;
    setSubmitKind(kind);
    setSubmitFeedbackOpen(true);
  };

  const activeConversationId = sessionStorage.getItem('activeConversationId');
  const chatUrl = activeConversationId ? `/chat?conversation=${activeConversationId}` : '/';
  
  return (
    <>
      <div className="hidden md:flex w-16 h-screen flex-col text-sidebar-foreground bg-mine-shaft-950 overflow-hidden">
        {/* Logo - now clickable to open workspace switcher */}
        <div className="p-3 flex justify-center">
          <button 
            onClick={() => setWorkspaceSwitcherOpen(true)}
            className="group cursor-pointer"
          >
            <img 
              src={MackniacLogo} 
              alt="Mackinac Logo" 
              className="h-10 w-10 object-contain transition-all duration-200 
                brightness-0 invert 
                group-hover:scale-110 group-hover:brightness-100 group-hover:invert-0 
                group-hover:[filter:invert(48%)_sepia(79%)_saturate(383%)_hue-rotate(156deg)_brightness(94%)_contrast(91%)]"
            />
          </button>
        </div>

        {/* New Button with Popout Menu - context-aware */}
        <div className="w-full flex justify-center py-2">
          <HoverCard openDelay={100} closeDelay={200}>
            <HoverCardTrigger asChild>
              <button className="group">
                <div className="rounded-full bg-shakespeare-500 hover:bg-shakespeare-600 transition-colors cursor-pointer flex items-center p-2 justify-center">
                  <PlusIcon className="text-white h-5 w-5 transition-transform duration-200 group-hover:rotate-90" />
                </div>
              </button>
            </HoverCardTrigger>
            <HoverCardContent 
              side="right" 
              align="start"
              className="w-44 bg-mine-shaft-900 border-mine-shaft-700 p-2"
            >
              {workspace === 'research' ? (
                <>
                  <button
                    onClick={handleNewChat}
                    className="w-full flex items-center gap-2 px-3 py-2 text-sm rounded-md hover:bg-mine-shaft-800 transition-colors text-sidebar-foreground"
                  >
                    <ChatBubbleLeftRightIcon className="h-4 w-4" />
                    New Chat
                  </button>
                  <button
                    onClick={() => navigate('/projects', { state: { openCreateDialog: true } })}
                    className="w-full flex items-center gap-2 px-3 py-2 text-sm rounded-md hover:bg-mine-shaft-800 transition-colors text-sidebar-foreground"
                  >
                    <FolderOpenIcon className="h-4 w-4" />
                    New Project
                  </button>
                </>
              ) : (
                <button
                  onClick={() => navigate('/ai-notes')}
                  className="w-full flex items-center gap-2 px-3 py-2 text-sm rounded-md hover:bg-mine-shaft-800 transition-colors text-sidebar-foreground"
                >
                  <CalendarDaysIcon className="h-4 w-4" />
                  New Meeting
                </button>
              )}
            </HoverCardContent>
          </HoverCard>
        </div>

        {/* Navigation - workspace-aware */}
        <nav className="px-2 py-3 flex-1 overflow-y-auto flex flex-col">
          <div className="flex flex-col items-center">
            {workspace === 'research' ? (
              <>
                <NavItem
                  to={chatUrl}
                  icon={<ChatBubbleLeftRightIcon className="h-5 w-5" />}
                  label="Chat"
                  isActive={isActive("/") || isActive("/chat")}
                />
                <NavItem to="/projects" icon={<FolderOpenIcon className="h-5 w-5" />} label="Projects" isActive={isActive("/projects")} />
                <NavItem to="/library" icon={<BookOpenIcon className="h-5 w-5" />} label="Library" isActive={isActive("/library")} />
                {canAccessBillTracker(user) && (
                  <NavItem to="/feed" icon={<NewspaperIcon className="h-5 w-5" />} label="Feed" isActive={isActive("/feed")} />
                )}
                {canAccessBillTracker(user) && (
                  <NavItem
                    to={radarBadge > 0 ? "/my-bills?tab=radar" : "/my-bills"}
                    icon={<ClipboardDocumentCheckIcon className="h-5 w-5" />}
                    label="My Bills"
                    isActive={isActive("/my-bills")}
                    badge={radarBadge}
                  />
                )}

                {user?.roles?.includes('admin') && (
                  <NavItem to="/agents" icon={<SparklesIcon className="h-5 w-5" />} label="Agents" isActive={isActive("/agents")} />
                )}

                {/* Starred - Only show if there are starred conversations or projects */}
                {(starredConversations.length > 0 || starredProjects.length > 0) && (
                  <StarredNavItem 
                    starredConversations={starredConversations} 
                    starredProjects={starredProjects}
                    toggleConversationStar={toggleStar}
                    toggleProjectStar={toggleProjectStar}
                  />
                )}
              </>
            ) : (
              <>
                <NavItem
                  to="/ai-notes"
                  icon={<CalendarDaysIcon className="h-5 w-5" />}
                  label="Meetings"
                  isActive={isActive("/ai-notes")}
                />
                {user?.roles?.includes('admin') && (
                  <NavItem
                    to="/ai-notes-management"
                    icon={<Cog6ToothIcon className="h-5 w-5" />}
                    label="Manage"
                    isActive={isActive("/ai-notes-management")}
                  />
                )}
              </>
            )}
          </div>

          {/* Notifications + Feedback - positioned at bottom of nav, above user section */}
          <div className="mt-auto flex flex-col items-center">
            {/* New UI switch (PIP-1565): only users with the new_ui role see it. */}
            {newUI.canSeeToggle && (
              <div className="flex flex-col items-center gap-1 mb-3 text-sidebar-foreground">
                {/* Placeholder until the redesign (PIP-1561) lands. */}
                {newUI.enabled && (
                  <span className="rounded bg-shakespeare-600 px-1 text-[9px] font-semibold leading-4 text-white">
                    Preview
                  </span>
                )}
                <Switch
                  checked={newUI.enabled}
                  onCheckedChange={newUI.setEnabled}
                  className="scale-75"
                  aria-label="Use the new UI"
                />
                <span className="text-[10px] font-medium opacity-60">New UI</span>
              </div>
            )}
            <NotificationsPopout />
            <HoverCard openDelay={100} closeDelay={200}>
              <HoverCardTrigger asChild>
                <div className="w-full flex justify-center mb-2 cursor-pointer">
                  <div className={`flex flex-col items-center gap-1 w-full transition-opacity duration-200 ${
                    isActive("/ideas") ? 'text-sidebar-foreground' : 'opacity-60 hover:opacity-100 text-sidebar-foreground'
                  }`}>
                    <div className={`p-2.5 rounded-xl transition-colors ${
                      isActive("/ideas") ? 'bg-mine-shaft-900' : 'hover:bg-mine-shaft-900/50'
                    }`}>
                      <MessageSquarePlus className="h-5 w-5" />
                    </div>
                    <span className="text-[10px] font-medium">Feedback</span>
                  </div>
                </div>
              </HoverCardTrigger>
              <HoverCardContent
                side="right"
                align="end"
                className="w-44 bg-mine-shaft-900 border-mine-shaft-700 p-2"
              >
                <button
                  onClick={() => navigate('/ideas')}
                  className="w-full flex items-center gap-2 px-3 py-2 text-sm rounded-md hover:bg-mine-shaft-800 transition-colors text-sidebar-foreground"
                >
                  <MessageSquarePlus className="h-4 w-4" />
                  All Feedback
                </button>
                <span className="block" title={feedbackRecording ? 'Stop the recording first' : undefined}>
                  <button
                    type="button"
                    disabled={submitFeedbackOpen}
                    onClick={() => openFeedback('kudos')}
                    className="w-full flex items-center gap-2 px-3 py-2 text-sm rounded-md hover:bg-mine-shaft-800 transition-colors text-sidebar-foreground disabled:pointer-events-none disabled:opacity-50"
                  >
                    <ThumbsUp className="h-4 w-4" />
                    Give Kudos
                  </button>
                </span>
                <span className="block" title={feedbackRecording ? 'Stop the recording first' : undefined}>
                  <button
                    type="button"
                    disabled={submitFeedbackOpen}
                    onClick={() => openFeedback('feedback')}
                    className="w-full flex items-center gap-2 px-3 py-2 text-sm rounded-md hover:bg-mine-shaft-800 transition-colors text-sidebar-foreground disabled:pointer-events-none disabled:opacity-50"
                  >
                    <PlusIcon className="h-4 w-4" />
                    Submit
                  </button>
                </span>
              </HoverCardContent>
            </HoverCard>
          </div>
        </nav>

        {/* User Section */}
        <div className="p-3 flex justify-center">
          <UserProfileSection user={user} logout={logout} />
        </div>
      </div>

      <WorkspaceSwitcherDialog
        open={workspaceSwitcherOpen}
        onOpenChange={setWorkspaceSwitcherOpen}
      />
      <SubmitIdeaDialog
        key={submitKind}
        open={submitFeedbackOpen}
        onOpenChange={setSubmitFeedbackOpen}
        kind={submitKind}
        onRecordingChange={setFeedbackRecording}
      />
    </>
  );
}

interface NavItemProps {
  to: string;
  icon: React.ReactNode;
  label: string;
  isActive: boolean;
  /** A count shown on the icon; hidden at zero. */
  badge?: number;
}

function NavItem({ to, icon, label, isActive, badge = 0 }: NavItemProps) {
  return (
    <Link to={to} className="w-full flex justify-center mb-2">
      <div className={`flex flex-col items-center gap-1 w-full transition-opacity duration-200 ${
        isActive ? 'text-sidebar-foreground' : 'opacity-60 hover:opacity-100 text-sidebar-foreground'
      }`}>
        <div className={`p-2.5 rounded-xl transition-colors ${
          isActive ? 'bg-mine-shaft-900' : 'hover:bg-mine-shaft-900/50'
        }`}>
          <span className="relative block">
            {icon}
            {badge > 0 && (
              <span
                className="absolute -right-2 -top-2 flex h-4 min-w-4 items-center justify-center rounded-full bg-amber-500 px-1 text-[9px] font-bold leading-none text-white"
                aria-label={`${badge} new flagged ${badge === 1 ? "bill" : "bills"}`}
              >
                {badgeLabel(badge)}
              </span>
            )}
          </span>
        </div>
        <span className="text-[10px] font-medium">{label}</span>
      </div>
    </Link>
  );
}

interface StarredNavItemProps {
  starredConversations: Array<{ external_conversation_id: string; title: string }>;
  starredProjects: Project[];
  toggleConversationStar: (id: string, title: string) => void;
  toggleProjectStar: (id: string) => void;
}

function StarredNavItem({ starredConversations, starredProjects, toggleConversationStar, toggleProjectStar }: StarredNavItemProps) {
  return (
    <HoverCard openDelay={100} closeDelay={200}>
      <HoverCardTrigger asChild>
        <div className="w-full flex justify-center mb-2 cursor-pointer">
          <div className="flex flex-col items-center gap-1 w-full transition-opacity duration-200 opacity-60 hover:opacity-100 text-sidebar-foreground">
            <div className="p-2.5 rounded-xl transition-colors hover:bg-mine-shaft-900/50">
              <StarIcon className="h-5 w-5" />
            </div>
            <span className="text-[10px] font-medium">Starred</span>
          </div>
        </div>
      </HoverCardTrigger>
      <HoverCardContent 
        side="right" 
        align="start"
        className="w-56 bg-mine-shaft-900 border-mine-shaft-700 p-2"
      >
        {/* Starred Projects */}
        {starredProjects.length > 0 && (
          <>
            <div className="text-xs font-medium text-sidebar-foreground/60 uppercase tracking-wider mb-2 px-2">
              Projects
            </div>
            <div className="max-h-32 overflow-y-auto mb-2">
              {starredProjects.map((project) => (
                <div
                  key={project.id}
                  className="group relative flex items-center"
                >
                  <Link
                    to={`/projects/${project.id}`}
                    className="flex-1 px-2 py-1.5 pr-8 text-sm text-sidebar-foreground/80 hover:text-sidebar-foreground hover:bg-mine-shaft-800 rounded-lg truncate transition-colors"
                  >
                    {project.title}
                  </Link>
                  <button
                    onClick={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      toggleProjectStar(project.id);
                    }}
                    className="absolute right-1 p-1 opacity-0 group-hover:opacity-100 hover:bg-mine-shaft-700 rounded transition-all"
                    title="Unstar project"
                  >
                    <StarIcon className="h-3.5 w-3.5 text-yellow-500" />
                  </button>
                </div>
              ))}
            </div>
          </>
        )}
        
        {/* Starred Conversations */}
        {starredConversations.length > 0 && (
          <>
            <div className="text-xs font-medium text-sidebar-foreground/60 uppercase tracking-wider mb-2 px-2">
              Conversations
            </div>
            <div className="max-h-32 overflow-y-auto">
              {starredConversations.map((conv) => (
                <div
                  key={conv.external_conversation_id}
                  className="group relative flex items-center"
                >
                  <Link
                    to={`/chat?conversation=${conv.external_conversation_id}`}
                    className="flex-1 px-2 py-1.5 pr-8 text-sm text-sidebar-foreground/80 hover:text-sidebar-foreground hover:bg-mine-shaft-800 rounded-lg truncate transition-colors"
                  >
                    {conv.title || 'Untitled'}
                  </Link>
                  <button
                    onClick={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      toggleConversationStar(conv.external_conversation_id, conv.title || 'Untitled');
                    }}
                    className="absolute right-1 p-1 opacity-0 group-hover:opacity-100 hover:bg-mine-shaft-700 rounded transition-all"
                    title="Unstar conversation"
                  >
                    <StarIcon className="h-3.5 w-3.5 text-yellow-500" />
                  </button>
                </div>
              ))}
            </div>
          </>
        )}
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
        <button className="p-1 rounded-full hover:bg-mine-shaft-800 transition-colors flex-shrink-0">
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
        className="w-48 bg-mine-shaft-900 border-mine-shaft-700 p-1"
      >
        <Link 
          to="/settings" 
          className="flex items-center gap-2 px-3 py-2 text-sm rounded-md hover:bg-mine-shaft-800 transition-colors text-sidebar-foreground"
          onClick={() => setIsOpen(false)}
        >
          <UserIcon className="h-4 w-4" />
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
          className="w-full flex items-center gap-2 px-3 py-2 text-sm rounded-md hover:bg-mine-shaft-800 transition-colors text-red-400 hover:text-red-300"
        >
          <ArrowRightStartOnRectangleIcon className="h-4 w-4" />
          Sign out
        </button>
      </PopoverContent>
    </Popover>
  );
}
