import { Loader2 } from 'lucide-react';

interface ProcessingRevealProps {
  message?: string;
}

export function ProcessingReveal({ message = "Processing your notes..." }: ProcessingRevealProps) {
  return (
    <div className="flex flex-col items-center justify-center py-16 animate-in fade-in duration-300">
      <div className="relative">
        <div className="w-16 h-16 rounded-full bg-primary/10 flex items-center justify-center">
          <Loader2 className="h-8 w-8 text-primary animate-spin" />
        </div>
        <div className="absolute inset-0 rounded-full bg-primary/20 animate-ping" />
      </div>
      <p className="mt-6 text-sm font-medium text-muted-foreground">
        {message}
      </p>
    </div>
  );
}
