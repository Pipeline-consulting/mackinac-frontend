import { Loader2 } from "lucide-react";

interface ThinkingGridLoaderProps {
  className?: string;
}

export function ThinkingGridLoader({ className }: ThinkingGridLoaderProps) {
  return (
    <Loader2 className={`h-[14px] w-[14px] animate-spin text-primary-foreground ${className ?? ""}`} aria-hidden="true" />
  );
}
