import { useState } from "react";
import { Brain, Check, Pencil, Plus, Trash2, X } from "lucide-react";

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { useAuth } from "@/contexts/AuthContext";
import {
  MEMORY_CONTENT_MAX,
  MEMORY_TAGS,
  MEMORY_TAG_LABELS,
  normalizeMemory,
  useClearMemories,
  useCreateMemory,
  useDeleteMemory,
  useMemories,
  useMemoryEnabled,
  useSetMemoryEnabled,
  useUpdateMemory,
  type Memory,
  type MemoryTag,
} from "@/hooks/useMemories";

function TagSelect({ value, onChange }: { value: MemoryTag; onChange: (tag: MemoryTag) => void }) {
  return (
    <Select value={value} onValueChange={(v) => onChange(v as MemoryTag)}>
      <SelectTrigger className="w-36 shrink-0" aria-label="Tag">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {MEMORY_TAGS.map((tag) => (
          <SelectItem key={tag} value={tag}>
            {MEMORY_TAG_LABELS[tag]}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

function MemoryRow({ memory, userId }: { memory: Memory; userId: string | undefined }) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(memory.content);
  const [tag, setTag] = useState<MemoryTag>(memory.tag);
  const update = useUpdateMemory(userId);
  const remove = useDeleteMemory(userId);
  const cleaned = normalizeMemory(draft);

  const save = () => {
    if (!cleaned) return;
    update.mutate({ id: memory.id, content: cleaned, tag }, { onSuccess: () => setEditing(false) });
  };

  if (editing) {
    return (
      <li className="flex items-center gap-2 py-2">
        <Input
          value={draft}
          maxLength={MEMORY_CONTENT_MAX}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") save();
            if (e.key === "Escape") setEditing(false);
          }}
          autoFocus
          aria-label="Edit memory"
        />
        <TagSelect value={tag} onChange={setTag} />
        <Button size="icon" variant="ghost" onClick={save} disabled={!cleaned || update.isPending} aria-label="Save">
          <Check className="h-4 w-4" />
        </Button>
        <Button
          size="icon"
          variant="ghost"
          onClick={() => {
            setDraft(memory.content);
            setTag(memory.tag);
            setEditing(false);
          }}
          aria-label="Cancel"
        >
          <X className="h-4 w-4" />
        </Button>
      </li>
    );
  }

  return (
    <li className="group flex items-center gap-2 py-2">
      <span className="flex-1 text-sm">{memory.content}</span>
      {memory.source === "auto" && (
        <span className="text-xs text-muted-foreground">from a chat</span>
      )}
      <Button size="icon" variant="ghost" onClick={() => setEditing(true)} aria-label="Edit memory">
        <Pencil className="h-4 w-4" />
      </Button>
      <Button
        size="icon"
        variant="ghost"
        onClick={() => remove.mutate(memory.id)}
        disabled={remove.isPending}
        aria-label="Delete memory"
      >
        <Trash2 className="h-4 w-4" />
      </Button>
    </li>
  );
}

/** Settings > Memory (PIP-1640): what JACK remembers about the user across chats. */
export function MemorySettings() {
  const { user } = useAuth();
  const userId = user?.id;
  const memories = useMemories(userId);
  const enabled = useMemoryEnabled(userId);
  const setEnabled = useSetMemoryEnabled(userId);
  const create = useCreateMemory(userId);
  const clear = useClearMemories(userId);
  const [draft, setDraft] = useState("");
  const [tag, setTag] = useState<MemoryTag>("topic");
  const cleaned = normalizeMemory(draft);
  const isOn = enabled.data !== false;
  const list = memories.data ?? [];

  const add = () => {
    if (!cleaned) return;
    create.mutate({ content: cleaned, tag }, { onSuccess: () => setDraft("") });
  };

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader className="flex flex-row items-start justify-between gap-4 space-y-0">
          <div className="space-y-1.5">
            <CardTitle className="flex items-center gap-2">
              <Brain className="h-5 w-5" aria-hidden="true" />
              Memory
            </CardTitle>
            <CardDescription>
              JACK saves short facts about you from your chats, like the topics you work on, the bills you
              follow and how you like answers. It uses them in later chats and in the project assistant, so
              you don't have to repeat yourself. You can also say "remember that…" in any chat.
            </CardDescription>
          </div>
          <Switch
            checked={isOn}
            onCheckedChange={(v) => setEnabled.mutate(v)}
            disabled={enabled.isLoading || setEnabled.isPending}
            aria-label="Turn memory on or off"
          />
        </CardHeader>
        {!isOn && (
          <CardContent>
            <p className="text-sm text-muted-foreground">
              Memory is off. JACK won't save anything new or use these facts in answers.
            </p>
          </CardContent>
        )}
      </Card>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between gap-4 space-y-0">
          <CardTitle className="text-base">Saved facts ({list.length})</CardTitle>
          {list.length > 0 && (
            <AlertDialog>
              <AlertDialogTrigger asChild>
                <Button variant="outline" size="sm" disabled={clear.isPending}>
                  Clear all
                </Button>
              </AlertDialogTrigger>
              <AlertDialogContent>
                <AlertDialogHeader>
                  <AlertDialogTitle>Clear all memories?</AlertDialogTitle>
                  <AlertDialogDescription>
                    JACK will forget all {list.length} saved facts. This can't be undone.
                  </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel>Cancel</AlertDialogCancel>
                  <AlertDialogAction onClick={() => clear.mutate()}>Clear all</AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
          )}
        </CardHeader>
        <CardContent className="space-y-6">
          <div className="flex items-center gap-2">
            <Input
              value={draft}
              maxLength={MEMORY_CONTENT_MAX}
              placeholder="Add a fact, e.g. I work on K-12 education policy"
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && add()}
              aria-label="New memory"
            />
            <TagSelect value={tag} onChange={setTag} />
            <Button onClick={add} disabled={!cleaned || create.isPending}>
              <Plus className="mr-1 h-4 w-4" />
              Add
            </Button>
          </div>

          {memories.isLoading ? (
            <div className="space-y-2">
              <Skeleton className="h-8 w-full" />
              <Skeleton className="h-8 w-full" />
            </div>
          ) : memories.isError ? (
            <p className="text-sm text-destructive">Could not load your memories.</p>
          ) : list.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              Nothing saved yet. Facts appear here as you chat with JACK.
            </p>
          ) : (
            MEMORY_TAGS.filter((t) => list.some((m) => m.tag === t)).map((t) => (
              <section key={t}>
                <Badge variant="secondary" className="mb-1">
                  {MEMORY_TAG_LABELS[t]}
                </Badge>
                <ul className="divide-y">
                  {list
                    .filter((m) => m.tag === t)
                    .map((m) => (
                      <MemoryRow key={m.id} memory={m} userId={userId} />
                    ))}
                </ul>
              </section>
            ))
          )}
        </CardContent>
      </Card>
    </div>
  );
}
