import { MessageCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useAskJack } from "@/contexts/AskJackContext";
import { cn } from "@/lib/utils";

/** Opens and closes the Ask JACK panel. Nothing for users without the new UI. */
export function AskJackButton({ className }: { className?: string }) {
  const { available, isOpen, setOpen } = useAskJack();
  if (!available) return null;
  return (
    <Button
      type="button"
      size="sm"
      variant={isOpen ? "secondary" : "default"}
      aria-pressed={isOpen}
      onClick={() => setOpen(!isOpen)}
      className={cn("h-8 gap-1.5 text-xs", className)}
    >
      <MessageCircle className="h-3.5 w-3.5" />
      Ask JACK
    </Button>
  );
}
