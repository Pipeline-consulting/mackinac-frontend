import { Link, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../../contexts/AuthContext";
import { useWorkspace } from "../../contexts/WorkspaceContext";
import {
  BookOpen,
  CalendarDays,
  Check,
  ClipboardCheck,
  Folder,
  LogOut,
  MessageCircle,
  MessageSquarePlus,
  Newspaper,
  Plus,
  Settings,
  Sparkles,
  Sun,
  Moon,
  Star,
  ThumbsUp,
  UserRound,
} from "lucide-react";
import { useEffect, useState } from "react";
import { useTheme } from "next-themes";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "../ui/popover";
import {
  HoverCard,
  HoverCardContent,
  HoverCardTrigger,
} from "../ui/hover-card";
import MackniacLogo from "@/assets/MackniacLogo.svg";
import { SubmitIdeaDialog } from "@/components/ideas/SubmitIdeaDialog";
import { useStarredConversations } from "@/contexts/StarredConversationsContext";
import { useProjects, Project } from "@/contexts/ProjectsContext";
import { useProjectArchives } from "@/hooks/useProjectArchives";
import { withoutArchived } from "@/lib/projectArchives";
import { NotificationsPopout } from "./NotificationsPopout";
import { canAccessBillTracker } from "@/lib/roles";
import { useRadarBadgeCount } from "@/hooks/useExpertFlags";
import { badgeLabel } from "@/lib/expertFlags";
import { api } from "@/lib/api";
import { useNewUI } from "@/hooks/useNewUI";

export function Sidebar() {
  const location = useLocation();
  const navigate = useNavigate();
  const { user, logout } = useAuth();
  const { workspace } = useWorkspace();
  const { starredConversations, toggleStar } = useStarredConversations();
  const { getStarredProjects, toggleProjectStar } = useProjects();
  const [submitFeedbackOpen, setSubmitFeedbackOpen] = useState(false);
  const [submitKind, setSubmitKind] = useState<'feedback' | 'kudos'>('feedback');
  const [feedbackRecording, setFeedbackRecording] = useState(false);
  const [recentConversations, setRecentConversations] = useState<Array<{ id: string; title: string }>>([]);
  const newUI = useNewUI();
  // Flags added for this login since they last opened On my radar.
  const { data: radarBadge = 0 } = useRadarBadgeCount(
    user?.id,
    user?.email,
    canAccessBillTracker(user)
  );
  
  // An archived project leaves Starred too; it stays starred for when it is restored (PIP-1636).
  const { archivedIds } = useProjectArchives();
  const starredProjects = withoutArchived(getStarredProjects(), archivedIds);

  useEffect(() => {
    if (!user?.id || workspace !== "research") {
      setRecentConversations([]);
      return;
    }

    let cancelled = false;
    api.getUserConversations(user.id, undefined, undefined, 5)
      .then((response) => {
        if (cancelled) return;
        setRecentConversations((response.conversations || [])
          .filter((conversation) => conversation.conversation_id)
          .map((conversation) => ({
            id: conversation.conversation_id,
            title: conversation.last_message_preview?.trim() || "Untitled conversation",
          })));
      })
      .catch((error) => console.error("Error loading recent conversations:", error));

    return () => { cancelled = true; };
  }, [user?.id, workspace]);
  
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
      <div className="hidden md:flex w-16 lg:w-[232px] h-screen flex-col text-sidebar-foreground bg-sidebar-background border-r border-border overflow-hidden">
        {/* Logo */}
        <div className="flex items-center justify-between gap-0 p-1 lg:gap-2 lg:px-4 lg:py-4">
          <div className="group flex min-w-0 flex-1 items-center gap-2.5">
            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-primary lg:h-[30px] lg:w-[30px]">
              <img
                src={MackniacLogo}
                alt="Mackinac Logo"
                className="h-5 w-5 object-contain brightness-0 invert transition-transform duration-200 group-hover:scale-110"
              />
            </span>
            <span className="hidden flex-col text-left lg:flex">
              <span className="text-sm font-semibold leading-[18px] text-foreground">Mackinac Center</span>
              <span className="text-xs leading-4 text-muted-foreground">{workspace === "research" ? "Research" : "Advancement"}</span>
            </span>
          </div>
          <NotificationsPopout />
        </div>

        {/* New Button with Popout Menu - context-aware */}
        <div className="w-full flex justify-center px-2 py-2 lg:px-3">
          <HoverCard openDelay={100} closeDelay={200}>
            <HoverCardTrigger asChild>
              <button className="group w-full">
                <div className="flex cursor-pointer items-center justify-center rounded-full bg-shakespeare-500 p-2 transition-colors hover:bg-shakespeare-600 lg:h-[38px] lg:justify-start lg:gap-2 lg:rounded-[10px] lg:border lg:border-border lg:bg-card lg:px-3 lg:hover:bg-accent">
                  <Plus className="h-4 w-4 text-white transition-transform duration-200 group-hover:rotate-90 lg:text-primary" />
                  <span className="hidden text-sm font-medium text-foreground lg:inline">New chat</span>
                  <span className="ml-auto hidden text-xs text-muted-foreground lg:inline">⌘K</span>
                </div>
              </button>
            </HoverCardTrigger>
            <HoverCardContent 
              side="right" 
              align="start"
              className="w-44 border-border bg-popover p-2 text-popover-foreground"
            >
              {workspace === 'research' ? (
                <>
                  <button
                    onClick={handleNewChat}
                    className="w-full flex items-center gap-2 rounded-md px-3 py-2 text-sm text-popover-foreground transition-colors hover:bg-accent"
                  >
                    <MessageCircle className="h-4 w-4" />
                    New Chat
                  </button>
                  <button
                    onClick={() => navigate('/projects', { state: { openCreateDialog: true } })}
                    className="w-full flex items-center gap-2 rounded-md px-3 py-2 text-sm text-popover-foreground transition-colors hover:bg-accent"
                  >
                    <Folder className="h-4 w-4" />
                    New Project
                  </button>
                </>
              ) : (
                <button
                  onClick={() => navigate('/ai-notes')}
                  className="w-full flex items-center gap-2 rounded-md px-3 py-2 text-sm text-popover-foreground transition-colors hover:bg-accent"
                >
                  <CalendarDays className="h-4 w-4" />
                  New Meeting
                </button>
              )}
            </HoverCardContent>
          </HoverCard>
        </div>

        {/* Navigation - workspace-aware */}
        <nav className="flex flex-1 flex-col overflow-y-auto px-2 py-3 lg:px-3">
          <div className="flex flex-col items-center lg:items-stretch">
            {workspace === 'research' ? (
              <>
                <NavItem
                  to={chatUrl}
                  icon={<MessageCircle className="h-[18px] w-[18px]" />}
                  label="Chat"
                  isActive={isActive("/") || isActive("/chat")}
                />
                <NavItem to="/projects" icon={<Folder className="h-[18px] w-[18px]" />} label="Projects" isActive={isActive("/projects")} />
                <NavItem to="/library" icon={<BookOpen className="h-[18px] w-[18px]" />} label="Library" isActive={isActive("/library")} />
                {user?.roles?.includes('admin') && (
                  <NavItem to="/agents" icon={<Sparkles className="h-[18px] w-[18px]" />} label="Agents" isActive={isActive("/agents")} />
                )}
                {canAccessBillTracker(user) && (
                  <NavItem to="/feed" icon={<Newspaper className="h-[18px] w-[18px]" />} label="Bill Tracker" isActive={isActive("/feed")} />
                )}
                {canAccessBillTracker(user) && (
                  <NavItem
                    to={radarBadge > 0 ? "/my-bills?tab=radar" : "/my-bills"}
                    icon={<ClipboardCheck className="h-[18px] w-[18px]" />}
                    label="My Bills"
                    isActive={isActive("/my-bills")}
                    badge={radarBadge}
                  />
                )}

                <StarredNavItem
                  starredConversations={starredConversations}
                  starredProjects={starredProjects}
                  toggleConversationStar={toggleStar}
                  toggleProjectStar={toggleProjectStar}
                />
              </>
            ) : (
              <>
                <NavItem
                  to="/ai-notes"
                  icon={<CalendarDays className="h-[18px] w-[18px]" />}
                  label="Meetings"
                  isActive={isActive("/ai-notes")}
                />
                {user?.roles?.includes('admin') && (
                  <NavItem
                    to="/ai-notes-management"
                    icon={<Settings className="h-[18px] w-[18px]" />}
                    label="Manage"
                    isActive={isActive("/ai-notes-management")}
                  />
                )}
              </>
            )}
          </div>

          {workspace === "research" && recentConversations.length > 0 && (
            <div className="mt-4 hidden min-h-0 overflow-y-auto px-1 lg:block">
              <div className="px-2.5 pb-1.5 text-xs font-medium tracking-[0.02em] text-muted-foreground">
                Recent
              </div>
              {recentConversations.map((conversation) => (
                <Link
                  key={conversation.id}
                  to={`/chat?conversation=${encodeURIComponent(conversation.id)}`}
                  title={conversation.title}
                  className="mb-0.5 block truncate rounded-lg px-2.5 py-1.5 text-[13px] text-sidebar-foreground/85 transition-colors hover:bg-accent hover:text-foreground"
                >
                  {conversation.title}
                </Link>
              ))}
            </div>
          )}

          {/* Feedback is positioned at the bottom of nav, above the user section. */}
          <div className="mt-auto flex flex-col items-center pt-3 lg:items-stretch">
            {/* PIP-1565 placeholder until the redesign (PIP-1561) lands. */}
            {newUI.enabled && (
              <span className="mb-3 rounded bg-shakespeare-600 px-1 text-[9px] font-semibold leading-4 text-white lg:ml-2 lg:self-start">
                Preview
              </span>
            )}
            <HoverCard openDelay={100} closeDelay={200}>
              <HoverCardTrigger asChild>
                <div className="mb-2 flex w-full cursor-pointer justify-center lg:justify-start">
                  <div className={`flex w-full flex-col items-center gap-1 transition-colors duration-200 lg:flex-row lg:gap-2.5 lg:rounded-lg lg:px-2 lg:py-1.5 ${
                    isActive("/ideas") ? 'text-sidebar-foreground lg:bg-accent lg:text-primary' : 'opacity-70 hover:opacity-100 text-sidebar-foreground lg:hover:bg-accent'
                  }`}>
                    <div className={`rounded-xl p-2.5 transition-colors lg:rounded-lg lg:p-0 ${
                      isActive("/ideas") ? 'bg-primary/10 lg:bg-transparent' : 'hover:bg-accent lg:hover:bg-transparent'
                    }`}>
                      <MessageSquarePlus className="h-5 w-5" />
                    </div>
                    <span className="text-[10px] font-medium lg:text-sm">Feedback</span>
                  </div>
                </div>
              </HoverCardTrigger>
              <HoverCardContent
                side="right"
                align="end"
                className="w-44 border-border bg-popover p-2 text-popover-foreground"
              >
                <button
                  onClick={() => navigate('/ideas')}
                  className="w-full flex items-center gap-2 rounded-md px-3 py-2 text-sm text-popover-foreground transition-colors hover:bg-accent"
                >
                  <MessageSquarePlus className="h-4 w-4" />
                  All Feedback
                </button>
                <span className="block" title={feedbackRecording ? 'Stop the recording first' : undefined}>
                  <button
                    type="button"
                    disabled={submitFeedbackOpen}
                    onClick={() => openFeedback('kudos')}
                    className="w-full flex items-center gap-2 rounded-md px-3 py-2 text-sm text-popover-foreground transition-colors hover:bg-accent disabled:pointer-events-none disabled:opacity-50"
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
                    className="w-full flex items-center gap-2 rounded-md px-3 py-2 text-sm text-popover-foreground transition-colors hover:bg-accent disabled:pointer-events-none disabled:opacity-50"
                  >
                    <Plus className="h-4 w-4" />
                    Submit
                  </button>
                </span>
              </HoverCardContent>
            </HoverCard>
          </div>
        </nav>

        {/* User Section */}
        <div className="flex justify-center border-t border-border p-3 lg:justify-start lg:px-4">
          <UserProfileSection user={user} logout={logout} />
        </div>
      </div>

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
    <Link to={to} className="mb-0.5 flex w-full justify-center lg:justify-start">
      <div className={`flex w-full flex-col items-center gap-1 transition-colors duration-200 lg:flex-row lg:gap-2.5 lg:rounded-lg lg:px-2 lg:py-1.5 ${
        isActive ? 'text-sidebar-foreground lg:bg-accent lg:text-primary' : 'opacity-70 hover:opacity-100 text-sidebar-foreground lg:hover:bg-accent'
      }`}>
        <div className={`rounded-xl p-2.5 transition-colors lg:rounded-lg lg:p-0 ${
          isActive ? 'bg-primary/10 lg:bg-transparent' : 'hover:bg-accent lg:hover:bg-transparent'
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
        <span className="text-[10px] font-medium lg:text-sm">{label}</span>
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
        <div className="mb-0.5 flex w-full cursor-pointer justify-center lg:justify-start">
          <div className="flex w-full flex-col items-center gap-1 text-sidebar-foreground opacity-70 transition-colors duration-200 hover:opacity-100 lg:flex-row lg:gap-2.5 lg:rounded-lg lg:px-2 lg:py-1.5 lg:hover:bg-accent">
            <div className="rounded-xl p-2.5 transition-colors hover:bg-accent lg:rounded-lg lg:p-0 lg:hover:bg-transparent">
              <Star className="h-[18px] w-[18px]" />
            </div>
            <span className="text-[10px] font-medium lg:text-sm">Starred</span>
          </div>
        </div>
      </HoverCardTrigger>
      <HoverCardContent 
        side="right" 
        align="start"
        className="w-56 border-border bg-popover p-2 text-popover-foreground"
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
                    className="flex-1 truncate rounded-lg px-2 py-1.5 pr-8 text-sm text-popover-foreground/80 transition-colors hover:bg-accent hover:text-popover-foreground"
                  >
                    {project.title}
                  </Link>
                  <button
                    onClick={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      toggleProjectStar(project.id);
                    }}
                    className="absolute right-1 rounded p-1 opacity-0 transition-all group-hover:opacity-100 hover:bg-accent"
                    title="Unstar project"
                  >
                    <Star className="h-3.5 w-3.5 text-yellow-500" />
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
                    className="flex-1 truncate rounded-lg px-2 py-1.5 pr-8 text-sm text-popover-foreground/80 transition-colors hover:bg-accent hover:text-popover-foreground"
                  >
                    {conv.title || 'Untitled'}
                  </Link>
                  <button
                    onClick={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      toggleConversationStar(conv.external_conversation_id, conv.title || 'Untitled');
                    }}
                    className="absolute right-1 rounded p-1 opacity-0 transition-all group-hover:opacity-100 hover:bg-accent"
                    title="Unstar conversation"
                  >
                    <Star className="h-3.5 w-3.5 text-yellow-500" />
                  </button>
                </div>
              ))}
            </div>
          </>
        )}

        {starredConversations.length === 0 && starredProjects.length === 0 && (
          <p className="px-2 py-1 text-sm text-muted-foreground">No starred items yet</p>
        )}
      </HoverCardContent>
    </HoverCard>
  );
}

interface UserProfileSectionProps {
  user: { name?: string; email?: string; avatar_url?: string } | null;
  logout: () => void;
}

function UserProfileSection({ user, logout }: UserProfileSectionProps) {
  const [isOpen, setIsOpen] = useState(false);
  const { theme, setTheme } = useTheme();

  return (
    <Popover open={isOpen} onOpenChange={setIsOpen}>
      <PopoverTrigger asChild>
        <button
          aria-label="Open account menu"
          className="flex min-w-0 max-w-full items-center gap-3 rounded-lg p-1 text-left transition-colors hover:bg-accent lg:w-full"
        >
          <img 
            src={user?.avatar_url || "/lovable-uploads/0b174375-f83e-4959-95f0-a2efbf5738f9.png"} 
            alt="User Avatar" 
            className="h-10 w-10 shrink-0 rounded-full object-cover"
          />
          <span className="hidden min-w-0 flex-1 flex-col lg:flex">
            <span className="truncate text-sm font-medium text-foreground">{user?.name || "Account"}</span>
            <span className="truncate text-xs text-muted-foreground">{user?.email}</span>
          </span>
        </button>
      </PopoverTrigger>
      <PopoverContent 
        align="center" 
        side="right"
        sideOffset={8}
        collisionPadding={16}
        className="max-h-[calc(100dvh-2rem)] w-56 overflow-y-auto border-border bg-popover p-1 text-popover-foreground"
      >
        <Link 
          to="/settings" 
          className="flex items-center gap-2 rounded-md px-3 py-2 text-sm text-popover-foreground transition-colors hover:bg-accent"
          onClick={() => setIsOpen(false)}
        >
          <UserRound className="h-4 w-4" />
          Settings
        </Link>
        <div className="my-1 h-px bg-border" />
        <div className="grid grid-cols-2 gap-1 px-1 py-1">
          <button
            type="button"
            aria-pressed={theme === "light"}
            onClick={() => setTheme("light")}
            className="flex items-center gap-2 rounded-md px-2 py-2 text-sm text-popover-foreground transition-colors hover:bg-accent aria-pressed:bg-accent"
          >
            <Sun className="h-4 w-4" />
            Light
            {theme === "light" && <Check className="ml-auto h-4 w-4 text-primary" />}
          </button>
          <button
            type="button"
            aria-pressed={theme === "dark"}
            onClick={() => setTheme("dark")}
            className="flex items-center gap-2 rounded-md px-2 py-2 text-sm text-popover-foreground transition-colors hover:bg-accent aria-pressed:bg-accent"
          >
            <Moon className="h-4 w-4" />
            Dark
            {theme === "dark" && <Check className="ml-auto h-4 w-4 text-primary" />}
          </button>
        </div>
        <div className="my-1 h-px bg-border" />
        <button 
          onClick={() => {
            try {
              logout();
              setIsOpen(false);
            } catch (error) {
              console.error('Logout failed:', error);
            }
          }}
          className="w-full flex items-center gap-2 rounded-md px-3 py-2 text-sm text-red-600 transition-colors hover:bg-red-50 hover:text-red-700 dark:text-red-400 dark:hover:bg-red-950/40 dark:hover:text-red-300"
        >
          <LogOut className="h-4 w-4" />
          Sign out
        </button>
      </PopoverContent>
    </Popover>
  );
}
