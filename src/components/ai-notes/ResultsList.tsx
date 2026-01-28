import { Check, Mic } from 'lucide-react';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

interface ResultsListProps {
  questions: string[];
  answeredQuestions: Map<number, string>;
  onRecordQuestion: (index: number) => void;
  isRecordingQuestion: number | null;
}

export function ResultsList({ 
  questions, 
  answeredQuestions,
  onRecordQuestion,
  isRecordingQuestion
}: ResultsListProps) {
  return (
    <div className="space-y-3">
      {questions.map((question, index) => {
        const isAnswered = answeredQuestions.has(index);
        const excerpt = answeredQuestions.get(index);
        const isRecording = isRecordingQuestion === index;

        return (
          <Card
            key={index}
            className={cn(
              "p-4 transition-all duration-300",
              isAnswered ? "border-primary/50 bg-primary/5" : "border-muted"
            )}
          >
            <div className="flex items-start gap-3">
              {/* Status indicator */}
              <div
                className={cn(
                  "flex-shrink-0 w-7 h-7 rounded-full flex items-center justify-center transition-all",
                  isAnswered
                    ? "bg-primary text-primary-foreground"
                    : "border-2 border-muted-foreground/30"
                )}
              >
                {isAnswered ? (
                  <Check className="h-4 w-4" />
                ) : (
                  <span className="text-xs font-medium text-muted-foreground">
                    {index + 1}
                  </span>
                )}
              </div>

              {/* Question and answer content */}
              <div className="flex-1 min-w-0 space-y-2">
                <p className={cn(
                  "text-sm leading-relaxed",
                  isAnswered ? "text-muted-foreground" : "text-foreground font-medium"
                )}>
                  {question}
                </p>
                
                {isAnswered && excerpt && (
                  <div className="text-sm text-primary italic bg-primary/10 rounded-lg p-2.5">
                    "{excerpt}"
                  </div>
                )}
              </div>

              {/* Quick record button for unanswered */}
              {!isAnswered && (
                <Button
                  variant="ghost"
                  size="icon"
                  onClick={() => onRecordQuestion(index)}
                  className={cn(
                    "shrink-0 h-10 w-10 rounded-full",
                    isRecording 
                      ? "bg-destructive text-destructive-foreground hover:bg-destructive/90" 
                      : "bg-destructive/10 text-destructive hover:bg-destructive/20"
                  )}
                >
                  {isRecording ? (
                    <span className="relative flex h-3 w-3">
                      <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-current opacity-75"></span>
                      <span className="relative inline-flex rounded-full h-3 w-3 bg-current"></span>
                    </span>
                  ) : (
                    <Mic className="h-4 w-4" />
                  )}
                </Button>
              )}
            </div>
          </Card>
        );
      })}
    </div>
  );
}
