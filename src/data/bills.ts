/**
 * Bill Tracker — legislature data types, constants, and DB → UI mappers.
 * Source of truth: Supabase `bills`, `bill_status_history`, `bill_documents`.
 */

export type BillType = "HB" | "SB" | "HR" | "SR" | "HCR" | "SCR" | "HJR" | "SJR";

export type BillStatusDb =
  | "introduced"
  | "in_committee"
  | "committee_passed"
  | "passed_house"
  | "passed_senate"
  | "enrolled"
  | "signed"
  | "vetoed"
  | "died";

export type BillChamber = "House" | "Senate";

export type BillSortField = "last_action_at" | "introduced_date";

/** Sort option shown in the feed filter bar. */
export type BillSortOption =
  | "newest"
  | "oldest"
  | "introduced_date"
  | "relevance_desc"
  | "relevance_asc"
  /** Lawmaker A–Z, by `bills.sponsor_sort`, the trimmed name (PIP-1522). */
  | "sponsor"
  /** Committee A–Z, as the name is stored (PIP-1535). */
  | "committee";

/** True for either relevance direction; these sort on the embedded score, not a bills column. */
export function isRelevanceSort(option: BillSortOption): boolean {
  return option === "relevance_desc" || option === "relevance_asc";
}

/**
 * MCPP stance on a bill. Shared with AI suggestions (PIP-993).
 * - `null` / missing row = unset ("Set position")
 * - `no_position` = deliberate abstain ("No position")
 * Watch is a separate `is_watched` flag, not a stance.
 */
export type McppPositionValue =
  | "support"
  | "oppose"
  | "neutral"
  | "no_position";

/**
 * `unimportant` is an explicit "no impact" triage rejection (PIP-1352), the same
 * value Quorum calls Unimportant. It is a priority, not a stance, and never
 * touches Position or Watch.
 */
export type BillPriority = "high" | "medium" | "low" | "unimportant";

/**
 * Filter value for the position control.
 * - `positioned` = human stance is set (support / oppose / neutral / no_position)
 * - `unset` = no mcpp_positions row / null position
 */
export type PositionFilter =
  | McppPositionValue
  | "all"
  | "unset"
  | "positioned";

export const DEFAULT_LEGISLATIVE_CYCLE = "2025-2026";

/**
 * MCPP department that owns a bill (BT-36), as the slug a bill stores.
 *
 * Replaced the old per-person Director assignment: Michael Van Beek rejected
 * person-level ownership because some areas have two owners who split bills by
 * expertise, some have none, and staffing churns faster than a named roster.
 *
 * `fundamentals` is his intended catch-all and is a NORMAL value — it sorts,
 * filters and displays like the others. "No department" is the separate empty
 * state, not `fundamentals`.
 *
 * Admins rename, add and remove departments in the `bill_departments` table
 * (PIP-1523; see useDepartments). A slug never changes, so a rename is a label
 * change and bills keep their assignments.
 */
export type BillDepartment = string;

/** What a department slug looks like (the `bill_departments.slug` check). */
export const DEPARTMENT_SLUG_RE = /^[a-z][a-z0-9_]{0,59}$/;

/**
 * The nine departments the table is seeded with, in Michael's email order
 * (Aug 19 2026, deliberately not alphabetical). Used until the table loads, and
 * when it does not exist yet.
 */
export const DEPARTMENT_OPTIONS: {
  value: BillDepartment;
  label: string;
}[] = [
  { value: "education", label: "Education" },
  { value: "energy_environment", label: "Energy/Environment" },
  { value: "labor", label: "Labor" },
  { value: "transparency", label: "Transparency" },
  { value: "healthcare", label: "Healthcare" },
  { value: "fiscal", label: "Fiscal" },
  { value: "criminal_justice", label: "Criminal Justice" },
  { value: "regulation", label: "Regulation" },
  { value: "fundamentals", label: "Fundamentals" },
];

export const DEPARTMENT_LABELS: Record<BillDepartment, string> =
  Object.fromEntries(DEPARTMENT_OPTIONS.map(({ value, label }) => [value, label]));

/**
 * Departments the feed is narrowed to; a bill matches when it has any of them.
 * Empty means every department.
 */
export type DepartmentFilter = BillDepartment[];

const BUILT_IN_DEPARTMENT_ORDER: ReadonlyMap<string, number> = new Map(
  DEPARTMENT_OPTIONS.map(({ value }, index) => [value, index])
);

/**
 * The departments in `values`, once each, in taxonomy order: `order` when the
 * caller has the admin's list, else the seeded nine first, then any others by
 * slug. Stored arrays, filters and URLs all go through this so two lists with
 * the same departments are the same list. Anything that is not a slug, and the
 * old `all`, is dropped; whether a slug is still a department is the caller's
 * check, against the loaded list.
 */
export function normalizeDepartments(
  values: readonly string[] | null | undefined,
  order: ReadonlyMap<string, number> = BUILT_IN_DEPARTMENT_ORDER
): BillDepartment[] {
  const rank = (slug: string) => order.get(slug) ?? Number.MAX_SAFE_INTEGER;
  return [...new Set(values ?? [])]
    .filter((value) => value !== "all" && DEPARTMENT_SLUG_RE.test(value))
    .sort((a, b) => rank(a) - rank(b) || a.localeCompare(b));
}

/** A readable name for a slug no list knows yet: `energy_environment` → "Energy environment". */
export function humanizeDepartmentSlug(slug: string): string {
  const words = slug.replace(/_/g, " ").trim();
  return words.charAt(0).toUpperCase() + words.slice(1);
}

/**
 * A new department's slug from its name: lowercase words joined by `_`, unique
 * among `taken` (archived ones included, since a slug is never reused).
 */
export function departmentSlugFor(label: string, taken: Iterable<string>): string {
  const used = new Set(taken);
  let base = label
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 50)
    .replace(/_+$/, "");
  if (!/^[a-z]/.test(base)) base = `dept${base ? `_${base}` : ""}`;
  let slug = base;
  for (let n = 2; used.has(slug); n++) slug = `${base}_${n}`;
  return slug;
}

/** `?department=labor,fiscal`. A single slug and the old `all` still read. */
export function parseDepartmentParam(value: string | null): DepartmentFilter {
  return normalizeDepartments(value?.split(","));
}

export function formatDepartmentParam(departments: readonly string[]): string {
  return normalizeDepartments(departments).join(",");
}

/** A position, priority or department value as the apply-to-package flow sees it. */
export type BillFieldValue = string | readonly string[] | null;

/** Unset is null, or no departments. */
export function isUnsetFieldValue(value: BillFieldValue): boolean {
  return value === null || (typeof value !== "string" && value.length === 0);
}

/** Departments are the same when they hold the same slugs, in any order. */
export function sameFieldValue(a: BillFieldValue, b: BillFieldValue): boolean {
  if (isUnsetFieldValue(a) || isUnsetFieldValue(b)) {
    return isUnsetFieldValue(a) && isUnsetFieldValue(b);
  }
  if (typeof a === "string" || typeof b === "string") return a === b;
  return formatDepartmentParam(a) === formatDepartmentParam(b);
}

/**
 * How many department chips fit on a feed card before the rest collapse into
 * a "+n" chip. Two keeps the row on a line next to the status chip.
 */
export const FEED_CARD_DEPARTMENT_LIMIT = 2;

export type ExpertRequestStatus =
  | "pending"
  | "responded"
  | "cancelled"
  | "expired";

/** A roster expert's id, `"me"` (the logged-in expert), or `"all"`. */
export type ExpertFilter = string | "all";

export const EXPERT_FILTER_ME = "me";

/** Which relationship the expert filter matches (PIP-1397). */
export type ExpertFilterRole = "assigned" | "flagged" | "either";

export const EXPERT_FILTER_ROLES: { value: ExpertFilterRole; label: string }[] = [
  { value: "assigned", label: "Assigned" },
  { value: "flagged", label: "Flagged" },
  { value: "either", label: "Either" },
];

export function expertDisplayName(
  firstName: string,
  lastName: string
): string {
  return `${firstName} ${lastName}`.trim();
}

export const EMAIL_FORMAT_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const MACKINAC_EMAIL_DOMAIN = "mackinac.org";
const EXPERT_EMAIL_EXCEPTIONS = [
  "hassan@boostpanda.ai",
  "brian@pipeline.app",
  "i.saudshakeel@gmail.com",
] as const;

export const EXPERT_EMAIL_DOMAIN_ERROR =
  "Expert email must be a @mackinac.org address.";

export function isAllowedExpertEmail(email: string): boolean {
  const normalized = email.trim().toLowerCase();
  if (!EMAIL_FORMAT_RE.test(normalized)) return false;
  const at = normalized.lastIndexOf("@");
  if (at < 0) return false;
  if (normalized.slice(at + 1) === MACKINAC_EMAIL_DOMAIN) return true;
  return (EXPERT_EMAIL_EXCEPTIONS as readonly string[]).includes(normalized);
}

/** Columns safe to select in the app — never include token_hash. */
export const EXPERT_REQUEST_LIST_SELECT =
  "id, bill_id, expert_id, expert_name, expert_email, note, requested_by, requested_at, status, response_position, response_priority, response_reasoning, responded_at, email_sent_at, email_error";

/** A flag only puts a bill on an expert's radar; it never asks for a reply (PIP-1397). */
export const EXPERT_FLAG_SELECT =
  "id, bill_id, expert_id, note, flagged_by, flagged_at, email_sent_at, email_error";

export const POSITION_CHIP: Record<McppPositionValue, string> = {
  support: "bg-emerald-700 text-white dark:bg-emerald-900 dark:text-emerald-200",
  oppose: "bg-red-700 text-white dark:bg-red-900 dark:text-red-200",
  neutral: "bg-amber-600 text-white dark:bg-amber-900 dark:text-amber-200",
  no_position: "bg-slate-500 text-white dark:bg-slate-700 dark:text-slate-200",
};

export const POSITION_OPTIONS: {
  value: McppPositionValue;
  label: string;
}[] = [
  { value: "support", label: "Support" },
  { value: "oppose", label: "Oppose" },
  { value: "neutral", label: "Neutral" },
  { value: "no_position", label: "No position" },
];

export const PRIORITY_OPTIONS: { value: BillPriority; label: string }[] = [
  { value: "high", label: "High" },
  { value: "medium", label: "Medium" },
  { value: "low", label: "Low" },
  // Label wording is pending Cami's confirmation (PIP-1352). The SPA reads it
  // from here; the expert email keeps its own copy (PRIORITY_LABELS in
  // send-expert-request).
  { value: "unimportant", label: "Unimportant" },
];

/** Display label for a stored priority; unknown values pass through as-is. */
export function positionLabel(value: string): string {
  return POSITION_OPTIONS.find((option) => option.value === value)?.label ?? value;
}

export function priorityLabel(value: string): string {
  return PRIORITY_OPTIONS.find((option) => option.value === value)?.label ?? value;
}

/**
 * Sentinel for the "clear the priority" option in a Select: Radix reserves the
 * empty string for the placeholder. NULL means never triaged, which PIP-1352 keeps
 * distinct from Low and Unimportant, so a wrong pick must be undoable.
 */
export const PRIORITY_UNSET = "__unset__" as const;

/** Biennial Michigan legislative cycles to probe when discovering sessions. */
export const KNOWN_LEGISLATIVE_CYCLES = [
  "2025-2026",
  "2023-2024",
  "2021-2022",
  "2019-2020",
  "2017-2018",
  "2015-2016",
  "2013-2014",
  "2011-2012",
  "2009-2010",
] as const;

export const BILLS_PAGE_SIZE = 25;

export const HOUSE_BILL_TYPES: BillType[] = ["HB", "HR", "HCR", "HJR"];
export const SENATE_BILL_TYPES: BillType[] = ["SB", "SR", "SCR", "SJR"];

export const CHAMBERS: BillChamber[] = ["House", "Senate"];

export const BILL_STATUS_OPTIONS: { value: BillStatusDb; label: string }[] = [
  { value: "introduced", label: "Introduced" },
  { value: "in_committee", label: "In Committee" },
  { value: "committee_passed", label: "Committee Passed" },
  { value: "passed_house", label: "Passed House" },
  { value: "passed_senate", label: "Passed Senate" },
  { value: "enrolled", label: "Enrolled" },
  { value: "signed", label: "Signed" },
  { value: "vetoed", label: "Vetoed" },
  { value: "died", label: "Died" },
];

export const STATUS_LABELS: Record<BillStatusDb, string> = Object.fromEntries(
  BILL_STATUS_OPTIONS.map(({ value, label }) => [value, label])
) as Record<BillStatusDb, string>;

export const STATUS_BADGE_COLORS: Record<string, string> = {
  Introduced: "bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-200 dark:border-slate-700",
  "In Committee": "bg-yellow-50 text-yellow-700 border-yellow-200 dark:bg-yellow-950/40 dark:text-yellow-200 dark:border-yellow-800",
  "Committee Passed": "bg-orange-50 text-orange-700 border-orange-200 dark:bg-orange-950/40 dark:text-orange-200 dark:border-orange-800",
  "Passed House": "bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950/40 dark:text-blue-200 dark:border-blue-800",
  "Passed Senate": "bg-indigo-50 text-indigo-700 border-indigo-200 dark:bg-indigo-950/40 dark:text-indigo-200 dark:border-indigo-800",
  Enrolled: "bg-purple-50 text-purple-700 border-purple-200 dark:bg-purple-950/40 dark:text-purple-200 dark:border-purple-800",
  Signed: "bg-green-50 text-green-700 border-green-200 dark:bg-green-950/40 dark:text-green-200 dark:border-green-800",
  Vetoed: "bg-red-50 text-red-700 border-red-200 dark:bg-red-950/40 dark:text-red-200 dark:border-red-800",
  Died: "bg-slate-100 text-slate-500 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700",
};

/** Formula C (PIP-1078). Older rows stay visible until someone clicks Relevance. */
export const RELEVANCE_ALGO_VERSION = "relevance-v1.3.0";

/** Embedded `bill_relevance_scores` row from PostgREST (hand-typed; not in generated types yet). */
export interface DbBillRelevanceScore {
  /**
   * 0–100. Floored bills (is_excluded) store 1 (PIP-1086). Unscored bills
   * have no embed row. `extractRelevanceScore` treats a non-numeric score
   * as "no score" unless `is_excluded`.
   */
  score: number | null;
  data_completeness: number;
  computed_at: string;
  /** Every assigned topic is always-exclude; score is floored, bill stays visible. */
  is_excluded?: boolean;
  /** Website topics that triggered the exclusion. */
  exclusion_topics?: string[];
  /** `no_always` | `no_unless_only`. */
  exclusion_rule?: string | null;
  /** `relevance-v1.3.0` is Formula C. Missing or older means the badge can regenerate. */
  algo_version?: string | null;
}

/** Embedded / standalone `mcpp_positions` row. */
export interface DbMcppPosition {
  id?: string;
  bill_id?: string;
  position: McppPositionValue | null;
  priority: BillPriority | null;
  /** Column is `text[]`; PostgREST can still hand back null for a missing embed. */
  department: BillDepartment[] | null;
  expert_id?: string | null;
  workflow_status?: string | null;
  is_watched?: boolean;
  set_by?: string | null;
  set_at?: string;
  updated_at?: string;
}

export interface DbBillExpert {
  id: string;
  first_name: string;
  last_name: string;
  email: string;
  focus_area: string | null;
  is_active: boolean;
  created_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface DbBillExpertRequest {
  id: string;
  bill_id: string;
  expert_id: string | null;
  expert_name: string;
  expert_email: string;
  note: string | null;
  requested_by: string | null;
  requested_at: string;
  status: ExpertRequestStatus;
  response_position: McppPositionValue | null;
  response_priority: BillPriority | null;
  response_reasoning: string | null;
  responded_at: string | null;
  email_sent_at: string | null;
  email_error: string | null;
}

export interface DbBillExpertFlag {
  id: string;
  bill_id: string;
  expert_id: string;
  note: string | null;
  flagged_by: string | null;
  flagged_at: string;
  email_sent_at: string | null;
  email_error: string | null;
}

/** The slim flag the feed embeds on each bill: who is flagged, by name. */
export interface DbBillFlagEmbed {
  expert_id: string;
  bill_experts:
    | { first_name: string; last_name: string }
    | { first_name: string; last_name: string }[]
    | null;
}

export interface DbBillNote {
  id: string;
  bill_id: string;
  content: string;
  author_id: string;
  is_pinned: boolean;
  created_at: string;
  updated_at?: string;
  /** Set by the database only when the author changes the text (PIP-1311). */
  edited_at?: string | null;
}

export interface DbBill {
  id: string;
  bill_type: BillType;
  bill_number: string;
  legislative_cycle: string;
  title: string | null;
  description: string | null;
  sponsor: string | null;
  co_sponsors: string[];
  committee: string | null;
  status: BillStatusDb | null;
  status_raw: string | null;
  last_action: string | null;
  last_action_at: string | null;
  introduced_date: string | null;
  full_text_url: string | null;
  impact_areas: string[];
  /** "MCL 206.30"-style tokens parsed from the description (PIP-910). */
  mcl_refs: string[];
  summaries: unknown;
  source_id: string;
  source_url: string | null;
  content_hash: string | null;
  scraped_at: string | null;
  created_at: string;
  updated_at: string;
  /**
   * Denormalised mirror of `bill_relevance_scores.is_excluded`. Kept for UI
   * distinction; the default feed does not filter on it (PIP-1086).
   */
  relevance_excluded?: boolean;
  /** PostgREST embed — object (1:1) or null / absent when unscored. */
  bill_relevance_scores?: DbBillRelevanceScore | DbBillRelevanceScore[] | null;
  /** PostgREST embed — object (1:1) or null / absent when unset. */
  mcpp_positions?: DbMcppPosition | DbMcppPosition[] | null;
  /** PostgREST embed — latest asks; used for the card name + answered flag. */
  bill_expert_requests?: DbBillExpertRequest | DbBillExpertRequest[] | null;
  /** PostgREST embed — experts flagged for awareness (PIP-1397). */
  bill_expert_flags?: DbBillFlagEmbed | DbBillFlagEmbed[] | null;
  /**
   * PostgREST computed relationship — the primary sponsor's roster row for
   * this bill's session (PIP-1560). Null when the sponsor name has no match,
   * absent when the roster migration is not applied.
   */
  sponsor_legislator?: DbSponsorLegislator | DbSponsorLegislator[] | null;
}

/** One `legislators` row as the feed embeds it (PIP-1560). */
export interface DbSponsorLegislator {
  chamber: "house" | "senate";
  district: number;
  /** `R`, `D`, or `I`. */
  party: string;
  /** The roster's Residence column (city or township). */
  hometown: string | null;
}

export interface DbBillStatusHistory {
  id: string;
  bill_id: string;
  action: string;
  action_date: string | null;
  status: BillStatusDb | null;
  journal: string | null;
  journal_detail: string | null;
  journal_url: string | null;
  journal_type: string | null;
  sequence: number | null;
  action_hash: string;
  source: string;
  created_at: string;
  /** True when this line is a floor step with no standing-committee report in that chamber (PIP-883). */
  skipped_committee?: boolean;
}

export interface DbBillDocument {
  id: string;
  bill_id: string;
  name: string | null;
  document_type: string | null;
  file_url: string;
  file_type: string | null;
  html_content: string | null;
  content_hash: string | null;
  source: string;
  uploaded_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface DbFiscalAgencyAnalysis {
  id: string;
  agency: "HFA" | "SFA";
  title: string | null;
  analysis_stage: string;
  analysis_date: string | null;
  link_text: string;
  file_url: string;
  file_ext: string;
  page_count: number | null;
  session: string;
  content?: string | null;
}

/** Feed card / list row shape (legislature fields + optional relevance + MCPP). */
export interface FeedBill {
  id: string;
  billNumber: string;
  billType: BillType;
  chamber: BillChamber;
  legislativeCycle: string;
  title: string;
  /** Legislature digest (`bills.description`). Not AI-generated. */
  officialDescription: string;
  /** For display: trimmed, or "—" when there is none. */
  sponsor: string;
  /**
   * The primary sponsor, trimmed, or null when there is none: the value of
   * `bills.sponsor_sort`, which the Sponsor filter, sort and list use. Links
   * and grouping use it so they match those exactly.
   */
  sponsorName: string | null;
  /**
   * The primary sponsor's party (`R` / `D` / `I`), district, chamber and
   * hometown from the legislator roster (PIP-1560), each null when the
   * sponsor has no roster match. `sponsor` is unchanged either way.
   */
  sponsorParty: string | null;
  sponsorDistrict: number | null;
  sponsorChamber: "house" | "senate" | null;
  sponsorHometown: string | null;
  coSponsors: string[];
  /** For display: trimmed, or "—" when there is none. */
  committee: string;
  /**
   * The committee as stored (blank included), or null when NULL: what the
   * Committee filter and sort match (PIP-1535), so grouping uses it too.
   */
  committeeName: string | null;
  introducedDate: string | null;
  lastActionAt: string | null;
  lastAction: string | null;
  status: BillStatusDb | null;
  statusLabel: string;
  statusRaw: string | null;
  impactAreas: string[];
  /** "MCL 206.30"-style tokens; empty for new-act bills with no Amends clause. */
  mclRefs: string[];
  sourceUrl: string | null;
  sourceId: string;
  summaries: string[];
  relevanceScore: number | null;
  relevanceDataCompleteness: number | null;
  relevanceComputedAt: string | null;
  /** Null when the embed predates Formula C. The badge offers a regenerate click. */
  relevanceAlgoVersion: string | null;
  /** Floored by the topic gate (PIP-1086); score is 1, bill stays in the feed. */
  relevanceExcluded: boolean;
  /** Website topics that triggered the exclusion. */
  relevanceExclusionTopics: string[];
  /** MCPP stance; null = unset ("Set position"). */
  position: McppPositionValue | null;
  priority: BillPriority | null;
  /** Taxonomy order; empty when the bill has no department. */
  departments: BillDepartment[];
  /** Current roster assignment; null for unassigned or one-off emails. */
  expertId: string | null;
  /** Snapshot name from the live (pending/responded) request, if any. */
  expertName: string | null;
  expertRequestStatus: "pending" | "responded" | null;
  /** Experts flagged for awareness. Separate from the one assigned expert. */
  flaggedExperts: { expertId: string; name: string }[];
  /** Independent tracking flag — not a stance (PIP-993). */
  isWatched: boolean;
  /** auth.users id of who last set the MCPP position row. */
  positionSetBy: string | null;
  positionSetAt: string | null;
}

/** Mirrors BT-06 `session_stats` (client-side until get-bill-list lands). */
export interface BillFeedStats {
  totalTracked: number;
  totalPositioned: number;
  totalHighPriority: number;
}

export function chamberFromBillType(billType: BillType): BillChamber {
  return billType.startsWith("H") ? "House" : "Senate";
}

export function billTypesForChamber(chamber: BillChamber | "all"): BillType[] | null {
  if (chamber === "all") return null;
  return chamber === "House" ? HOUSE_BILL_TYPES : SENATE_BILL_TYPES;
}

export function formatBillNumber(billType: BillType, billNumber: string): string {
  return `${billType} ${billNumber}`;
}

/** Strip trailing "Last Action: …" line from search-result description digests. */
export function cleanBillDescription(description: string | null | undefined): string {
  if (!description) return "";
  const trimmed = description.trim();
  const match = trimmed.match(/\nLast Action:\s*.+$/is);
  if (match) {
    return trimmed.slice(0, match.index).trim();
  }
  return trimmed;
}

/** A bill's title, or its description when it has none. Empty when it has neither. */
export function billDisplayTitle(
  title: string | null | undefined,
  description: string | null | undefined
): string {
  return title?.trim() || cleanBillDescription(description);
}

const AMENDS_MARKER = /\bAmends\b/i;
// Case-sensitive: the legislature starts the section list with a capital
// "Creates", while a lowercase "creates" can sit inside the subject itself.
const CREATES_MARKER = /\bCreates\b/;
// Case-sensitive like "Creates": the subject itself often ends "; repeal".
const REPEALS_MARKER = /\bRepeals\b/;
const TIE_BAR_MARKER = /TIE BAR WITH/i;
const MIN_FEED_CARD_TITLE = 8;

/**
 * Shorten a legislature title for the feed card and the bill detail header.
 * Cuts before the first "Amends", "Creates", "Repeals" or "TIE BAR WITH". Does
 * not match the verb "amend" ("A bill to amend…") or "Amendments". Display-only
 * — keep FeedBill.title full; the detail header offers it under "Show full
 * official title". Mirrors `subject_title` in the backend `bill_summary.py`.
 *
 * "…enact. Amends secs. 16335…" → "…enact"
 * "…tax act; repeal. Repeals 2025 PA 23 (MCL …)" → "…tax act; repeal"
 * "Repeals 2016 PA 389 (MCL …)" → unchanged (marker at start)
 * "TIE BAR WITH: SB 12" only → unchanged (marker at start)
 * "Amendments to the insurance code" → unchanged
 */
export function trimFeedCardTitle(title: string): string {
  const trimmed = title.trim();
  if (!trimmed) return trimmed;

  let cut = trimmed.length;
  for (const marker of [AMENDS_MARKER, CREATES_MARKER, REPEALS_MARKER, TIE_BAR_MARKER]) {
    const index = trimmed.match(marker)?.index;
    if (index != null) cut = Math.min(cut, index);
  }
  if (cut === 0 || cut === trimmed.length) return trimmed;

  const kept = trimmed.slice(0, cut).replace(/[\s.;,:-]+$/g, "").trim();
  if (kept.length < MIN_FEED_CARD_TITLE) return trimmed;
  return kept;
}

export function statusLabel(status: BillStatusDb | null | undefined): string {
  if (!status) return "Unknown";
  return STATUS_LABELS[status] ?? status.replace(/_/g, " ");
}

export function parseSummaries(raw: unknown): string[] {
  if (!raw) return [];
  if (Array.isArray(raw)) {
    return raw.filter((s): s is string => typeof s === "string" && s.trim().length > 0);
  }
  if (typeof raw === "string" && raw.trim()) return [raw];
  return [];
}

/** Normalize PostgREST embed (object | array | null) to a single score row. */
export function extractRelevanceScore(
  embedded: DbBill["bill_relevance_scores"]
): DbBillRelevanceScore | null {
  if (!embedded) return null;
  const row = Array.isArray(embedded) ? embedded[0] : embedded;
  if (!row) return null;
  // A floored row is identified by is_excluded (score is 1). Keep it even if
  // an old null-score row is still around, or the UI offers to score again.
  if (row.is_excluded) return row;
  if (typeof row.score !== "number") return null;
  return row;
}

/** Normalize PostgREST embed (object | array | null) to a single MCPP position row. */
export function extractMcppPosition(
  embedded: DbBill["mcpp_positions"]
): DbMcppPosition | null {
  if (!embedded) return null;
  const row = Array.isArray(embedded) ? embedded[0] : embedded;
  if (!row || typeof row !== "object") return null;
  return row;
}

/**
 * Latest request: show pending/responded; a newer cancel hides older answers.
 * Only `requested_at` and `status` are read, so a slim embed works too.
 */
export function extractLiveExpertRequest<
  T extends Pick<DbBillExpertRequest, "requested_at" | "status">,
>(embedded: T | T[] | null | undefined): T | null {
  if (!embedded) return null;
  const rows = (Array.isArray(embedded) ? embedded : [embedded]).filter(
    (row): row is T => Boolean(row?.requested_at)
  );
  rows.sort(
    (a, b) =>
      new Date(b.requested_at).getTime() - new Date(a.requested_at).getTime()
  );
  const latest = rows[0];
  if (!latest) return null;
  if (latest.status === "pending" || latest.status === "responded") {
    return latest;
  }
  return null;
}

/** Flagged experts by name, A to Z. Deactivated experts keep their name. */
export function extractFlaggedExperts(
  embedded: DbBillFlagEmbed | DbBillFlagEmbed[] | null | undefined
): FeedBill["flaggedExperts"] {
  if (!embedded) return [];
  return (Array.isArray(embedded) ? embedded : [embedded])
    .map((flag) => {
      const expert = Array.isArray(flag.bill_experts)
        ? flag.bill_experts[0]
        : flag.bill_experts;
      return {
        expertId: flag.expert_id,
        name: expert
          ? expertDisplayName(expert.first_name, expert.last_name)
          : "Expert",
      };
    })
    .sort((a, b) => a.name.localeCompare(b.name));
}

/** "MCL 206.30" → "206.30" — Mongo `section_number` stores the bare number. */
export function mclSectionFromToken(token: string): string {
  return token.replace(/^MCL\s+/i, "").trim();
}

/** Deterministic dummy "Reintroduction" chip until cross_cycle_links exist. */
export function isDummyReintroduction(billId: string): boolean {
  let hash = 0;
  for (let i = 0; i < billId.length; i++) {
    hash = (hash + billId.charCodeAt(i) * (i + 1)) % 7;
  }
  return hash === 0;
}

export function mapDbBillToFeedBill(row: DbBill): FeedBill {
  const status = row.status;
  const relevance = extractRelevanceScore(row.bill_relevance_scores);
  const mcpp = extractMcppPosition(row.mcpp_positions);
  const expertRequest = extractLiveExpertRequest(row.bill_expert_requests);
  const legislator = Array.isArray(row.sponsor_legislator)
    ? (row.sponsor_legislator[0] ?? null)
    : (row.sponsor_legislator ?? null);
  return {
    id: row.id,
    billNumber: formatBillNumber(row.bill_type, row.bill_number),
    billType: row.bill_type,
    chamber: chamberFromBillType(row.bill_type),
    legislativeCycle: row.legislative_cycle,
    title:
      billDisplayTitle(row.title, row.description) ||
      formatBillNumber(row.bill_type, row.bill_number),
    officialDescription:
      cleanBillDescription(row.description) || row.title?.trim() || "",
    sponsor: row.sponsor?.trim() || "—",
    sponsorName: trimSponsorName(row.sponsor),
    sponsorParty: legislator?.party ?? null,
    sponsorDistrict: legislator?.district ?? null,
    sponsorChamber: legislator?.chamber ?? null,
    sponsorHometown: legislator?.hometown?.trim() || null,
    coSponsors: row.co_sponsors ?? [],
    committee: row.committee?.trim() || "—",
    committeeName: row.committee ?? null,
    introducedDate: row.introduced_date,
    lastActionAt: row.last_action_at,
    lastAction: row.last_action,
    status,
    statusLabel: statusLabel(status),
    statusRaw: row.status_raw,
    impactAreas: row.impact_areas ?? [],
    mclRefs: row.mcl_refs ?? [],
    sourceUrl: row.source_url,
    sourceId: row.source_id,
    summaries: parseSummaries(row.summaries),
    relevanceScore: relevance?.score ?? null,
    relevanceExcluded: Boolean(relevance?.is_excluded ?? row.relevance_excluded),
    relevanceExclusionTopics: relevance?.exclusion_topics ?? [],
    relevanceDataCompleteness:
      relevance != null ? Number(relevance.data_completeness) : null,
    relevanceComputedAt: relevance?.computed_at ?? null,
    relevanceAlgoVersion: relevance?.algo_version ?? null,
    position: mcpp?.position ?? null,
    priority: mcpp?.priority ?? null,
    departments: normalizeDepartments(mcpp?.department),
    expertId: mcpp?.expert_id ?? expertRequest?.expert_id ?? null,
    expertName: expertRequest?.expert_name ?? null,
    expertRequestStatus:
      expertRequest?.status === "pending" || expertRequest?.status === "responded"
        ? expertRequest.status
        : null,
    flaggedExperts: extractFlaggedExperts(row.bill_expert_flags),
    isWatched: Boolean(mcpp?.is_watched),
    positionSetBy: mcpp?.set_by ?? null,
    positionSetAt: mcpp?.set_at ?? null,
  };
}

/**
 * A sponsor's name trimmed exactly as `bills.sponsor_sort` is (spaces, tabs
 * and line breaks; see its migration), or null when nothing is left. The
 * Sponsor filter matches that column, so links and grouping must trim the
 * same way: a broader trim (a no-break space, say) would send a name the
 * column does not hold.
 */
export function trimSponsorName(sponsor: string | null | undefined): string | null {
  return sponsor?.replace(/^[ \t\r\n]+|[ \t\r\n]+$/g, "") || null;
}

/** "32 bills", "1 bill". */
export function formatBillCount(bills: number): string {
  return `${bills.toLocaleString()} ${bills === 1 ? "bill" : "bills"}`;
}

export function sortFieldFromOption(option: BillSortOption): BillSortField {
  return option === "introduced_date" ? "introduced_date" : "last_action_at";
}

export function sortAscendingFromOption(option: BillSortOption): boolean {
  return option === "oldest";
}

const EASTERN_TIME_ZONE = "America/Detroit";

/** Calendar day in Michigan, YYYY-MM-DD. Journal dates are compared to this. */
export function easternTodayISO(now: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: EASTERN_TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(now);
  const year = parts.find((part) => part.type === "year")?.value;
  const month = parts.find((part) => part.type === "month")?.value;
  const day = parts.find((part) => part.type === "day")?.value;
  if (!year || !month || !day) return "";
  return `${year}-${month}-${day}`;
}

/** True when the legislature dated this row after today in Michigan. */
export function isUpcomingActionDate(
  actionDate: string | null | undefined,
  today: string = easternTodayISO()
): boolean {
  return Boolean(actionDate && today && actionDate > today);
}

export function groupDateKey(isoDate: string | null): string {
  if (!isoDate) return "No date";
  const d = new Date(isoDate + "T12:00:00");
  if (Number.isNaN(d.getTime())) return "No date";
  const today = new Date();
  const todayKey = today.toDateString();
  const yesterday = new Date(today);
  yesterday.setDate(yesterday.getDate() - 1);
  const short = d.toLocaleDateString("en-US", { month: "short", day: "numeric" });
  if (d.toDateString() === todayKey) return `Today · ${short}`;
  if (d.toDateString() === yesterday.toDateString()) return `Yesterday · ${short}`;
  return d.toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

export function formatCycleLabel(cycle: string): string {
  return cycle.replace("-", "–");
}

/** "as enacted" → "Enacted"; unspecified stays "Analysis". */
export function fiscalAnalysisStageLabel(stage: string): string {
  if (!stage || stage === "unspecified") return "Analysis";
  return stage.replace(/^as /, "").replace(/\b\w/g, (ch) => ch.toUpperCase());
}

/** Documents-tab title, e.g. "SFA · Enacted". */
export function fiscalAnalysisRowLabel(
  item: Pick<
    DbFiscalAgencyAnalysis,
    "agency" | "analysis_stage" | "title" | "link_text"
  >
): string {
  const stage = item.analysis_stage || "unspecified";
  if (stage !== "unspecified") {
    return `${item.agency} · ${fiscalAnalysisStageLabel(stage)}`;
  }
  const fallback = item.title?.trim() || item.link_text?.trim();
  if (fallback) return `${item.agency} · ${fallback}`;
  return `${item.agency} · Analysis`;
}

/** Bill text stages, best first: the enacted Public Act ranks above every earlier version. */
export const BILL_TEXT_PRIORITY = [
  "public act",
  "enrolled",
  "concurred",
  "engrossed",
  "introduced",
] as const;

export type BillTextStage = (typeof BILL_TEXT_PRIORITY)[number];

/** Concurrence and Public Act rows are stored untyped; their file URL names the stage. */
const STAGE_URL_PATTERNS: Array<[RegExp, BillTextStage]> = [
  [/\/publicact\//i, "public act"],
  [/\/billenrolled\//i, "enrolled"],
  [/\/billconcurred\//i, "concurred"],
  [/\/billengrossed\//i, "engrossed"],
  [/\/billintroduced\//i, "introduced"],
];

type BillDocumentMeta = Pick<
  DbBillDocument,
  "id" | "name" | "document_type" | "file_url"
>;

const STAGE_LABELS: Record<BillTextStage, string> = {
  "public act": "Public Act",
  enrolled: "Enrolled",
  concurred: "Concurred",
  engrossed: "Engrossed",
  introduced: "Introduced",
};

/** Human label for a scraped bill document version; the same stage it is ranked by. */
export function billDocumentLabel(doc: BillDocumentMeta): string {
  if (isBillAnalysisDocument(doc)) return "Analysis";
  const stage = billTextStage(doc);
  if (stage) return STAGE_LABELS[stage];
  // Not a stage in the version order, so it is listed after them.
  if (/\/billconferencereport\//i.test(doc.file_url || "")) return "Conference report";

  const name = doc.name?.trim();
  if (name && name.toLowerCase() !== "unknown") {
    return name.charAt(0).toUpperCase() + name.slice(1);
  }
  return "Document";
}

/**
 * Labels for an already sorted list, best first: a repeated label gets
 * "(earlier)", "(earlier 2)"… so two Engrossed copies can be told apart.
 */
export function billVersionLabels(sorted: BillDocumentMeta[]): Map<string, string> {
  const seen = new Map<string, number>();
  return new Map(
    sorted.map((doc) => {
      const label = billDocumentLabel(doc);
      const count = seen.get(label) ?? 0;
      seen.set(label, count + 1);
      return [doc.id, count === 0 ? label : `${label} (earlier${count > 1 ? ` ${count}` : ""})`];
    })
  );
}

/** Analysis rows saved next to the bill text; they are not versions of the bill. */
export function isBillAnalysisDocument(
  doc: Pick<DbBillDocument, "document_type" | "file_url">
): boolean {
  const type = (doc.document_type || "").toLowerCase();
  const fileUrl = (doc.file_url || "").toLowerCase();
  return type === "analysis" || fileUrl.includes("/billanalysis/");
}

/**
 * A bill's documents split into versions of the bill text and the analyses
 * stored next to it, both best first. Copies of fiscal analyses that are listed
 * on their own (same file URL) are left out of both.
 */
export function splitBillDocuments<T extends BillDocumentMeta & { created_at?: string }>(
  docs: T[],
  analyses: Array<Pick<DbFiscalAgencyAnalysis, "file_url">> = [],
  fullTextUrl?: string | null
): { versions: T[]; storedAnalyses: T[] } {
  const fiscalUrls = new Set(analyses.map((item) => item.file_url));
  const versions: T[] = [];
  const storedAnalyses: T[] = [];
  for (const doc of docs) {
    if (fiscalUrls.has(doc.file_url)) continue;
    (isBillAnalysisDocument(doc) ? storedAnalyses : versions).push(doc);
  }
  return {
    versions: sortBillTextVersions(versions, fullTextUrl),
    storedAnalyses: sortBillTextVersions(storedAnalyses),
  };
}

/** The versions of the bill text itself, best first (see `splitBillDocuments`). */
export function billTextDocuments<T extends BillDocumentMeta & { created_at?: string }>(
  docs: T[],
  analyses: Array<Pick<DbFiscalAgencyAnalysis, "file_url">> = []
): T[] {
  return splitBillDocuments(docs, analyses).versions;
}

export function billTextStage(doc: Pick<DbBillDocument, "document_type" | "file_url">): BillTextStage | null {
  const type = (doc.document_type || "").toLowerCase();
  const typed = BILL_TEXT_PRIORITY.find((stage) => stage === type);
  if (typed) return typed;
  const url = doc.file_url || "";
  return STAGE_URL_PATTERNS.find(([pattern]) => pattern.test(url))?.[1] ?? null;
}

/** Rank of a document with no known stage: after every staged version. */
const UNKNOWN_STAGE_RANK = BILL_TEXT_PRIORITY.length;

function billTextRank(doc: BillDocumentMeta): number {
  const stage = billTextStage(doc);
  return stage ? BILL_TEXT_PRIORITY.indexOf(stage) : UNKNOWN_STAGE_RANK;
}

/**
 * Bill text versions, best first: Public Act → enrolled → concurred →
 * engrossed → introduced → the rest, and newest first within each. A bill's
 * documents are inserted in one batch, so `created_at` often ties; the
 * scraper's own pick (`full_text_url`) then wins, and after that the id, so
 * the order is the same on every load and sorting a sorted list changes nothing.
 */
export function sortBillTextVersions<T extends BillDocumentMeta & { created_at?: string }>(
  docs: T[],
  fullTextUrl?: string | null
): T[] {
  return [...docs].sort((a, b) => {
    const byRank = billTextRank(a) - billTextRank(b);
    if (byRank !== 0) return byRank;
    const byTime =
      new Date(b.created_at ?? 0).getTime() - new Date(a.created_at ?? 0).getTime();
    if (byTime !== 0 && !Number.isNaN(byTime)) return byTime;
    const aPick = fullTextUrl && a.file_url === fullTextUrl ? 1 : 0;
    const bPick = fullTextUrl && b.file_url === fullTextUrl ? 1 : 0;
    if (aPick !== bPick) return bPick - aPick;
    return b.id.localeCompare(a.id);
  });
}

/**
 * The default among versions already sorted by `sortBillTextVersions`: the
 * first one when it has a known stage (the Public Act if the bill became law,
 * else the newest enrolled, concurred, engrossed or introduced version). With
 * no known stage, the bill's full_text_url, else the first version listed.
 */
export function defaultBillTextVersion<T extends BillDocumentMeta>(
  sorted: T[],
  fullTextUrl?: string | null
): T | null {
  const [best] = sorted;
  if (!best) return null;
  if (billTextRank(best) < UNKNOWN_STAGE_RANK) return best;
  return (fullTextUrl && sorted.find((doc) => doc.file_url === fullTextUrl)) || best;
}

/** Pick the default document to show as Bill text (see `defaultBillTextVersion`). */
export function pickDefaultBillDocument<T extends BillDocumentMeta & { created_at?: string }>(
  docs: T[],
  fullTextUrl?: string | null
): T | null {
  return defaultBillTextVersion(sortBillTextVersions(docs, fullTextUrl), fullTextUrl);
}
