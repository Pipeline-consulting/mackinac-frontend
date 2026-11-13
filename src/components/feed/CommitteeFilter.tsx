import { useMemo, useState } from "react";
import { SearchablePickFilter } from "@/components/feed/SearchablePickFilter";
import { formatBillCount } from "@/data/bills";
import { useBillCommittees } from "@/hooks/useBills";
import {
  ALL_COMMITTEES_LABEL,
  COMMITTEE_LABEL,
  NO_COMMITTEE,
  NO_COMMITTEE_LABEL,
  listedCommitteeName,
} from "@/lib/billCommittees";

interface CommitteeFilterProps {
  cycle: string;
  /** "Search all sessions" is on: list every session's committees. */
  allSessions: boolean;
  /** The committee's name, `NO_COMMITTEE`, or "all". */
  value: string;
  onChange: (value: string) => void;
  id?: string;
  className?: string;
}

const committeeOptionLabel = (value: string) => (value === NO_COMMITTEE ? NO_COMMITTEE_LABEL : value);

/**
 * The feed's Committee filter (PIP-1535): every committee bills in the
 * session were referred to, with how many, found by typing any part of the
 * name, and No committee for bills that have none. Names that differ only in
 * capitalization are one entry.
 */
export function CommitteeFilter({ cycle, allSessions, value, ...props }: CommitteeFilterProps) {
  // Wanted for one list at a time: every session's is about 70 requests, so
  // switching session or Search all sessions does not read the new list
  // until the filter is hovered, focused or opened again.
  const listKey = allSessions ? "all" : cycle;
  const [wantedFor, setWantedFor] = useState<string | null>(null);
  // A link naming a committee reads the session's list (four requests) at
  // once, so the button shows the listed spelling. Not every session's (about
  // 70): there it waits, as before, and shows the link's own text.
  const namesCommittee = value !== "all" && value !== NO_COMMITTEE && !allSessions;
  const query = useBillCommittees(cycle, {
    allSessions,
    enabled: wantedFor === listKey || namesCommittee,
  });
  const options = useMemo(
    () =>
      query.data && [
        // First, not among the names: it is not a committee.
        { value: NO_COMMITTEE, detail: formatBillCount(query.data.noCommittee) },
        ...query.data.committees.map((committee) => ({
          value: committee.name,
          detail: formatBillCount(committee.bills),
        })),
      ],
    [query.data]
  );

  return (
    <SearchablePickFilter
      {...props}
      // A link's committee in another capitalization shows, and is checked, as listed.
      value={listedCommitteeName(value, query.data?.committees)}
      optionLabel={committeeOptionLabel}
      label={COMMITTEE_LABEL}
      allLabel={ALL_COMMITTEES_LABEL}
      noun="committee"
      nounPlural="committees"
      placeholder="Type a committee's name…"
      options={options}
      isError={query.isError}
      isFetching={query.isFetching}
      onRetry={() => void query.refetch()}
      onWanted={() => setWantedFor(listKey)}
    />
  );
}
