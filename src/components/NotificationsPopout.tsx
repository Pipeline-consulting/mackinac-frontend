import { useNavigate } from 'react-router-dom';
import { BellIcon, ChatBubbleLeftRightIcon, CheckCircleIcon, FolderOpenIcon } from '@heroicons/react/24/solid';
import { HoverCard, HoverCardContent, HoverCardTrigger } from './ui/hover-card';
import { useNotifications, useMarkNotificationsRead, Notification } from '@/hooks/useNotifications';
import { formatDistanceToNow } from 'date-fns';

const TYPE_ICONS: Record<Notification['type'], React.ReactNode> = {
  idea_comment: <ChatBubbleLeftRightIcon className="h-4 w-4 shrink-0 text-shakespeare-400" />,
  task_completed: <CheckCircleIcon className="h-4 w-4 shrink-0 text-green-400" />,
  project_shared: <FolderOpenIcon className="h-4 w-4 shrink-0 text-yellow-400" />,
};

export function NotificationsPopout() {
  const navigate = useNavigate();
  const { data: notifications = [] } = useNotifications();
  const markRead = useMarkNotificationsRead();

  const unreadCount = notifications.filter(n => !n.read).length;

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
        <div className="w-full flex justify-center mb-2 cursor-pointer">
          <div className="relative flex flex-col items-center gap-1 w-full transition-opacity duration-200 opacity-60 hover:opacity-100 text-sidebar-foreground">
            <div className="relative p-2.5 rounded-xl transition-colors hover:bg-mine-shaft-900/50">
              <BellIcon className="h-5 w-5" />
              {unreadCount > 0 && (
                <span className="absolute top-1.5 right-1.5 flex h-2 w-2">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-red-400 opacity-75" />
                  <span className="relative inline-flex rounded-full h-2 w-2 bg-red-500" />
                </span>
              )}
            </div>
            <span className="text-[10px] font-medium">Alerts</span>
          </div>
        </div>
      </HoverCardTrigger>
      <HoverCardContent
        side="right"
        align="start"
        className="w-80 bg-mine-shaft-900 border-mine-shaft-700 p-0"
      >
        <div className="flex items-center justify-between px-3 py-2 border-b border-mine-shaft-700">
          <span className="text-sm font-medium text-sidebar-foreground">Notifications</span>
          {unreadCount > 0 && (
            <span className="text-xs bg-red-500 text-white rounded-full px-1.5 py-0.5 leading-none">
              {unreadCount}
            </span>
          )}
        </div>

        {notifications.length === 0 ? (
          <div className="flex items-center justify-center py-8 text-sm text-sidebar-foreground/50">
            No notifications yet
          </div>
        ) : (
          <div className="max-h-96 overflow-y-auto">
            {notifications.map(notification => (
              <button
                key={notification.id}
                onClick={() => handleClick(notification)}
                className={`w-full flex items-start gap-3 px-3 py-2.5 text-left hover:bg-mine-shaft-800 transition-colors border-l-2 ${
                  notification.read ? 'border-transparent' : 'border-shakespeare-500 bg-mine-shaft-800/50'
                }`}
              >
                <div className="mt-0.5">{TYPE_ICONS[notification.type]}</div>
                <div className="flex-1 min-w-0">
                  <p className="text-xs font-medium text-sidebar-foreground truncate">{notification.title}</p>
                  <p className="text-xs text-sidebar-foreground/60 truncate">{notification.body}</p>
                </div>
                <span className="text-[10px] text-sidebar-foreground/40 shrink-0 mt-0.5">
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
