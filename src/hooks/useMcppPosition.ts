import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import type {
  BillPriority,
  DbBillNote,
  DbMcppPosition,
  FeedBill,
  McppPositionValue,
} from "@/data/bills";
import type { BillDetailData } from "@/hooks/useBillDetail";

export interface UpsertMcppPositionInput {
  billId: string;
  position?: McppPositionValue | null;
  priority?: BillPriority | null;
  director?: string | null;
  isPublished?: boolean;
}

function patchFeedBill(
  bill: FeedBill,
  patch: UpsertMcppPositionInput
): FeedBill {
  return {
    ...bill,
    position: patch.position !== undefined ? patch.position : bill.position,
    priority: patch.priority !== undefined ? patch.priority : bill.priority,
    director: patch.director !== undefined ? patch.director : bill.director,
    isPublished:
      patch.isPublished !== undefined ? patch.isPublished : bill.isPublished,
  };
}

export function useUpsertMcppPosition() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (input: UpsertMcppPositionInput): Promise<DbMcppPosition> => {
      const payload: {
        bill_id: string;
        set_at: string;
        position?: McppPositionValue | null;
        priority?: BillPriority | null;
        director_assignment?: string | null;
        is_published?: boolean;
      } = {
        bill_id: input.billId,
        set_at: new Date().toISOString(),
      };
      if (input.position !== undefined) payload.position = input.position;
      if (input.priority !== undefined) payload.priority = input.priority;
      if (input.director !== undefined) {
        payload.director_assignment = input.director;
      }
      if (input.isPublished !== undefined) {
        payload.is_published = input.isPublished;
      }

      const { data, error } = await supabase
        .from("mcpp_positions")
        .upsert(payload, { onConflict: "bill_id" })
        .select("position, priority, director_assignment, is_published")
        .single();

      if (error) throw error;
      return data as DbMcppPosition;
    },
    onSuccess: (_data, variables) => {
      // Patch infinite feed pages in place for snappy UI.
      queryClient.setQueriesData(
        { queryKey: ["bills", "feed"] },
        (old: unknown) => {
          if (!old || typeof old !== "object") return old;
          const data = old as {
            pages?: Array<{ bills: FeedBill[]; [k: string]: unknown }>;
            pageParams?: unknown[];
          };
          if (!data.pages) return old;
          return {
            ...data,
            pages: data.pages.map((page) => ({
              ...page,
              bills: page.bills.map((b) =>
                b.id === variables.billId ? patchFeedBill(b, variables) : b
              ),
            })),
          };
        }
      );

      queryClient.setQueryData(
        ["bills", "detail", variables.billId],
        (old: BillDetailData | undefined) => {
          if (!old) return old;
          return {
            ...old,
            bill: patchFeedBill(old.bill, variables),
          };
        }
      );
    },
    onError: (error: Error) => {
      toast.error(
        error.message?.includes("mcpp_positions") ||
          error.message?.includes("schema cache")
          ? "Position save failed — apply the mcpp_positions migration first."
          : error.message || "Failed to save position"
      );
    },
  });
}

export function useAddBillNote() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (input: {
      billId: string;
      content: string;
    }): Promise<DbBillNote> => {
      const {
        data: { user },
      } = await supabase.auth.getUser();

      if (!user?.id) {
        throw new Error("Sign in required to add notes");
      }

      const { data, error } = await supabase
        .from("bill_notes")
        .insert({
          bill_id: input.billId,
          content: input.content.trim(),
          author_id: user.id,
        })
        .select("*")
        .single();

      if (error) throw error;
      return data as DbBillNote;
    },
    onSuccess: (note, variables) => {
      queryClient.setQueryData(
        ["bills", "detail", variables.billId],
        (old: BillDetailData | undefined) => {
          if (!old) return old;
          return {
            ...old,
            notes: [note, ...(old.notes ?? [])],
          };
        }
      );
    },
    onError: (error: Error) => {
      toast.error(
        error.message?.includes("bill_notes") ||
          error.message?.includes("schema cache")
          ? "Note save failed — apply the bill_notes migration first."
          : error.message || "Failed to save note"
      );
    },
  });
}
