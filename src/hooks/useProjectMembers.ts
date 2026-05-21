import { useState, useEffect, useCallback } from "react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { useAuth } from "@/contexts/AuthContext";

export interface ProjectMember {
  id: string;
  userId: string;
  name: string;
  email: string;
  avatarUrl: string | null;
  addedAt: string;
}

export function useProjectMembers(projectId: string | undefined) {
  const [members, setMembers] = useState<ProjectMember[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const { user } = useAuth();

  const fetchMembers = useCallback(async () => {
    if (!projectId) return;
    setIsLoading(true);
    try {
      const { data: memberRows, error: memberError } = await supabase
        .from("project_members")
        .select("id, user_id, added_at")
        .eq("project_id", projectId)
        .order("added_at", { ascending: true });

      if (memberError) throw memberError;
      if (!memberRows || memberRows.length === 0) {
        setMembers([]);
        return;
      }

      const userIds = memberRows.map((r) => r.user_id);
      const { data: profileRows, error: profileError } = await supabase
        .from("profiles")
        .select("id, name, email, avatar_url")
        .in("id", userIds);

      if (profileError) throw profileError;

      const profileMap = Object.fromEntries(
        (profileRows || []).map((p) => [p.id, p])
      );

      setMembers(
        memberRows.map((row) => {
          const profile = profileMap[row.user_id];
          return {
            id: row.id,
            userId: row.user_id,
            name: profile?.name || profile?.email || "Unknown",
            email: profile?.email || "",
            avatarUrl: profile?.avatar_url || null,
            addedAt: row.added_at,
          };
        })
      );
    } catch (error) {
      console.error("Error fetching project members:", error);
    } finally {
      setIsLoading(false);
    }
  }, [projectId]);

  useEffect(() => {
    fetchMembers();
  }, [fetchMembers]);

  const addMember = async (userId: string) => {
    if (!projectId || !user) return;
    try {
      const { error } = await supabase.from("project_members").insert({
        project_id: projectId,
        user_id: userId,
        added_by: user.id,
      });
      if (error) throw error;
      await fetchMembers();
      toast.success("Member added");
    } catch (error: any) {
      console.error("Error adding member:", error);
      toast.error(error.message || "Failed to add member");
    }
  };

  const removeMember = async (userId: string) => {
    if (!projectId) return;
    try {
      const { error } = await supabase
        .from("project_members")
        .delete()
        .eq("project_id", projectId)
        .eq("user_id", userId);
      if (error) throw error;
      setMembers((prev) => prev.filter((m) => m.userId !== userId));
      toast.success("Member removed");
    } catch (error) {
      console.error("Error removing member:", error);
      toast.error("Failed to remove member");
    }
  };

  return { members, isLoading, addMember, removeMember };
}
