-- PIP-910: Persist MCL section refs scraped/parsed from legislature.mi.gov
-- bill digests onto bills (bill-side input for relevance c3).
--
-- Precedence for scoring (PIP-853): bills.mcl_refs > description parse >
-- bill_michiganvotes.mcl_refs (MV dump fallback). Do not sync into BMV here.
-- RLS: bills already has public SELECT; no new policy required.

alter table bills
  add column if not exists mcl_refs text[] not null default '{}';

comment on column bills.mcl_refs is
  'Parsed MCL section tokens from legislature Amends/description, e.g. {"MCL 333.20920"}';

create index if not exists bills_mcl_gin on bills using gin (mcl_refs);
