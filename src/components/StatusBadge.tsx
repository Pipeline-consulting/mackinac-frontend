
import { cn } from "@/lib/utils";

interface StatusBadgeProps {
  status: "Active" | "Inactive" | "Pending" | "Under Review";
  className?: string;
}

export function StatusBadge({ status, className }: StatusBadgeProps) {
  const badgeClass = (() => {
    switch (status) {
      case "Active":
        return "status-badge-active shadow-sm";
      case "Pending":
        return "status-badge-pending shadow-sm";
      case "Under Review":
        return "status-badge-review shadow-sm";
      case "Inactive":
        return "status-badge-inactive shadow-sm";
      default:
        return "bg-mine-shaft-100 text-mine-shaft-700 border-mine-shaft-200 dark:bg-mine-shaft-800 dark:text-mine-shaft-300 dark:border-mine-shaft-700";
    }
  })();
  
  return (
    <span className={cn(
      "inline-flex items-center px-3 py-1.5 rounded-full text-xs font-semibold border transition-smooth",
      badgeClass,
      className
    )}>
      <span className="w-1.5 h-1.5 rounded-full bg-current mr-2 opacity-75"></span>
      {status}
    </span>
  );
}
