import { useMemo, useState } from "react";
import { SearchablePickFilter } from "@/components/feed/SearchablePickFilter";
import { useBillSponsors } from "@/hooks/useBills";
import { ALL_SPONSORS_LABEL, SPONSOR_LABEL, sponsorBillCount } from "@/lib/billSponsors";

interface SponsorFilterProps {
  cycle: string;
  /** "Search all sessions" is on: list every session's lawmakers. */
  allSessions: boolean;
  /** The sponsor's name, or "all". */
  value: string;
  onChange: (value: string) => void;
  id?: string;
  className?: string;
  /** Opened from inside a modal (the narrow-screen Filters sheet). */
  modal?: boolean;
}

/**
 * The feed's Sponsor filter (PIP-1522): every lawmaker who sponsored a bill
 * in the session, with how many, found by typing any part of the name.
 */
export function SponsorFilter({ cycle, allSessions, ...props }: SponsorFilterProps) {
  const [wanted, setWanted] = useState(false);
  const query = useBillSponsors(cycle, { allSessions, enabled: wanted });
  const options = useMemo(
    () => query.data?.map((sponsor) => ({ value: sponsor.name, detail: sponsorBillCount(sponsor.bills) })),
    [query.data]
  );

  return (
    <SearchablePickFilter
      {...props}
      label={SPONSOR_LABEL}
      allLabel={ALL_SPONSORS_LABEL}
      noun="lawmaker"
      nounPlural="lawmakers"
      placeholder="Type a lawmaker's name…"
      options={options}
      isError={query.isError}
      isFetching={query.isFetching}
      onRetry={() => void query.refetch()}
      onWanted={() => setWanted(true)}
    />
  );
}
