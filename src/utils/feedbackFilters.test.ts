import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import { countForStatus, filterByStatus, isKudos } from "./feedbackFilters.ts";
import { IDEA_TYPES, ideaType, kudosAreaLabel, KUDOS_AREAS, type IdeaType } from "../constants/ideaType.ts";

const MIGRATION = readFileSync(
  new URL("../../supabase/migrations/20261109220000_feedback_kudos.sql", import.meta.url),
  "utf8"
);

/** The quoted values inside the CHECK that follows `constraint` in the migration. */
function checkValues(constraint: string): string[] {
  const at = MIGRATION.indexOf(`ADD CONSTRAINT ${constraint}`);
  assert.ok(at >= 0, `${constraint} not found in the migration`);
  const check = MIGRATION.slice(at, MIGRATION.indexOf(";", at));
  return [...check.matchAll(/'([a-z_]+)'/g)].map((m) => m[1]);
}

const items: { id: string; type: IdeaType; status: "new" | "completed" }[] = [
  { id: "1", type: "idea", status: "new" },
  { id: "2", type: "bug", status: "completed" },
  { id: "3", type: "kudos", status: "new" },
  { id: "4", type: "kudos", status: "new" },
];

describe("feedback status filters (PIP-394)", () => {
  it("shows everything with no status filter", () => {
    assert.deepEqual(filterByStatus(items, null).map((i) => i.id), ["1", "2", "3", "4"]);
    assert.equal(countForStatus(items, null), 4);
  });

  it("leaves kudos out of a status filter and its count", () => {
    assert.deepEqual(filterByStatus(items, "new").map((i) => i.id), ["1"]);
    assert.equal(countForStatus(items, "new"), 1);
    assert.equal(countForStatus(items, "completed"), 1);
  });

  it("knows a kudos by its type", () => {
    assert.equal(isKudos({ type: "kudos" }), true);
    assert.equal(isKudos({ type: "idea" }), false);
    assert.equal(isKudos({ type: "bug" }), false);
  });
});

describe("idea types and kudos areas (PIP-394)", () => {
  it("reads a stored type, treating anything unknown as an idea", () => {
    assert.equal(ideaType("bug"), "bug");
    assert.equal(ideaType("kudos"), "kudos");
    assert.equal(ideaType(undefined), "idea");
    assert.equal(ideaType("praise"), "idea");
  });

  it("labels a stored area, and nothing for none or an unknown one", () => {
    assert.equal(kudosAreaLabel("ai_answers"), "AI answers");
    assert.equal(kudosAreaLabel(null), null);
    assert.equal(kudosAreaLabel("chat"), null);
  });

  it("offers exactly the types and areas the migration allows", () => {
    assert.deepEqual([...IDEA_TYPES].sort(), checkValues("ideas_type_check").sort());
    assert.deepEqual(KUDOS_AREAS.map((a) => a.value).sort(), checkValues("ideas_area_check").sort());
  });
});
