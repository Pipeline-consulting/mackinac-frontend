import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  POSITION_DEFINITIONS,
  PRIORITY_DEFINITIONS,
} from "../../supabase/functions/_shared/billDefinitions.ts";
import { POSITION_OPTIONS, PRIORITY_OPTIONS } from "./bills.ts";

describe("bill definitions (PIP-1327)", () => {
  it("defines every position once, under the label its control shows", () => {
    assert.deepEqual(
      POSITION_DEFINITIONS.map(({ value, term }) => ({ value, label: term })),
      POSITION_OPTIONS
    );
  });

  it("defines every priority once, under the label its control shows", () => {
    assert.deepEqual(
      PRIORITY_DEFINITIONS.map(({ value, term }) => ({ value, label: term })),
      PRIORITY_OPTIONS
    );
  });
});
