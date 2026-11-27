import { useQuery } from "@tanstack/react-query";
import { generateDepartmentSuggestion, type DepartmentSuggestionResponse } from "@/lib/api";

/**
 * The AI department suggestion for a bill with no department (PIP-1526).
 * The API generates it once and returns the stored one after that. It goes
 * stale right away, so opening the bill again after a person cleared its
 * departments, or after an admin changed the department list, asks the API
 * again.
 */
export function useDepartmentSuggestion(billId: string | undefined, enabled: boolean) {
  return useQuery<DepartmentSuggestionResponse>({
    queryKey: ["bills", "department-suggestion", billId ?? ""],
    queryFn: () => generateDepartmentSuggestion(billId!),
    enabled: !!billId && enabled,
    refetchOnWindowFocus: false,
    // A 409 (already has a department) or 503 will not change on a retry.
    retry: false,
  });
}
