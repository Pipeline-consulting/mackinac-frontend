/**
 * Bill label colors (PIP-1382).
 *
 * A bill label reads "Category: subcategory" ("Environmental protection:
 * sewage"). The pill is colored by the text before the colon, so every
 * "Environmental protection: ..." label shares one color. A label with no
 * colon is its own category ("Crimes"), and a trailing colon is ignored
 * ("Congress:").
 *
 * To change a color, edit LABEL_COLOR_FAMILIES below: move a category to
 * another family, or change a family's `color`. Related categories share a
 * family on purpose (every local-government body is indigo, every tax is red),
 * so a family is the unit a reader learns. Category names are matched in lower
 * case, without extra spaces.
 *
 * Education orange, Taxation red and Energy yellow were asked for by the
 * people who use the tracker; Environment is green and Health blue. The
 * other families got the hues furthest from the families they most often
 * share a bill with (measured on production bills in Oct 2026), so two
 * neighbouring pills rarely look alike.
 *
 * Categories not listed get an outlined grey pill with no fill, so "not in a
 * family yet" reads differently from State government's filled slate. The
 * listed families cover about 87% of the labels in production (Oct 2026); the
 * rest are the long tail.
 *
 * Tailwind reads class names from the source text, so every color is written
 * out in full in SWATCHES rather than built from a name.
 */

export type LabelColor =
  | "orange"
  | "red"
  | "yellow"
  | "lime"
  | "green"
  | "teal"
  | "cyan"
  | "blue"
  | "indigo"
  | "purple"
  | "fuchsia"
  | "pink"
  | "slate";

type Swatch = {
  /** The pill: tinted background, dark text, soft border. */
  badge: string;
  /** The card's left edge, which follows the bill's first label. */
  border: string;
};

export const SWATCHES: Record<LabelColor, Swatch> = {
  orange: { badge: "bg-orange-500/10 text-orange-800 border-orange-500/20 dark:text-orange-300 dark:border-orange-400/30", border: "border-l-orange-500" },
  red: { badge: "bg-red-500/10 text-red-800 border-red-500/20 dark:text-red-300 dark:border-red-400/30", border: "border-l-red-500" },
  yellow: { badge: "bg-yellow-500/10 text-yellow-800 border-yellow-500/20 dark:text-yellow-200 dark:border-yellow-400/30", border: "border-l-yellow-500" },
  lime: { badge: "bg-lime-500/10 text-lime-800 border-lime-500/20 dark:text-lime-200 dark:border-lime-400/30", border: "border-l-lime-500" },
  green: { badge: "bg-green-500/10 text-green-800 border-green-500/20 dark:text-green-300 dark:border-green-400/30", border: "border-l-green-500" },
  teal: { badge: "bg-teal-500/10 text-teal-800 border-teal-500/20 dark:text-teal-300 dark:border-teal-400/30", border: "border-l-teal-500" },
  cyan: { badge: "bg-cyan-500/10 text-cyan-800 border-cyan-500/20 dark:text-cyan-300 dark:border-cyan-400/30", border: "border-l-cyan-500" },
  blue: { badge: "bg-blue-500/10 text-blue-800 border-blue-500/20 dark:text-blue-300 dark:border-blue-400/30", border: "border-l-blue-500" },
  indigo: { badge: "bg-indigo-500/10 text-indigo-800 border-indigo-500/20 dark:text-indigo-300 dark:border-indigo-400/30", border: "border-l-indigo-500" },
  purple: { badge: "bg-purple-500/10 text-purple-800 border-purple-500/20 dark:text-purple-300 dark:border-purple-400/30", border: "border-l-purple-500" },
  fuchsia: { badge: "bg-fuchsia-500/10 text-fuchsia-800 border-fuchsia-500/20 dark:text-fuchsia-300 dark:border-fuchsia-400/30", border: "border-l-fuchsia-500" },
  pink: { badge: "bg-pink-500/10 text-pink-800 border-pink-500/20 dark:text-pink-300 dark:border-pink-400/30", border: "border-l-pink-500" },
  slate: { badge: "bg-slate-500/10 text-slate-800 border-slate-500/20 dark:text-slate-300 dark:border-slate-400/30", border: "border-l-slate-500" },
};

/** Categories no family lists: outlined, no fill. */
export const TAIL_SWATCH: Swatch = {
  badge: "bg-transparent text-gray-600 border-gray-300 dark:text-gray-300 dark:border-gray-500",
  border: "border-l-gray-300",
};

export type LabelColorFamily = {
  color: LabelColor;
  /** What the family means, for the people choosing colors. */
  name: string;
  /** Lower-case category names, as they read before the colon. */
  categories: string[];
};

export const LABEL_COLOR_FAMILIES: LabelColorFamily[] = [
  {
    color: "orange",
    name: "Education",
    categories: ["education", "higher education", "school aid"],
  },
  {
    color: "red",
    name: "Taxation",
    categories: [
      "taxation",
      "property tax",
      "income tax",
      "individual income tax",
      "corporate income tax",
      "sales tax",
      "use tax",
      "single business tax",
      "michigan business tax",
      "business tax",
    ],
  },
  {
    color: "yellow",
    name: "Energy",
    categories: ["energy", "public utilities"],
  },
  {
    color: "indigo",
    name: "Local government",
    categories: ["local government", "counties", "cities", "townships", "villages"],
  },
  {
    color: "slate",
    name: "State government",
    categories: ["state agencies (existing)", "state agencies (proposed)", "state"],
  },
  {
    color: "green",
    name: "Environment and natural resources",
    categories: [
      "environmental protection",
      "natural resources",
      "water",
      "land use",
      "drains",
      "recreation",
      "agriculture",
      "animals",
    ],
  },
  {
    color: "blue",
    name: "Health and human services",
    categories: [
      "health",
      "health facilities",
      "mental health",
      "children",
      "human services",
      "senior citizens",
      "family law",
      "disabilities",
    ],
  },
  {
    color: "pink",
    name: "Crime and the courts",
    categories: [
      "crimes",
      "criminal procedure",
      "law enforcement",
      "corrections",
      "weapons",
      "controlled substances",
      "crime victims",
      "juveniles",
      "courts",
      "civil procedure",
      "civil rights",
      "torts",
      "probate",
      "law",
    ],
  },
  {
    color: "purple",
    name: "Labor and occupations",
    categories: [
      "occupations",
      "health occupations",
      "labor",
      "employment security",
      "worker's compensation",
      "public employees and officers",
      "retirement",
    ],
  },
  {
    color: "lime",
    name: "Business and commerce",
    categories: [
      "insurance",
      "trade",
      "businesses",
      "economic development",
      "financial institutions",
      "consumer protection",
      "consumer credit",
      "communications",
      "construction",
      "liquor",
      "gaming",
    ],
  },
  {
    color: "cyan",
    name: "Transportation",
    categories: [
      "vehicles",
      "traffic control",
      "transportation",
      "highways",
      "aeronautics",
      "watercraft",
    ],
  },
  {
    color: "teal",
    name: "Elections and the legislature",
    categories: [
      "elections",
      "campaign finance",
      "legislature",
      "constitutional amendments",
      "congress",
      "administrative procedure",
    ],
  },
  {
    color: "fuchsia",
    name: "Appropriations",
    categories: ["appropriations", "state financing and management"],
  },
];

const FAMILY_BY_CATEGORY = new Map<string, LabelColorFamily>(
  LABEL_COLOR_FAMILIES.flatMap((family) =>
    family.categories.map((category): [string, LabelColorFamily] => [category, family])
  )
);

/** The text before the first colon, lower case: "Cities: ordinances" → "cities". */
export function labelCategory(label: string): string {
  return label
    .split(":")[0]
    .replace(/[‘’]/g, "'")
    .replace(/\s+/g, " ")
    .replace(/[,;.\s]+$/, "")
    .trim()
    .toLowerCase();
}

/** The family a label's category belongs to, or undefined for the long tail. */
export function labelColorFamily(label: string): LabelColorFamily | undefined {
  return FAMILY_BY_CATEGORY.get(labelCategory(label));
}

function swatchFor(label: string): Swatch {
  const family = labelColorFamily(label);
  return family ? SWATCHES[family.color] : TAIL_SWATCH;
}

export function labelBadgeClass(label: string): string {
  return swatchFor(label).badge;
}

export function labelBorderClass(label: string): string {
  return swatchFor(label).border;
}
