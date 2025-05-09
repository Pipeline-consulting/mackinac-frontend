
import { cn } from "@/lib/utils";

interface StatusBadgeProps {
  status: "Active" | "Inactive" | "Pending" | "Under Review";
  className?: string;
}

export function StatusBadge({ status, className }: StatusBadgeProps) {
  let badgeClass = "";
  
  switch (status) {
    case "Active":
      badgeClass = "status-badge-active";
      break;
    case "Pending":
      badgeClass = "status-badge-pending";
      break;
    case "Under Review":
      badgeClass = "status-badge-review";
      break;
    case "Inactive":
      badgeClass = "status-badge-inactive";
      break;
  }
  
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
