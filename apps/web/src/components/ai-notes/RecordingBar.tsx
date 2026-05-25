import { Mic, Square, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

interface RecordingBarProps {
  isRecording: boolean;
  isProcessing: boolean;
  duration: number;
  answeredCount?: number;
  totalQuestions?: number;
  onStartRecording: () => void;
  onStopRecording: () => void;
}

function formatDuration(seconds: number): string {
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
}

export function RecordingBar({
  isRecording,
  isProcessing,
  duration,
  answeredCount = 0,
  totalQuestions = 0,
  onStartRecording,
  onStopRecording,
}: RecordingBarProps) {
  return (
    <div className="fixed bottom-16 md:bottom-0 left-0 right-0 z-40 pointer-events-none">
      <div className="max-w-3xl mx-auto px-4 pb-4 md:pb-6">
        <div className={cn(
          "rounded-2xl shadow-lg pointer-events-auto transition-colors",
          isProcessing 
            ? "bg-background/95 backdrop-blur-lg supports-[backdrop-filter]:bg-background/80 border"
            : "bg-destructive"
        )}>
          <div className="p-4 flex items-center justify-center gap-4">
            {isProcessing ? (
              <div className="flex items-center gap-3">
                <Loader2 className="h-6 w-6 animate-spin text-primary" />
                <span className="text-sm font-medium text-muted-foreground">
                  Processing...
                </span>
              </div>
            ) : isRecording ? (
              <div className="flex items-center gap-4 w-full justify-between">
                {/* Recording status */}
                <div className="flex items-center gap-3">
                  <span className="relative flex h-3 w-3">
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-white opacity-75"></span>
                    <span className="relative inline-flex rounded-full h-3 w-3 bg-white"></span>
                  </span>
                  <div className="flex flex-col">
                    <span className="font-mono text-lg font-semibold tabular-nums text-white">
                      {formatDuration(duration)}
                    </span>
                    {answeredCount > 0 && (
                      <span className="text-xs text-white/80">
                        {answeredCount} of {totalQuestions} answered
                      </span>
                    )}
                  </div>
                </div>

                {/* Done button */}
                <Button
                  variant="secondary"
                  size="lg"
                  onClick={onStopRecording}
                  className="rounded-full px-6 h-12"
                >
                  <Square className="h-4 w-4 mr-2 fill-current" />
                  Done
                </Button>
              </div>
            ) : (
              <button
                onClick={onStartRecording}
                className="flex items-center gap-4 w-full justify-center py-2 active:scale-95 transition-transform"
              >
                <span className="text-sm font-medium text-white">
                  Tap to record
                </span>
                <div className="w-12 h-12 rounded-full bg-white/20 flex items-center justify-center">
                  <Mic className="h-6 w-6 text-white" />
                </div>
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
