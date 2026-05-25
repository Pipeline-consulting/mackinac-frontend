import { useState, useEffect, useRef } from "react";
import { X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

interface DeleteButtonProps {
  onDelete: () => void;
  title?: string;
  className?: string;
}

export function DeleteButton({ onDelete, title = "Remove", className }: DeleteButtonProps) {
  const [isArmed, setIsArmed] = useState(false);
  const timeoutRef = useRef<NodeJS.Timeout | null>(null);

  // Cleanup timeout on unmount
  useEffect(() => {
    return () => {
      if (timeoutRef.current) {
        clearTimeout(timeoutRef.current);
      }
    };
  }, []);

  const handleClick = (e: React.MouseEvent) => {
    e.stopPropagation();
    e.preventDefault();

    if (isArmed) {
      // Second click - execute delete
      if (timeoutRef.current) {
        clearTimeout(timeoutRef.current);
        timeoutRef.current = null;
      }
      setIsArmed(false);
      onDelete();
    } else {
      // First click - arm the button
      setIsArmed(true);
      
      // Auto-reset after 3 seconds
      timeoutRef.current = setTimeout(() => {
        setIsArmed(false);
        timeoutRef.current = null;
      }, 3000);
    }
  };

  return (
    <Button
      variant="ghost"
      size="icon"
      className={cn(
        "h-8 w-8 transition-colors",
        // Default hover state (not armed)
        !isArmed && "hover:bg-red-100 hover:text-red-600 dark:hover:bg-red-900/30 dark:hover:text-red-400",
        // Armed state - persistent red background, override ghost hover styles
        isArmed && "bg-red-100 text-red-600 hover:bg-red-100 hover:text-red-600 dark:bg-red-900/30 dark:text-red-400 dark:hover:bg-red-900/30 dark:hover:text-red-400",
        className
      )}
      onClick={handleClick}
      title={isArmed ? "Click again to confirm" : title}
    >
      <X 
        className={cn(
          "h-4 w-4 transition-transform duration-300",
          isArmed && "rotate-90"
        )} 
      />
    </Button>
  );
}
