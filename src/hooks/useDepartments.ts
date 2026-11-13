import { useCallback, useMemo } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
// Untyped client: `bill_departments` is not in the generated types until they
// are regenerated after its migration.
import { supabase } from "@/lib/supabase";
import { isMissingTable } from "@/lib/supabaseErrors";
import {
  DEPARTMENT_OPTIONS,
  departmentSlugFor,
  humanizeDepartmentSlug,
  normalizeDepartments,
} from "@/data/bills";

/** A department as admins manage it (PIP-1523). */
export interface Department {
  slug: string;
  label: string;
  sortOrder: number;
  /** False once an admin removes it: gone from pickers, kept on bills. */
  isActive: boolean;
}

export const DEPARTMENTS_QUERY_KEY = ["bill-departments"] as const;

const BUILT_IN: Department[] = DEPARTMENT_OPTIONS.map(({ value, label }, index) => ({
  slug: value,
  label,
  sortOrder: index + 1,
  isActive: true,
}));

/** The table's data, or null when its migration has not run yet. */
async function fetchDepartments(): Promise<Department[] | null> {
  const { data, error } = await supabase
    .from("bill_departments")
    .select("slug, label, sort_order, is_active")
    .order("sort_order", { ascending: true })
    .order("label", { ascending: true });
  if (error) {
    if (isMissingTable(error)) return null;
    throw error;
  }
  return (data ?? []).map((row) => ({
    slug: row.slug as string,
    label: row.label as string,
    sortOrder: row.sort_order as number,
    isActive: row.is_active as boolean,
  }));
}

/**
 * Every department, in the admin's order, with helpers to label and sort a
 * bill's slugs. Until the list loads, or while the table does not exist, it is
 * the nine the table is seeded with, so nothing flashes or breaks.
 */
export function useDepartments() {
  const query = useQuery({
    queryKey: DEPARTMENTS_QUERY_KEY,
    queryFn: fetchDepartments,
    staleTime: 60_000,
    // A filter waits on this list, so do not hold it through three retries.
    retry: 1,
  });
  const departments = query.data ?? BUILT_IN;

  const bySlug = useMemo(
    () => new Map(departments.map((department) => [department.slug, department])),
    [departments]
  );
  const order = useMemo(
    () => new Map(departments.map((department, index) => [department.slug, index])),
    [departments]
  );
  const active = useMemo(() => departments.filter((department) => department.isActive), [departments]);

  const labelFor = useCallback(
    (slug: string) => bySlug.get(slug)?.label ?? humanizeDepartmentSlug(slug),
    [bySlug]
  );
  const sort = useCallback(
    (slugs: readonly string[] | null | undefined) => normalizeDepartments(slugs, order),
    [order]
  );

  return {
    departments,
    active,
    labelFor,
    sort,
    isKnown: (slug: string) => bySlug.has(slug),
    isRemoved: (slug: string) => bySlug.get(slug)?.isActive === false,
    /** The admin's list has loaded (not the built-in fallback). */
    isLoaded: query.isSuccess,
    /**
     * Loaded, or failed and fell back to the built-in nine. A list that has
     * failed stays settled while it is read again (opening a picker): React
     * Query reports a refetch with no data as pending, not as an error.
     */
    isSettled: query.isSuccess || query.isError || query.errorUpdatedAt > 0,
    /** The list could not be read; the built-in nine stand in for it. */
    isError: query.isError,
    /** Read the list again (opening a picker): it is a few rows, and an admin may have just changed it. */
    refresh: () => void query.refetch(),
    /** The table exists, so admins can change it. */
    canEdit: query.isSuccess && query.data !== null,
  };
}

const NAME_TAKEN = "A department with that name already exists.";
// The table's policies drop an update they do not allow without an error, so
// an update that changed nothing is reported as one.
const NOT_CHANGED = "Nothing changed. Only admins can change departments; try reloading.";

function cleanLabel(label: string): string {
  const trimmed = label.trim().replace(/\s+/g, " ");
  if (!trimmed) throw new Error("Enter a department name.");
  if (trimmed.length > 60) throw new Error("Keep the name to 60 characters or fewer.");
  return trimmed;
}

function readableError(error: { code?: string; message?: string }, fallback: string): string {
  if (error.code === "23505") return NAME_TAKEN;
  if (error.code === "42501") return "Only admins can change departments.";
  return error.message || fallback;
}

function useDepartmentMutation<T>(
  run: (input: T, current: Department[]) => Promise<string>,
  fallback: string
) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (input: T) => {
      const current =
        queryClient.getQueryData<Department[] | null>(DEPARTMENTS_QUERY_KEY) ?? BUILT_IN;
      return run(input, current);
    },
    onSuccess: (message) => toast.success(message),
    onError: (error: Error & { code?: string }) => toast.error(readableError(error, fallback)),
    onSettled: () => queryClient.invalidateQueries({ queryKey: DEPARTMENTS_QUERY_KEY }),
  });
}

/** Admin only (the table's policies): a new department, last in the order. */
export function useAddDepartment() {
  return useDepartmentMutation<string>(async (rawLabel, current) => {
    const label = cleanLabel(rawLabel);
    if (current.some((department) => department.label.toLowerCase() === label.toLowerCase())) {
      throw new Error(NAME_TAKEN);
    }
    const { error } = await supabase.from("bill_departments").insert({
      slug: departmentSlugFor(label, current.map((department) => department.slug)),
      label,
      sort_order: Math.max(0, ...current.map((department) => department.sortOrder)) + 1,
    });
    if (error) throw error;
    return `${label} added`;
  }, "Could not add the department.");
}

/** Admin only: a new name. Bills store the slug, so their assignments stay. */
export function useRenameDepartment() {
  return useDepartmentMutation<{ slug: string; label: string }>(async (input, current) => {
    const label = cleanLabel(input.label);
    if (
      current.some(
        (department) =>
          department.slug !== input.slug && department.label.toLowerCase() === label.toLowerCase()
      )
    ) {
      throw new Error(NAME_TAKEN);
    }
    const { data, error } = await supabase
      .from("bill_departments")
      .update({ label })
      .eq("slug", input.slug)
      .select("slug");
    if (error) throw error;
    if (!data?.length) throw new Error(NOT_CHANGED);
    return `Renamed to ${label}`;
  }, "Could not rename the department.");
}

/**
 * Admin only: remove (archive) or restore. A removed department leaves the
 * pickers and the filter; bills that have it keep it.
 */
export function useSetDepartmentActive() {
  return useDepartmentMutation<{ slug: string; isActive: boolean }>(async (input, current) => {
    const { data, error } = await supabase
      .from("bill_departments")
      .update({ is_active: input.isActive })
      .eq("slug", input.slug)
      .select("slug");
    if (error) throw error;
    if (!data?.length) throw new Error(NOT_CHANGED);
    const label = current.find((department) => department.slug === input.slug)?.label ?? input.slug;
    return input.isActive ? `${label} restored` : `${label} removed. Bills that had it keep it.`;
  }, "Could not update the department.");
}
