import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { FLAGS_QUERY_KEY } from "@/hooks/useExpertFlags";
import {
  EMAIL_FORMAT_RE,
  EXPERT_EMAIL_DOMAIN_ERROR,
  expertDisplayName,
  isAllowedExpertEmail,
  type DbBillExpert,
} from "@/data/bills";

export const EXPERTS_QUERY_KEY = ["bill-experts"] as const;

function asExpert(row: unknown): DbBillExpert {
  return row as DbBillExpert;
}

export function useExperts() {
  return useQuery({
    queryKey: EXPERTS_QUERY_KEY,
    queryFn: async (): Promise<DbBillExpert[]> => {
      const { data, error } = await supabase
        .from("bill_experts")
        .select(
          "id, first_name, last_name, email, focus_area, is_active, created_by, created_at, updated_at"
        )
        .order("last_name", { ascending: true })
        .order("first_name", { ascending: true });
      if (error) {
        const msg = error.message?.toLowerCase() ?? "";
        if (
          msg.includes("bill_experts") ||
          msg.includes("schema cache") ||
          error.code === "PGRST205" ||
          error.code === "42P01"
        ) {
          return [];
        }
        throw error;
      }
      return (data ?? []).map(asExpert);
    },
    staleTime: 60_000,
  });
}

export interface SaveExpertInput {
  firstName: string;
  lastName: string;
  email: string;
  focusArea?: string | null;
}

function normalizeExpertInput(input: SaveExpertInput) {
  const firstName = input.firstName.trim();
  const lastName = input.lastName.trim();
  const email = input.email.trim().toLowerCase();
  const focusArea = input.focusArea?.trim() || null;
  if (!firstName || !lastName) {
    throw new Error("First name and last name are required");
  }
  if (!EMAIL_FORMAT_RE.test(email)) {
    throw new Error("Enter a valid email address");
  }
  if (!isAllowedExpertEmail(email)) {
    throw new Error(EXPERT_EMAIL_DOMAIN_ERROR);
  }
  return { firstName, lastName, email, focusArea };
}

export function useAddExpert() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (input: SaveExpertInput): Promise<DbBillExpert> => {
      const { firstName, lastName, email, focusArea } =
        normalizeExpertInput(input);

      const {
        data: { user },
      } = await supabase.auth.getUser();

      const existing = (queryClient.getQueryData(EXPERTS_QUERY_KEY) as
        | DbBillExpert[]
        | undefined)?.find(
        (row) => row.email.toLowerCase() === email
      );

      if (existing) {
        if (existing.is_active) {
          throw new Error(
            `${expertDisplayName(existing.first_name, existing.last_name)} is already on the roster`
          );
        }
        const { data, error } = await supabase
          .from("bill_experts")
          .update({
            first_name: firstName,
            last_name: lastName,
            focus_area: focusArea,
            is_active: true,
          })
          .eq("id", existing.id)
          .select(
            "id, first_name, last_name, email, focus_area, is_active, created_by, created_at, updated_at"
          )
          .single();
        if (error) throw error;
        return asExpert(data);
      }

      const { data, error } = await supabase
        .from("bill_experts")
        .insert({
          first_name: firstName,
          last_name: lastName,
          email,
          focus_area: focusArea,
          created_by: user?.id ?? null,
        })
        .select(
          "id, first_name, last_name, email, focus_area, is_active, created_by, created_at, updated_at"
        )
        .single();
      if (error) {
        if (error.code === "23505") {
          throw new Error("That email is already on the roster");
        }
        throw error;
      }
      return asExpert(data);
    },
    onSuccess: (expert) => {
      queryClient.setQueryData(
        EXPERTS_QUERY_KEY,
        (old: DbBillExpert[] | undefined) => {
          const list = old ?? [];
          const without = list.filter((row) => row.id !== expert.id);
          return [...without, expert].sort((a, b) =>
            expertDisplayName(a.first_name, a.last_name).localeCompare(
              expertDisplayName(b.first_name, b.last_name)
            )
          );
        }
      );
    },
    onError: (error: Error) => {
      toast.error(error.message || "Failed to save expert");
    },
  });
}

export function useUpdateExpert() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (
      input: SaveExpertInput & { id: string }
    ): Promise<DbBillExpert> => {
      const { firstName, lastName, email, focusArea } =
        normalizeExpertInput(input);
      const { data, error } = await supabase
        .from("bill_experts")
        .update({
          first_name: firstName,
          last_name: lastName,
          email,
          focus_area: focusArea,
        })
        .eq("id", input.id)
        .select(
          "id, first_name, last_name, email, focus_area, is_active, created_by, created_at, updated_at"
        )
        .single();
      if (error) {
        if (error.code === "23505") {
          throw new Error("That email is already on the roster");
        }
        throw error;
      }
      return asExpert(data);
    },
    onSuccess: (expert) => {
      queryClient.setQueryData(
        EXPERTS_QUERY_KEY,
        (old: DbBillExpert[] | undefined) =>
          (old ?? []).map((row) => (row.id === expert.id ? expert : row))
      );
      // Flag lists show the expert's name and an "inactive" tag.
      void queryClient.invalidateQueries({ queryKey: FLAGS_QUERY_KEY });
    },
    onError: (error: Error) => {
      toast.error(error.message || "Failed to update expert");
    },
  });
}

export function useSetExpertActive() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (input: {
      id: string;
      isActive: boolean;
    }): Promise<DbBillExpert> => {
      const { data, error } = await supabase
        .from("bill_experts")
        .update({ is_active: input.isActive })
        .eq("id", input.id)
        .select(
          "id, first_name, last_name, email, focus_area, is_active, created_by, created_at, updated_at"
        )
        .single();
      if (error) throw error;
      return asExpert(data);
    },
    onSuccess: (expert) => {
      queryClient.setQueryData(
        EXPERTS_QUERY_KEY,
        (old: DbBillExpert[] | undefined) =>
          (old ?? []).map((row) => (row.id === expert.id ? expert : row))
      );
      // Flag lists show the expert's name and an "inactive" tag.
      void queryClient.invalidateQueries({ queryKey: FLAGS_QUERY_KEY });
      toast.success(
        expert.is_active
          ? `${expertDisplayName(expert.first_name, expert.last_name)} is active again`
          : `${expertDisplayName(expert.first_name, expert.last_name)} was deactivated`
      );
    },
    onError: (error: Error) => {
      toast.error(error.message || "Failed to update expert");
    },
  });
}
