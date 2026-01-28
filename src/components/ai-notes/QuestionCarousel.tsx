import { useState, useRef, useEffect } from 'react';
import { Check, ChevronLeft, ChevronRight } from 'lucide-react';
import { Card } from '@/components/ui/card';
import { cn } from '@/lib/utils';

interface QuestionCarouselProps {
  questions: string[];
  answeredQuestions: Map<number, string>;
  showExcerpts: boolean;
}

export function QuestionCarousel({ 
  questions, 
  answeredQuestions, 
  showExcerpts 
}: QuestionCarouselProps) {
  const [currentIndex, setCurrentIndex] = useState(0);
  const containerRef = useRef<HTMLDivElement>(null);
  const startXRef = useRef(0);
  const currentXRef = useRef(0);
  const isDraggingRef = useRef(false);

  const goToNext = () => {
    if (currentIndex < questions.length - 1) {
      setCurrentIndex(prev => prev + 1);
    }
  };

  const goToPrev = () => {
    if (currentIndex > 0) {
      setCurrentIndex(prev => prev - 1);
    }
  };

  // Touch handlers for swipe
  const handleTouchStart = (e: React.TouchEvent) => {
    startXRef.current = e.touches[0].clientX;
    isDraggingRef.current = true;
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    if (!isDraggingRef.current) return;
    currentXRef.current = e.touches[0].clientX;
  };

  const handleTouchEnd = () => {
    if (!isDraggingRef.current) return;
    isDraggingRef.current = false;
    
    const diff = startXRef.current - currentXRef.current;
    const threshold = 50;

    if (diff > threshold) {
      goToNext();
    } else if (diff < -threshold) {
      goToPrev();
    }
  };

  const isAnswered = answeredQuestions.has(currentIndex);
  const excerpt = answeredQuestions.get(currentIndex);

  return (
    <div className="space-y-4">
      {/* Progress indicator */}
      <div className="flex items-center justify-between px-1">
        <span className="text-sm font-medium text-muted-foreground">
          Question {currentIndex + 1} of {questions.length}
        </span>
        <div className="flex items-center gap-1">
          {questions.map((_, idx) => (
            <button
              key={idx}
              onClick={() => setCurrentIndex(idx)}
              className={cn(
                "w-2 h-2 rounded-full transition-all",
                idx === currentIndex 
                  ? "bg-primary w-4" 
                  : answeredQuestions.has(idx)
                    ? "bg-primary/50"
                    : "bg-muted-foreground/30"
              )}
            />
          ))}
        </div>
      </div>

      {/* Question card with swipe */}
      <div 
        ref={containerRef}
        className="relative touch-pan-y"
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
      >
        <Card
          className={cn(
            "p-5 min-h-[200px] transition-all duration-300",
            isAnswered && "border-primary/50 bg-primary/5"
          )}
        >
          <div className="flex flex-col h-full">
            {/* Question number badge */}
            <div className="flex items-center gap-3 mb-4">
              <div
                className={cn(
                  "flex-shrink-0 w-8 h-8 rounded-full flex items-center justify-center transition-all duration-300",
                  isAnswered
                    ? "bg-primary text-primary-foreground"
                    : "border-2 border-muted-foreground/30"
                )}
              >
                {isAnswered ? (
                  <Check className="h-5 w-5" />
                ) : (
                  <span className="text-sm font-medium text-muted-foreground">
                    {currentIndex + 1}
                  </span>
                )}
              </div>
              {isAnswered && (
                <span className="text-xs font-medium text-primary bg-primary/10 px-2 py-1 rounded-full">
                  Answered
                </span>
              )}
            </div>

            {/* Question text */}
            <p className={cn(
              "text-lg leading-relaxed flex-1",
              isAnswered ? "text-muted-foreground" : "text-foreground"
            )}>
              {questions[currentIndex]}
            </p>

            {/* Excerpt if showing results */}
            {showExcerpts && isAnswered && excerpt && (
              <div className="mt-4 text-sm text-primary italic bg-primary/10 rounded-lg p-3 animate-in fade-in slide-in-from-bottom-2 duration-300">
                "{excerpt}"
              </div>
            )}
          </div>
        </Card>

        {/* Navigation arrows - visible on larger touch targets */}
        <button
          onClick={goToPrev}
          disabled={currentIndex === 0}
          className={cn(
            "absolute left-0 top-1/2 -translate-y-1/2 -translate-x-2 w-10 h-10 rounded-full bg-background border shadow-md flex items-center justify-center transition-opacity",
            currentIndex === 0 ? "opacity-0 pointer-events-none" : "opacity-100"
          )}
        >
          <ChevronLeft className="h-5 w-5 text-muted-foreground" />
        </button>
        
        <button
          onClick={goToNext}
          disabled={currentIndex === questions.length - 1}
          className={cn(
            "absolute right-0 top-1/2 -translate-y-1/2 translate-x-2 w-10 h-10 rounded-full bg-background border shadow-md flex items-center justify-center transition-opacity",
            currentIndex === questions.length - 1 ? "opacity-0 pointer-events-none" : "opacity-100"
          )}
        >
          <ChevronRight className="h-5 w-5 text-muted-foreground" />
        </button>
      </div>

      {/* Swipe hint */}
      <p className="text-center text-xs text-muted-foreground">
        Swipe or tap arrows to navigate
      </p>
    </div>
  );
}
