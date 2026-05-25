import { Check } from 'lucide-react';
import { Card } from '@/components/ui/card';
import { cn } from '@/lib/utils';

interface QuestionCardProps {
  question: string;
  index: number;
  isAnswered: boolean;
  excerpt?: string;
}

export function QuestionCard({ question, index, isAnswered, excerpt }: QuestionCardProps) {
  return (
    <Card
      className={cn(
        "p-4 transition-all duration-300",
        isAnswered && "border-primary/50 bg-primary/5"
      )}
    >
      <div className="flex items-start gap-3">
        <div
          className={cn(
            "flex-shrink-0 w-6 h-6 rounded-full flex items-center justify-center transition-all duration-300",
            isAnswered
              ? "bg-primary text-primary-foreground scale-110"
              : "border-2 border-muted-foreground/30"
          )}
        >
          {isAnswered ? (
            <Check className="h-4 w-4" />
          ) : (
            <span className="text-xs text-muted-foreground">{index + 1}</span>
          )}
        </div>
        <div className="flex-1 space-y-2">
          <p
            className={cn(
              "text-foreground transition-all duration-300",
              isAnswered && "text-muted-foreground"
            )}
          >
            {question}
          </p>
          {isAnswered && excerpt && (
            <div className="text-sm text-primary italic bg-primary/10 rounded-md p-2 animate-in fade-in slide-in-from-top-1 duration-300">
              "{excerpt}"
            </div>
          )}
        </div>
      </div>
    </Card>
  );
}
