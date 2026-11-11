import type { KeyboardEvent, MouseEvent } from "react";
import { Link } from "react-router-dom";
import { isLinkableSponsor, sponsorLinkTitle } from "@/lib/billSponsors";
import { cn } from "@/lib/utils";

interface SponsorLinkProps {
  name: string;
  /** Filter the feed to this lawmaker's bills, in place. */
  onSelect?: (name: string) => void;
  /** Outside the feed: a link to it, filtered to this lawmaker. */
  to?: string;
  className?: string;
}

/**
 * A sponsor's name that shows all their bills (PIP-1522). Plain text when
 * there is no lawmaker to link (the feed's "—") or nowhere to go.
 */
export function SponsorLink({ name, onSelect, to, className }: SponsorLinkProps) {
  if (!isLinkableSponsor(name) || (!onSelect && !to)) {
    return <span className={className}>{name}</span>;
  }
  const linkClass = cn(
    "rounded-sm text-left underline-offset-2 hover:text-foreground hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
    className
  );
  if (!onSelect) {
    return (
      <Link to={to!} className={linkClass} title={sponsorLinkTitle(name)}>
        {name}
      </Link>
    );
  }
  return (
    <button
      type="button"
      className={linkClass}
      title={sponsorLinkTitle(name)}
      // Inside a bill card, the click and Enter would also open the bill.
      onClick={(event: MouseEvent) => {
        event.preventDefault();
        event.stopPropagation();
        onSelect(name);
      }}
      onKeyDown={(event: KeyboardEvent) => {
        if (event.key === "Enter" || event.key === " ") event.stopPropagation();
      }}
    >
      {name}
    </button>
  );
}
