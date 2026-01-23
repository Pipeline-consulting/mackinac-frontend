import { useState } from "react";
import { FileText, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";

export default function AINotesPage() {
  return (
    <div className="p-6 max-w-7xl mx-auto space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold">AI Notes</h1>
          <p className="text-muted-foreground">
            AI-powered note taking and organization
          </p>
        </div>
        <Button>
          <Plus className="h-4 w-4 mr-2" />
          New Note
        </Button>
      </div>

      {/* Empty state placeholder */}
      <div className="flex flex-col items-center justify-center h-96 border-2 border-dashed border-border rounded-lg">
        <FileText className="h-16 w-16 text-muted-foreground mb-4" />
        <h3 className="text-lg font-medium text-foreground mb-2">
          AI Notes coming soon
        </h3>
        <p className="text-muted-foreground text-center mb-4 max-w-sm">
          This is where your AI-powered notes will live.
        </p>
      </div>
    </div>
  );
}
