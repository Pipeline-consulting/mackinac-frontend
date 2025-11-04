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
    <Card className="w-full">
      <CardContent className="p-6">
        <div className="flex items-center justify-between gap-4 mb-4">
          <div className="flex items-center gap-4">
            <Loader2 className="h-5 w-5 animate-spin text-primary" />
            <div>
              <h3 className="font-semibold text-foreground">{title}</h3>
              <p className="text-sm text-muted-foreground">
                Loading documents: {current.toLocaleString()} / {total.toLocaleString()}
              </p>
            </div>
          </div>
          {onSkip && (
            <Button
              variant="outline"
              size="sm"
              onClick={onSkip}
              className="flex items-center gap-2"
            >
              <Search className="h-4 w-4" />
              Search Instead
            </Button>
          )}
        </div>
        <Progress value={percentage} className="h-2" />
        <p className="text-xs text-muted-foreground mt-2 text-right">
          {percentage}% complete
        </p>
      </CardContent>
    </Card>
  );
}
