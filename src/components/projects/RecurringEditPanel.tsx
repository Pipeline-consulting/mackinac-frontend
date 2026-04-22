import { useState } from "react";
import { Trash2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import type { RecurringAutomation } from "./ProjectAutomationsTab";

interface RecurringEditPanelProps {
  recurring: RecurringAutomation;
  onUpdate: (id: string, updates: Partial<Pick<RecurringAutomation, "name" | "prompt" | "period">>) => void;
  onDelete: (id: string) => void;
  onClose: () => void;
}

export function RecurringEditPanel({ recurring, onUpdate, onDelete, onClose }: RecurringEditPanelProps) {
  const [name, setName] = useState(recurring.name);
  const [prompt, setPrompt] = useState(recurring.prompt);
  const [period, setPeriod] = useState<"daily" | "weekly" | "monthly">(recurring.period);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);

  return (
    <>
      <div className="flex flex-col h-full">
        <div className="shrink-0 flex items-center justify-between gap-3 border-b border-border px-4 h-[52px]">
          <span className="truncate text-lg font-semibold">{name || recurring.name}</span>
          <Button variant="ghost" size="sm" onClick={onClose} className="h-7 w-7 p-0 shrink-0">
            <X className="h-4 w-4" />
          </Button>
        </div>

        <div className="flex-1 overflow-y-auto px-4 py-4 space-y-4">
          <div className="space-y-1.5">
            <Label className="text-xs text-muted-foreground">Name</Label>
            <Input value={name} onChange={(e) => setName(e.target.value)} />
          </div>

          <div className="space-y-1.5">
            <Label className="text-xs text-muted-foreground">Frequency</Label>
            <Select value={period} onValueChange={(v) => setPeriod(v as "daily" | "weekly" | "monthly")}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="daily">Daily</SelectItem>
                <SelectItem value="weekly">Weekly</SelectItem>
                <SelectItem value="monthly">Monthly</SelectItem>
              </SelectContent>
            </Select>
            <p className="text-[11px] text-muted-foreground">Runs at 9:00 AM Eastern Time.</p>
            {recurring.nextRunAt ? (
              <p className="text-[11px] text-muted-foreground">
                Next run: {new Date(recurring.nextRunAt).toLocaleString(undefined, {
                  weekday: "short",
                  month: "short",
                  day: "numeric",
                  hour: "numeric",
                  minute: "2-digit",
                })}
              </p>
            ) : null}
          </div>

          <div className="space-y-1.5">
            <Label className="text-xs text-muted-foreground">Prompt</Label>
            <Textarea
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              className="min-h-[140px] text-sm"
            />
          </div>
        </div>

        <div className="shrink-0 border-t border-border px-4 py-3 flex justify-between">
          <Button
            variant="ghost"
            size="sm"
            className="text-destructive hover:text-destructive"
            onClick={() => setShowDeleteConfirm(true)}
          >
            <Trash2 className="h-4 w-4 mr-2" />
            Remove
          </Button>
          <Button
            size="sm"
            onClick={() => {
              onUpdate(recurring.id, {
                name: name.trim() || recurring.name,
                prompt: prompt.trim() || recurring.prompt,
                period,
              });
              onClose();
            }}
          >
            Save
          </Button>
        </div>
      </div>

      <AlertDialog open={showDeleteConfirm} onOpenChange={setShowDeleteConfirm}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Remove recurring task?</AlertDialogTitle>
            <AlertDialogDescription>This will stop it from running automatically.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={() => { setShowDeleteConfirm(false); onDelete(recurring.id); onClose(); }}
            >
              Remove
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
