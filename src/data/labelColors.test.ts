import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { describe, it } from "node:test";
import {
  LABEL_COLOR_FAMILIES,
  SWATCHES,
  TAIL_SWATCH,
  labelBadgeClass,
  labelBorderClass,
  labelCategory,
  labelColorFamily,
} from "./labelColors.ts";

const tailwindColors = createRequire(import.meta.url)("tailwindcss/colors") as Record<
  string,
  Record<string, string>
>;

/** The bill in the PIP-1382 feedback screenshot (SB 441, 2025-2026). */
const MICHAELS_BILL = [
  "Environmental protection: sewage",
  "Drains: sewers",
  "Land use: other",
  "Environmental protection: funding",
  "Cities: ordinances",
  "Villages: ordinances",
  "Townships: ordinances",
  "Counties: ordinances",
];

/** The 20 categories on the most bills in production, most first. */
const TOP_CATEGORIES = [
  "State agencies (existing)",
  "Crimes",
  "Education",
  "Health",
  "Criminal procedure",
  "Occupations",
  "Insurance",
  "Appropriations",
  "Environmental protection",
  "Natural resources",
  "Property tax",
  "Vehicles",
  "Children",
  "Elections",
  "Labor",
  "Local government",
  "Law enforcement",
  "State",
  "Traffic control",
  "Trade",
];

describe("label category (PIP-1382)", () => {
  it("is the text before the first colon, in lower case", () => {
    assert.equal(labelCategory("Environmental protection: sewage"), "environmental protection");
    assert.equal(labelCategory("Cities: ordinances: fees"), "cities");
  });

  it("treats a label with no colon as its own category", () => {
    assert.equal(labelCategory("Crimes"), "crimes");
  });

  it("ignores a trailing colon, extra spaces and case", () => {
    assert.equal(labelCategory("Congress:"), "congress");
    assert.equal(labelCategory("  Public   utilities : rates "), "public utilities");
    assert.equal(labelCategory("EDUCATION: Schools"), "education");
  });

  it("reads a curly apostrophe as a straight one", () => {
    assert.equal(labelCategory("Worker’s compensation: benefits"), "worker's compensation");
    assert.equal(labelBadgeClass("Worker’s compensation"), labelBadgeClass("Worker's compensation"));
  });

  it("copes with an empty label", () => {
    assert.equal(labelCategory(""), "");
    assert.equal(labelCategory(":"), "");
    assert.ok(labelBadgeClass("").includes("bg-"));
  });
});

describe("label colors (PIP-1382)", () => {
  it("gives both Environmental protection labels on the screenshot bill one color", () => {
    assert.equal(
      labelBadgeClass("Environmental protection: sewage"),
      labelBadgeClass("Environmental protection: funding")
    );
  });

  it("gives the four ordinance labels on the screenshot bill one color", () => {
    const ordinances = MICHAELS_BILL.filter((label) => label.endsWith("ordinances"));
    assert.equal(ordinances.length, 4);
    assert.equal(new Set(ordinances.map(labelBadgeClass)).size, 1);
  });

  it("keeps different kinds of label on the screenshot bill apart", () => {
    const environment = labelBadgeClass("Environmental protection: sewage");
    const local = labelBadgeClass("Cities: ordinances");
    assert.notEqual(environment, local);
  });

  it("colors every label of a category the same, with or without a subcategory", () => {
    assert.equal(labelBadgeClass("Crimes"), labelBadgeClass("Crimes: assault"));
    assert.equal(labelBadgeClass("Occupations: licensing"), labelBadgeClass("occupations: other"));
    assert.equal(labelBorderClass("Congress:"), labelBorderClass("Congress"));
  });

  it("uses the colors Michael suggested", () => {
    assert.equal(labelBadgeClass("Education: schools"), SWATCHES.orange.badge);
    assert.equal(labelBadgeClass("Taxation: other"), SWATCHES.red.badge);
    assert.equal(labelBadgeClass("Energy: electric"), SWATCHES.yellow.badge);
  });

  it("colors every tax category red and every local-government body indigo", () => {
    for (const label of ["Property tax: exemptions", "Income tax: credits", "Sales tax: rate", "Use tax: rate"]) {
      assert.equal(labelBadgeClass(label), SWATCHES.red.badge, label);
    }
    for (const label of ["Local government: other", "Counties: ordinances", "Villages: other"]) {
      assert.equal(labelBadgeClass(label), SWATCHES.indigo.badge, label);
    }
  });

  it("gives each of the 20 most common categories a fixed color, not a grey", () => {
    for (const category of TOP_CATEGORIES) {
      assert.ok(labelColorFamily(category), `${category} has no family`);
      assert.notEqual(labelBadgeClass(category), TAIL_SWATCH.badge, category);
    }
  });

  it("spreads the 20 most common categories over at least 8 colors", () => {
    const colors = new Set(TOP_CATEGORIES.map((c) => labelColorFamily(c)?.color));
    assert.ok(colors.size >= 8, `only ${colors.size} colors`);
  });

  it("puts a category in one family only, written the way labelCategory reads it", () => {
    const seen = new Map<string, string>();
    for (const family of LABEL_COLOR_FAMILIES) {
      assert.ok(family.categories.length > 0, `${family.name} is empty`);
      for (const category of family.categories) {
        assert.equal(category, labelCategory(category), `${category} is not normalized`);
        assert.equal(seen.get(category), undefined, `${category} is in ${seen.get(category)} and ${family.name}`);
        seen.set(category, family.name);
      }
    }
  });

  it("gives each family its own color", () => {
    const colors = LABEL_COLOR_FAMILIES.map((f) => f.color);
    assert.equal(new Set(colors).size, colors.length);
    assert.deepEqual([...colors].sort(), Object.keys(SWATCHES).sort());
  });

  it("sends categories no family lists to the outlined grey pill", () => {
    for (const label of ["Libraries: other", "Aviation Week", "Communications, Local government, Records, State"]) {
      assert.equal(labelBadgeClass(label), TAIL_SWATCH.badge, label);
      assert.equal(labelBorderClass(label), TAIL_SWATCH.border, label);
    }
  });

  it("keeps State government's filled pill apart from the unfilled tail pill", () => {
    const state = labelBadgeClass("State agencies (existing)");
    assert.equal(state, SWATCHES.slate.badge);
    assert.match(state, /^bg-slate-500\/10 /);
    assert.match(TAIL_SWATCH.badge, /^bg-transparent /);
  });

  it("pairs every pill color with a left edge of the same color", () => {
    for (const { badge, border } of Object.values(SWATCHES)) {
      const name = badge.match(/^bg-([a-z]+)-500\/10/)?.[1];
      assert.ok(name, badge);
      assert.ok(border.startsWith(`border-l-${name}-`), `${badge} / ${border}`);
    }
  });
});

// WCAG relative luminance and contrast ratio.
const channel = (value: number) => {
  const v = value / 255;
  return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
};
const rgb = (hex: string): [number, number, number] => [
  parseInt(hex.slice(1, 3), 16),
  parseInt(hex.slice(3, 5), 16),
  parseInt(hex.slice(5, 7), 16),
];
const luminance = ([r, g, b]: [number, number, number]) =>
  0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
const over = (top: [number, number, number], alpha: number, base: [number, number, number]) =>
  top.map((c, i) => c * alpha + base[i] * (1 - alpha)) as [number, number, number];
const contrast = (a: [number, number, number], b: [number, number, number]) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};

// The pill sits on the white card, or on the card's hover tint
// (`hover:bg-muted/40`, muted = hsl(0 0% 91%) over white).
const WHITE: [number, number, number] = [255, 255, 255];
const MUTED: [number, number, number] = [232, 232, 232];
const BACKGROUNDS: Array<[string, [number, number, number]]> = [
  ["white", WHITE],
  ["card hover", over(MUTED, 0.4, WHITE)],
];
const WCAG_AA = 4.5;

describe("label pill contrast (PIP-1382)", () => {
  for (const [name, swatch] of [...Object.entries(SWATCHES), ["tail", TAIL_SWATCH] as const]) {
    it(`${name}: pill text is at least ${WCAG_AA}:1 on its background`, () => {
      // "bg-transparent" shows the card through the pill: no tint.
      const match = swatch.badge.match(
        /^bg-(?:([a-z]+)-(\d+)\/(\d+)|transparent) text-([a-z]+)-(\d+) /
      );
      assert.ok(match, swatch.badge);
      const [, bgName, bgShade, alpha, textName, textShade] = match;
      const text = rgb(tailwindColors[textName][textShade]);
      for (const [where, base] of BACKGROUNDS) {
        const background = bgName
          ? over(rgb(tailwindColors[bgName][bgShade]), Number(alpha) / 100, base)
          : base;
        const ratio = contrast(text, background);
        assert.ok(ratio >= WCAG_AA, `${swatch.badge} on ${where}: ${ratio.toFixed(2)}:1`);
      }
    });
  }
});
