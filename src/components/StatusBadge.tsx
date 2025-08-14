
import { cn } from "@/lib/utils";

interface StatusBadgeProps {
  status: "Active" | "Inactive" | "Pending" | "Under Review";
  className?: string;
}

export function StatusBadge({ status, className }: StatusBadgeProps) {
  const badgeClass = (() => {
    switch (status) {
      case "Active":
        return "bg-green-100 text-shakespeare-800 border-shakespeare-200 status-badge-active";
      case "Pending":
        return "bg-yellow-100 text-yellow-800 border-yellow-200 status-badge-pending";
      case "Under Review":
        return "bg-calypso-100 text-calypso-800 border-calypso-200 status-badge-review";
      case "Inactive":
        return "bg-mine-shaft-100 text-mine-shaft-800 border-mine-shaft-200 status-badge-inactive";
      default:
        return "bg-mine-shaft-100 text-mine-shaft-800 border-mine-shaft-200";
    }
  })();
  
  return (
    <span className={cn(
      "inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium border",
      badgeClass,
      className
    )}>
      {status}
    </span>
  );
}
