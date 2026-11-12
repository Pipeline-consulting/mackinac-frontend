import { useMemo, useState } from "react";
import { SearchablePickFilter } from "@/components/feed/SearchablePickFilter";
import { useBillImpactAreas } from "@/hooks/useBills";
import { ALL_OFFICIAL_CATEGORIES_LABEL, OFFICIAL_CATEGORY_LABEL } from "@/lib/officialCategories";

interface OfficialCategoryFilterProps {
  cycle: string;
  /** "Search all sessions" is on: list every session's categories. */
  allSessions: boolean;
  /** The category, or "all". */
  value: string;
  onChange: (value: string) => void;
  /** For a visible `<Label htmlFor>`; the button names itself either way. */
  id?: string;
  /**
   * Opened from inside a modal (the narrow-screen Filters sheet): the list is
   * modal too, or that modal's scroll lock stops it scrolling.
   */
  modal?: boolean;
}

/** The feed's Official Category filter (PIP-1521). */
export function OfficialCategoryFilter({ cycle, allSessions, ...props }: OfficialCategoryFilterProps) {
  // About 1,000 categories (all sessions: ~9,800): read once the filter is
  // wanted (hover, focus or open), not with every feed load.
  const [wanted, setWanted] = useState(false);
  const query = useBillImpactAreas(cycle, { allSessions, enabled: wanted });
  const options = useMemo(() => query.data?.map((category) => ({ value: category })), [query.data]);

  return (
    <SearchablePickFilter
      {...props}
      label={OFFICIAL_CATEGORY_LABEL}
      allLabel={ALL_OFFICIAL_CATEGORIES_LABEL}
      noun="category"
      nounPlural="categories"
      placeholder={`Type to find an ${OFFICIAL_CATEGORY_LABEL.toLowerCase()}…`}
      options={options}
      isError={query.isError}
      isFetching={query.isFetching}
      onRetry={() => void query.refetch()}
      onWanted={() => setWanted(true)}
    />
  );
}
