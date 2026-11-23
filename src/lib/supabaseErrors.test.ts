import assert from "node:assert/strict";
import test from "node:test";
import { FunctionsHttpError } from "@supabase/functions-js";

import {
  edgeFunctionErrorMessage,
  isMissingSponsorLegislator,
  isMissingTable,
  isRowNotFound,
  noteSponsorLegislatorMissing,
  sponsorLegislatorAvailable,
} from "./supabaseErrors.ts";

const CLIENT_MESSAGE = "Edge Function returned a non-2xx status code";

function jsonResponse(body: unknown, status: number) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

test("knows a lookup that can never find its row", () => {
  assert.equal(isRowNotFound({ code: "PGRST116" }), true); // .single() matched nothing
  assert.equal(isRowNotFound({ code: "22P02" }), true); // not a valid uuid
  // These can pass on a retry, or are a different problem.
  assert.equal(isRowNotFound({ code: "57014" }), false);
  assert.equal(isRowNotFound({ code: "PGRST200" }), false);
  assert.equal(isRowNotFound(null), false);
});

test("reads the function's own message from a non-2xx response", async () => {
  const error = new FunctionsHttpError(
    jsonResponse({ error: "Jane Doe is already flagged on this bill.", code: "already_flagged" }, 409)
  );
  assert.equal(
    await edgeFunctionErrorMessage(error, "fallback"),
    "Jane Doe is already flagged on this bill."
  );
});

test("falls back to the client message when the body is not JSON", async () => {
  const error = new FunctionsHttpError(new Response("<html>Bad gateway</html>", { status: 502 }));
  assert.equal(await edgeFunctionErrorMessage(error, "fallback"), CLIENT_MESSAGE);
});

test("falls back when the body has no error string", async () => {
  const error = new FunctionsHttpError(jsonResponse({ error: "  " }, 400));
  assert.equal(await edgeFunctionErrorMessage(error, "fallback"), CLIENT_MESSAGE);
});

test("uses the fallback when there is no message at all", async () => {
  assert.equal(await edgeFunctionErrorMessage(null, "fallback"), "fallback");
  assert.equal(await edgeFunctionErrorMessage(new Error(""), "fallback"), "fallback");
});

test("can read the same response twice", async () => {
  const error = new FunctionsHttpError(jsonResponse({ error: "Nope" }, 400));
  await edgeFunctionErrorMessage(error, "fallback");
  assert.equal(await edgeFunctionErrorMessage(error, "fallback"), "Nope");
});

test("isMissingTable matches only a missing table", () => {
  assert.equal(isMissingTable({ code: "PGRST205" }), true);
  assert.equal(isMissingTable({ code: "42P01" }), true);
  assert.equal(isMissingTable({ code: "PGRST200" }), false);
  assert.equal(isMissingTable({ code: "42501" }), false);
  assert.equal(isMissingTable({}), false);
});

test("isMissingSponsorLegislator matches only the missing roster embed (PIP-1560)", () => {
  const missing = {
    code: "PGRST200",
    message:
      "Could not find a relationship between 'bills' and 'sponsor_legislator' in the schema cache",
  };
  assert.equal(isMissingSponsorLegislator(missing), true);
  assert.equal(isMissingSponsorLegislator({ ...missing, code: "42501" }), false);
  assert.equal(
    isMissingSponsorLegislator({
      code: "PGRST200",
      message: "Could not find a relationship between 'bills' and 'bill_expert_flags'",
    }),
    false
  );
  assert.equal(isMissingSponsorLegislator(null), false);
});

test("the roster embed is skipped for five minutes after a miss, then tried again", () => {
  const t = 1_000_000_000_000;
  assert.equal(sponsorLegislatorAvailable(t), true);
  noteSponsorLegislatorMissing(t);
  assert.equal(sponsorLegislatorAvailable(t + 60_000), false);
  assert.equal(sponsorLegislatorAvailable(t + 5 * 60_000 + 1), true);
});
