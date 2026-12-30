import { useNavigate } from 'react-router-dom';
import { BellIcon } from '@heroicons/react/24/outline';
import { ChatBubbleLeftRightIcon, CheckCircleIcon, FolderOpenIcon } from '@heroicons/react/24/solid';
import { HoverCard, HoverCardContent, HoverCardTrigger } from '../ui/hover-card';
import { useNotifications, useHasActiveTaskRuns, useMarkNotificationsRead, Notification } from '@/hooks/useNotifications';
import { formatDistanceToNow } from 'date-fns';

const TYPE_ICONS: Record<Notification['type'], React.ReactNode> = {
  idea_comment: <ChatBubbleLeftRightIcon className="h-4 w-4 shrink-0 text-primary" />,
  task_completed: <CheckCircleIcon className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />,
  project_shared: <FolderOpenIcon className="h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />,
};

export function NotificationsPopout() {
  const navigate = useNavigate();
  const { data: notifications = [] } = useNotifications();
  const { data: hasActiveTaskRuns = false } = useHasActiveTaskRuns();
  const markRead = useMarkNotificationsRead();

  const unreadCount = notifications.filter(n => !n.read).length;
  const hasActivity = unreadCount > 0 || hasActiveTaskRuns;

  const handleOpen = (open: boolean) => {
    if (open && unreadCount > 0) {
      markRead.mutate();
    }
  };

  const handleClick = (notification: Notification) => {
    if (notification.link) navigate(notification.link);
  };

  return (
    <HoverCard openDelay={100} closeDelay={200} onOpenChange={handleOpen}>
      <HoverCardTrigger asChild>
        <button
          type="button"
          aria-label={unreadCount > 0 ? `Alerts, ${unreadCount} unread` : hasActiveTaskRuns ? "Alerts, active task" : "Alerts"}
          title="Alerts"
          className="relative flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-accent hover:text-foreground lg:h-8 lg:w-8"
        >
          <BellIcon className="h-5 w-5" />
          {hasActivity && (
            <span aria-hidden="true" className="absolute right-1 top-1 h-2 w-2 rounded-full bg-red-500 ring-2 ring-sidebar-background" />
          )}
        </button>
      </HoverCardTrigger>
      <HoverCardContent
        side="right"
        align="start"
        className="w-80 rounded-xl border border-border bg-popover p-0 text-popover-foreground shadow-lg"
      >
        <div className="flex items-center justify-between border-b border-border px-3 py-2">
          <span className="text-sm font-medium text-popover-foreground">Notifications</span>
          {unreadCount > 0 && (
            <span className="text-xs bg-red-500 text-white rounded-full px-1.5 py-0.5 leading-none">
              {unreadCount}
            </span>
          )}
        </div>

        {notifications.length === 0 ? (
          <div className="flex items-center justify-center py-8 text-sm text-muted-foreground">
            No notifications yet
          </div>
        ) : (
          <div className="max-h-96 overflow-y-auto">
            {notifications.map(notification => (
              <button
                key={notification.id}
                onClick={() => handleClick(notification)}
                className={`w-full flex items-start gap-3 border-l-2 px-3 py-2.5 text-left transition-colors hover:bg-accent ${
                  notification.read ? 'border-transparent' : 'border-primary bg-accent/60'
                }`}
              >
                <div className="mt-0.5">{TYPE_ICONS[notification.type]}</div>
                <div className="flex-1 min-w-0">
                  <p className="truncate text-xs font-medium text-popover-foreground">{notification.title}</p>
                  <p className="truncate text-xs text-muted-foreground">{notification.body}</p>
                </div>
                <span className="mt-0.5 shrink-0 text-[10px] text-muted-foreground">
                  {formatDistanceToNow(new Date(notification.created_at), { addSuffix: true })}
                </span>
              </button>
            ))}
          </div>
        )}
      </HoverCardContent>
    </HoverCard>
  );
}
