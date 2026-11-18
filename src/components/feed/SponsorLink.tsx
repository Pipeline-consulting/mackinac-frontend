import type { MouseEvent } from "react";
import { Link } from "react-router-dom";
import {
  isLinkableSponsor,
  sponsorLinkTitle,
  sponsorRosterLabel,
  sponsorRosterTitle,
  type SponsorRoster,
} from "@/lib/billSponsors";
import { cn } from "@/lib/utils";

interface SponsorLinkProps {
  name: string;
  /** Filter the feed to this lawmaker's bills, in place. */
  onSelect?: (name: string) => void;
  /** Outside the feed: a link to it, filtered to this lawmaker. */
  to?: string;
  /** Called as the `to` link is followed, e.g. to close the panel it is in. */
  onNavigate?: () => void;
  /**
   * Party, district and hometown shown after the name, "(R-90), Hudsonville"
   * (PIP-1564). Nothing is added when the sponsor has no roster match.
   */
  roster?: SponsorRoster | null;
  className?: string;
}

/**
 * A sponsor's name that shows all their bills (PIP-1522). Plain text when
 * there is no lawmaker to link (the feed's "—") or nowhere to go. The roster
 * label follows the name as plain text, so the link still names only the
 * lawmaker.
 */
export function SponsorLink({ name, onSelect, to, onNavigate, roster, className }: SponsorLinkProps) {
  const linkable = isLinkableSponsor(name);
  const rosterLabel = linkable ? sponsorRosterLabel(roster) : null;
  const rosterSuffix = rosterLabel && (
    <span title={sponsorRosterTitle(roster) ?? undefined}> {rosterLabel}</span>
  );
  if (!linkable || (!onSelect && !to)) {
    return (
      <span className={className}>
        {name}
        {rosterSuffix}
      </span>
    );
  }
  const linkClass = cn(
    "rounded-sm text-left underline-offset-2 hover:text-foreground hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
    className
  );
  if (!onSelect) {
    return (
      <>
        <Link to={to!} className={linkClass} title={sponsorLinkTitle(name)} onClick={onNavigate}>
          {name}
        </Link>
        {rosterSuffix}
      </>
    );
  }
  return (
    <>
      <button
        type="button"
        className={linkClass}
        title={sponsorLinkTitle(name)}
        // Inside a bill card, the click would also open the bill.
        onClick={(event: MouseEvent) => {
          event.preventDefault();
          event.stopPropagation();
          onSelect(name);
        }}
      >
        {name}
      </button>
      {rosterSuffix}
    </>
  );
}
