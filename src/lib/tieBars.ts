/**
 * Tie-barred bill packages (PIP-1316), built from the "TIE BAR WITH" clause
 * the Legislature puts at the end of a bill's title, e.g.
 * "… TIE BAR WITH: HB 6062'26, HB 6063'26, SB 0012'25, HJR F'25".
 *
 * The clause is often one-way (HB 4034 names HB 4033, HB 4033 names nobody),
 * so a package is every bill reachable through these links in either
 * direction, not just the bills one title lists.
 *
 * No imports: the node:test file loads this module directly.
 */

const TIE_BAR_CLAUSE = /TIE BAR WITH:?([\s\S]*)$/i;
// Type, then a number ("6062", "0012") or a joint-resolution letter ("F",
// "AA"), then the year it was introduced ("'26"), which is in the same
// session and is dropped.
const TIE_BAR_TOKEN = /\b(HB|SB|HR|SR|HCR|SCR|HJR|SJR)\s+(\d+|[A-Z]{1,3})(?:'\d{2})?(?![A-Za-z0-9])/g;

export interface TieBarRef {
  billType: string;
  billNumber: string;
}

export interface TieBarBillRow {
  id: string;
  billType: string;
  billNumber: string;
  title: string | null;
}

export interface TieBarPackageMember {
  /** "HB 6061" */
  key: string;
  billType: string;
  billNumber: string;
  /** Null when the bill is named in a title but is not in the tracker. */
  id: string | null;
}

export interface TieBarPackage {
  /** Every bill in the package, the current one included, in bill order. */
  members: TieBarPackageMember[];
}

/** "0012" -> "12" (bills store numbers without padding); letters stay as-is. */
export function normalizeBillNumber(raw: string): string {
  const value = raw.trim().toUpperCase();
  if (/^\d+$/.test(value)) return String(Number(value));
  return value;
}

export function billKey(billType: string, billNumber: string): string {
  return `${billType.toUpperCase()} ${normalizeBillNumber(billNumber)}`;
}

/** Bills named after "TIE BAR WITH" in a title, normalized and de-duplicated. */
export function parseTieBarRefs(title: string | null | undefined): TieBarRef[] {
  const clause = title?.match(TIE_BAR_CLAUSE)?.[1];
  if (!clause) return [];
  const seen = new Set<string>();
  const refs: TieBarRef[] = [];
  for (const match of clause.matchAll(TIE_BAR_TOKEN)) {
    const ref = { billType: match[1], billNumber: normalizeBillNumber(match[2]) };
    const key = billKey(ref.billType, ref.billNumber);
    if (seen.has(key)) continue;
    seen.add(key);
    refs.push(ref);
  }
  return refs;
}

function compareMembers(a: TieBarPackageMember, b: TieBarPackageMember): number {
  if (a.billType !== b.billType) return a.billType.localeCompare(b.billType);
  const an = Number(a.billNumber);
  const bn = Number(b.billNumber);
  if (Number.isFinite(an) && Number.isFinite(bn)) return an - bn;
  // Joint resolutions: "Z" before "AA", the order the Legislature assigns them.
  return a.billNumber.length - b.billNumber.length || a.billNumber.localeCompare(b.billNumber);
}

/** Keys named in some title that are not among `rows` (their ids are unknown). */
export function unresolvedTieBarKeys(rows: TieBarBillRow[]): TieBarRef[] {
  const present = new Set(rows.map((row) => billKey(row.billType, row.billNumber)));
  const missing = new Map<string, TieBarRef>();
  for (const row of rows) {
    for (const ref of parseTieBarRefs(row.title)) {
      const key = billKey(ref.billType, ref.billNumber);
      if (!present.has(key)) missing.set(key, ref);
    }
  }
  return [...missing.values()];
}

/**
 * Packages for one session, keyed by bill id. `rows` are the bills whose
 * title carries a tie-bar clause; `knownIds` resolves bills that are only
 * named by others. A bill with no package is simply absent from the map.
 */
export function buildTieBarPackages(
  rows: TieBarBillRow[],
  knownIds: Map<string, string> = new Map()
): Map<string, TieBarPackage> {
  const parent = new Map<string, string>();
  const find = (key: string): string => {
    let root = key;
    while (parent.get(root) !== root) root = parent.get(root)!;
    // Path compression keeps later lookups flat.
    let node = key;
    while (parent.get(node) !== root) {
      const next = parent.get(node)!;
      parent.set(node, root);
      node = next;
    }
    return root;
  };
  const add = (key: string) => {
    if (!parent.has(key)) parent.set(key, key);
  };
  const union = (a: string, b: string) => {
    const ra = find(a);
    const rb = find(b);
    if (ra !== rb) parent.set(ra, rb);
  };

  const ids = new Map(knownIds);
  const refsByKey = new Map<string, TieBarRef>();
  for (const row of rows) {
    const self = billKey(row.billType, row.billNumber);
    ids.set(self, row.id);
    refsByKey.set(self, { billType: row.billType, billNumber: normalizeBillNumber(row.billNumber) });
    for (const ref of parseTieBarRefs(row.title)) {
      const other = billKey(ref.billType, ref.billNumber);
      if (other === self) continue;
      add(self);
      add(other);
      refsByKey.set(other, ref);
      union(self, other);
    }
  }

  const groups = new Map<string, TieBarPackageMember[]>();
  for (const key of parent.keys()) {
    const root = find(key);
    const ref = refsByKey.get(key)!;
    const members = groups.get(root) ?? [];
    members.push({ key, billType: ref.billType, billNumber: ref.billNumber, id: ids.get(key) ?? null });
    groups.set(root, members);
  }

  const byBillId = new Map<string, TieBarPackage>();
  for (const members of groups.values()) {
    if (members.length < 2) continue;
    const pkg: TieBarPackage = { members: members.sort(compareMembers) };
    for (const member of members) {
      if (member.id) byBillId.set(member.id, pkg);
    }
  }
  return byBillId;
}
