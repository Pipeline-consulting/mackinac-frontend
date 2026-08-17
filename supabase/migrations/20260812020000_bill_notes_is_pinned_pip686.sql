-- PIP-686 / BT-11 — pinned-first notes in bill detail slide-over
-- Adds is_pinned so staff can pin internal notes above chronological ones.

alter table bill_notes
  add column if not exists is_pinned boolean not null default false;

create index if not exists bill_notes_bill_pinned_idx
  on bill_notes (bill_id, is_pinned desc, created_at desc);

comment on column bill_notes.is_pinned is
  'When true, note sorts above unpinned notes in the bill detail Notes tab.';
