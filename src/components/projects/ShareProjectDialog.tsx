import { useState, useEffect } from "react";
import { X, Crown, Loader2, Search, Users } from "lucide-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Avatar, AvatarImage, AvatarFallback } from "@/components/ui/avatar";
import { ScrollArea } from "@/components/ui/scroll-area";
import type { ProjectMember } from "@/hooks/useProjectMembers";
import { useUserSearch } from "@/hooks/useUserSearch";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";

interface OwnerProfile {
  name: string;
  email: string;
  avatarUrl: string | null;
}

interface ShareProjectDialogProps {
  projectId: string;
  ownerId: string;
  members: ProjectMember[];
  isLoadingMembers: boolean;
  addMember: (userId: string) => Promise<void>;
  removeMember: (userId: string) => Promise<void>;
  children: React.ReactNode;
}

function initials(name: string) {
  return name
    .split(" ")
    .map((n) => n[0])
    .join("")
    .toUpperCase()
    .slice(0, 2);
}

export function ShareProjectDialog({
  projectId,
  ownerId,
  members,
  isLoadingMembers,
  addMember,
  removeMember,
  children,
}: ShareProjectDialogProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [showResults, setShowResults] = useState(false);
  const [owner, setOwner] = useState<OwnerProfile | null>(null);
  const { user } = useAuth();
  const memberUserIds = members.map((m) => m.userId);
  const { results, isSearching, search } = useUserSearch([ownerId, ...memberUserIds]);

  const isOwner = user?.id === ownerId;

  useEffect(() => {
    if (!open) {
      setQuery("");
      setShowResults(false);
      return;
    }
    supabase
      .from("profiles")
      .select("name, email, avatar_url")
      .eq("id", ownerId)
      .single()
      .then(({ data, error }) => {
        if (error) { console.error("Error fetching owner profile:", error); return; }
        if (data) {
          setOwner({
            name: data.name || data.email || "Unknown",
            email: data.email || "",
            avatarUrl: data.avatar_url || null,
          });
        }
      });
  }, [open, ownerId]);

  const handleQueryChange = (value: string) => {
    setQuery(value);
    setShowResults(true);
    search(value);
  };

  const handleAdd = async (userId: string) => {
    await addMember(userId);
    setQuery("");
    setShowResults(false);
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>{children}</DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Users className="h-4 w-4" />
            Share Project
          </DialogTitle>
        </DialogHeader>

        {isOwner && (
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input
              placeholder="Search by name or email..."
              value={query}
              onChange={(e) => handleQueryChange(e.target.value)}
              onFocus={() => query && setShowResults(true)}
              onBlur={() => setTimeout(() => setShowResults(false), 150)}
              className="pl-9"
            />

            {showResults && query && (
              <div className="absolute z-10 mt-1 w-full rounded-md border bg-popover shadow-md">
                {isSearching ? (
                  <div className="flex items-center gap-2 p-3 text-sm text-muted-foreground">
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Searching...
                  </div>
                ) : results.length === 0 ? (
                  <div className="p-3 text-sm text-muted-foreground">No users found</div>
                ) : (
                  results.map((result) => (
                    <button
                      key={result.id}
                      className="flex w-full items-center gap-3 px-3 py-2 text-sm hover:bg-muted transition-colors"
                      onMouseDown={() => handleAdd(result.id)}
                    >
                      <Avatar className="h-7 w-7">
                        {result.avatarUrl && <AvatarImage src={result.avatarUrl} className="object-cover" />}
                        <AvatarFallback className="text-xs">{initials(result.name)}</AvatarFallback>
                      </Avatar>
                      <div className="min-w-0 text-left">
                        <div className="font-medium truncate">{result.name}</div>
                        <div className="text-xs text-muted-foreground truncate">{result.email}</div>
                      </div>
                    </button>
                  ))
                )}
              </div>
            )}
          </div>
        )}

        <div className="mt-1">
          <p className="text-xs font-medium text-muted-foreground mb-2">Members</p>
          <ScrollArea className="max-h-64">
            <div className="space-y-1">
              {owner && (
                <div className="flex items-center gap-3 rounded-md px-2 py-1.5">
                  <Avatar className="h-8 w-8">
                    {owner.avatarUrl && <AvatarImage src={owner.avatarUrl} className="object-cover" />}
                    <AvatarFallback className="text-xs">{initials(owner.name)}</AvatarFallback>
                  </Avatar>
                  <div className="flex-1 min-w-0">
                    <div className="text-sm font-medium truncate">{owner.name}</div>
                    <div className="text-xs text-muted-foreground truncate">{owner.email}</div>
                  </div>
                  <div className="flex items-center gap-1 text-xs text-muted-foreground shrink-0">
                    <Crown className="h-3 w-3" />
                    Owner
                  </div>
                </div>
              )}

              {isLoadingMembers ? (
                <div className="flex items-center gap-2 px-2 py-2 text-sm text-muted-foreground">
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Loading...
                </div>
              ) : (
                members.map((member) => (
                  <div key={member.id} className="flex items-center gap-3 rounded-md px-2 py-1.5">
                    <Avatar className="h-8 w-8">
                      {member.avatarUrl && <AvatarImage src={member.avatarUrl} className="object-cover" />}
                      <AvatarFallback className="text-xs">{initials(member.name)}</AvatarFallback>
                    </Avatar>
                    <div className="flex-1 min-w-0">
                      <div className="text-sm font-medium truncate">{member.name}</div>
                      <div className="text-xs text-muted-foreground truncate">{member.email}</div>
                    </div>
                    {isOwner && (
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-7 w-7 shrink-0 text-muted-foreground hover:text-destructive"
                        onClick={() => removeMember(member.userId)}
                      >
                        <X className="h-3.5 w-3.5" />
                      </Button>
                    )}
                  </div>
                ))
              )}

              {!isLoadingMembers && members.length === 0 && (
                <p className="px-2 py-1.5 text-sm text-muted-foreground">
                  {isOwner ? "No members yet. Search above to share." : "No additional members."}
                </p>
              )}
            </div>
          </ScrollArea>
        </div>
      </DialogContent>
    </Dialog>
  );
}
