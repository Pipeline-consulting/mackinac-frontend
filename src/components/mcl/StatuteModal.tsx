import React from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Badge } from "@/components/ui/badge";
import { MCLStatute } from "@/types";
import { Calendar, FileText } from "lucide-react";

interface StatuteModalProps {
  statute: MCLStatute | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function StatuteModal({ statute, open, onOpenChange }: StatuteModalProps) {
  if (!statute) return null;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-4xl max-h-[80vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <FileText className="h-5 w-5" />
            {statute.number} - {statute.title}
          </DialogTitle>
        </DialogHeader>
        
        <div className="space-y-6">
          <div className="flex items-center gap-4 text-sm text-muted-foreground">
            <div className="flex items-center gap-1">
              <Calendar className="h-4 w-4" />
              <span>Effective: {new Date(statute.effectiveDate).toLocaleDateString()}</span>
            </div>
            <div className="flex items-center gap-1">
              <Calendar className="h-4 w-4" />
              <span>Modified: {new Date(statute.lastModified).toLocaleDateString()}</span>
            </div>
          </div>

          <div className="space-y-4">
            <div>
              <Badge variant="outline" className="mb-2">
                Statute {statute.number}
              </Badge>
              <h3 className="text-lg font-semibold">{statute.title}</h3>
            </div>

            <div className="prose prose-sm max-w-none">
              <div className="whitespace-pre-wrap text-foreground leading-relaxed">
                {statute.content}
              </div>
            </div>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}