import { useEffect, useState } from "react";
import { FileText, Globe, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";

interface AutomationCreateFormProps {
  title?: string;
  submitLabel?: string;
  initialValues?: {
    name: string;
    type: "document" | "resource_finder";
    prompt: string;
  };
  onSave: (name: string, type: "document" | "resource_finder", prompt: string) => void;
  onClose: () => void;
}

export function AutomationCreateForm({
  title = "New Task",
  submitLabel = "Run task",
  initialValues,
  onSave,
  onClose,
}: AutomationCreateFormProps) {
  const [name, setName] = useState(initialValues?.name ?? "");
  const [type, setType] = useState<"document" | "resource_finder">(
    initialValues?.type ?? "document"
  );
  const [prompt, setPrompt] = useState(initialValues?.prompt ?? "");

  useEffect(() => {
    setName(initialValues?.name ?? "");
    setType(initialValues?.type ?? "document");
    setPrompt(initialValues?.prompt ?? "");
  }, [initialValues]);

  return (
    <div className="flex flex-col h-full">
      <div className="shrink-0 flex items-center justify-between gap-3 border-b border-border px-4 h-[52px]">
        <span className="text-lg font-semibold">{title}</span>
        <Button variant="ghost" size="sm" onClick={onClose} className="h-7 w-7 p-0">
          <X className="h-4 w-4" />
        </Button>
      </div>

      <div className="flex-1 overflow-y-auto px-4 py-4 space-y-4">
        <div className="space-y-1.5">
          <Label className="text-xs text-muted-foreground">Name</Label>
          <Input
            placeholder="Weekly Regulation Summary"
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
        </div>

        <div className="space-y-1.5">
          <Label className="text-xs text-muted-foreground">Type</Label>
          <div className="grid grid-cols-2 gap-2">
            {([
              { value: "document" as const, label: "Generate document", Icon: FileText },
              { value: "resource_finder" as const, label: "Find resources", Icon: Globe },
            ]).map(({ value, label, Icon }) => (
              <button
                key={value}
                type="button"
                onClick={() => setType(value)}
                className={cn(
                  "flex items-center gap-2 rounded-md border px-3 py-2.5 text-sm text-left transition-colors",
                  type === value
                    ? "border-primary bg-primary/5 text-primary"
                    : "border-border hover:bg-muted/60"
                )}
              >
                <Icon className="h-4 w-4 shrink-0" />
                {label}
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-1.5">
          <Label className="text-xs text-muted-foreground">Prompt</Label>
          <Textarea
            placeholder={
              type === "document"
                ? "Compile a weekly summary of Michigan regulation changes from the past 7 days, organized by agency."
                : "Find 10 recent articles and reports related to Michigan environmental policy and administrative rule changes."
            }
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            className="min-h-[140px] text-sm"
          />
        </div>
      </div>

      <div className="shrink-0 border-t border-border px-4 py-3">
        <Button
          className="w-full"
          disabled={!prompt.trim()}
          onClick={() => onSave(name.trim() || "New Task", type, prompt.trim())}
        >
          {submitLabel}
        </Button>
      </div>
    </div>
  );
}
