import { Mic, Square, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

interface RecordingBarProps {
  isRecording: boolean;
  isProcessing: boolean;
  duration: number;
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
  onStartRecording,
  onStopRecording,
}: RecordingBarProps) {
  return (
    <div className="fixed bottom-0 left-0 right-0 z-50 bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/60 border-t">
      <div className="max-w-3xl mx-auto p-4 flex items-center justify-center gap-4">
        {isRecording ? (
          <>
            {/* Recording indicator */}
            <div className="flex items-center gap-2">
              <span className="relative flex h-3 w-3">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-destructive opacity-75"></span>
                <span className="relative inline-flex rounded-full h-3 w-3 bg-destructive"></span>
              </span>
              <span className="text-sm font-medium text-muted-foreground">
                Recording
              </span>
            </div>

            {/* Duration */}
            <span className="font-mono text-lg font-semibold tabular-nums">
              {formatDuration(duration)}
            </span>

            {/* Processing indicator */}
            {isProcessing && (
              <div className="flex items-center gap-1.5 text-muted-foreground">
                <Loader2 className="h-4 w-4 animate-spin" />
                <span className="text-xs">Processing...</span>
              </div>
            )}

            {/* Stop button */}
            <Button
              variant="destructive"
              size="lg"
              onClick={onStopRecording}
              className="rounded-full w-14 h-14"
            >
              <Square className="h-6 w-6 fill-current" />
            </Button>
          </>
        ) : (
          <>
            <span className="text-sm text-muted-foreground">
              Tap to start recording your meeting debrief
            </span>
            <Button
              variant="default"
              size="lg"
              onClick={onStartRecording}
              className={cn(
                "rounded-full w-14 h-14 bg-destructive hover:bg-destructive/90",
                "transition-transform hover:scale-105"
              )}
            >
              <Mic className="h-6 w-6" />
            </Button>
          </>
        )}
      </div>
    </div>
  );
}
