/**
 * What MCPP's position, priority, Watching and "Out of scope" values mean
 * (PIP-1327). The one source for the Bill Tracker helpers, the expert
 * response page and the Assign an Expert email, so a wording change is a
 * one-line edit here. Copy is Cami Pendell's (MCPP Government Affairs) as
 * written on PIP-1327.
 *
 * No imports: the Deno edge runtime loads this file in place and the SPA
 * imports it by relative path.
 */

export interface BillDefinition<Value extends string = string> {
  value: Value;
  /** Matches the label on the control the definition explains. */
  term: string;
  definition: string;
}

export const POSITION_DEFINITIONS: readonly BillDefinition<
  "support" | "oppose" | "neutral" | "no_position"
>[] = [
  { value: "support", term: "Support", definition: "MCPP backs the bill." },
  {
    value: "oppose",
    term: "Oppose",
    definition:
      "MCPP is against the bill. This includes quiet opposition, where MCPP tells the sponsor or committee directly without filing a card.",
  },
  {
    value: "neutral",
    term: "Neutral",
    definition:
      "MCPP engaged with the bill and deliberately chose not to support or oppose it. This is a real position, often held as a negotiating asset.",
  },
  {
    value: "no_position",
    term: "No position",
    definition:
      "MCPP has not engaged with the bill and is taking no stance. Set it on purpose so it reads as a decision, not a blank.",
  },
];

/** Where Watching lives, for keys that list it beside the positions. */
export const WATCHING_CONTEXT = "the eye toggle on Bill Detail, separate from Position";

export const WATCHING_DEFINITION: BillDefinition<"watching"> = {
  value: "watching",
  term: "Watching",
  definition:
    "the bill has MCPP's interest, but MCPP does not plan to engage. Use it with Position left unset until MCPP decides.",
};

/** One-line form for native tooltips (the eye toggle, the Watch chip). */
export const WATCHING_TOOLTIP = `${WATCHING_DEFINITION.term}: ${WATCHING_DEFINITION.definition}`;

export const PRIORITY_DEFINITIONS_NOTE =
  "How hard MCPP will push, not how important the bill is.";

export const PRIORITY_DEFINITIONS: readonly BillDefinition<
  "high" | "medium" | "low" | "unimportant"
>[] = [
  { value: "high", term: "High", definition: "MCPP intends to testify." },
  { value: "medium", term: "Medium", definition: "MCPP will file a position card." },
  {
    value: "low",
    term: "Low",
    definition: "MCPP will drop a card if staff can make the committee hearing.",
  },
  {
    // Placeholder until Cami's wording is posted on PIP-1352.
    value: "unimportant",
    term: "Unimportant",
    definition: "Unimportant",
  },
];

/** Bills floored by the relevance topic gate (PIP-1086). */
export const OUT_OF_SCOPE_DEFINITION: BillDefinition<"out_of_scope"> = {
  value: "out_of_scope",
  term: "Out of scope",
  definition:
    "every topic on this bill is on Mackinac's always-exclude list (abortion, firearms, gambling, military, Native Americans, religion). The bill stays in the feed but is ranked at the bottom. It is not a relevance judgment.",
};
