import { Progress } from "@/components/ui/progress";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Loader2, Search } from "lucide-react";

interface LoadingProgressProps {
  current: number;
  total: number;
  title: string;
  onSkip?: () => void;
}

export function LoadingProgress({ current, total, title, onSkip }: LoadingProgressProps) {
  const percentage = total > 0 ? Math.round((current / total) * 100) : 0;
  
  return (
    <Card className="w-full border-primary/20">
      <CardContent className="p-6">
        <div className="flex items-center gap-4 mb-4">
          <Loader2 className="h-5 w-5 animate-spin text-primary" />
          <div className="flex-1">
            <h3 className="font-semibold text-foreground">{title}</h3>
            <p className="text-sm text-muted-foreground">
              Loading documents: {current.toLocaleString()} / {total.toLocaleString()}
            </p>
          </div>
        </div>
        <Progress value={percentage} className="h-2 mb-3" />
        <p className="text-xs text-muted-foreground mb-4">
          {percentage}% complete
        </p>
        
        {onSkip && (
          <div className="pt-4 border-t space-y-3">
            <div className="flex items-start gap-2 text-sm text-muted-foreground">
              <span className="text-lg">💡</span>
              <p>Search is instant and doesn't require loading. Perfect for finding specific statutes!</p>
            </div>
            <Button
              variant="default"
              size="lg"
              onClick={onSkip}
              className="w-full flex items-center gap-2"
            >
              <Search className="h-4 w-4" />
              ⚡ Switch to Search (Instant)
            </Button>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
