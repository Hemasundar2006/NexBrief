import test from "node:test";
import assert from "node:assert/strict";
import { preventQueryOperatorInjection } from "../middleware/security.js";

function response() {
  return {
    statusCode: 200,
    body: null,
    status(code) { this.statusCode = code; return this; },
    json(body) { this.body = body; return this; },
  };
}

test("ordinary apostrophes remain valid input data", () => {
  const req = { body: { company: "O'Reilly Media" }, query: { search: "designer's portfolio" } };
  const res = response();
  let continued = false;
  preventQueryOperatorInjection(req, res, () => { continued = true; });
  assert.equal(continued, true);
  assert.equal(res.statusCode, 200);
});

test("Mongo operator keys are rejected in nested request input", () => {
  const req = { body: { email: { $ne: null } }, query: {} };
  const res = response();
  let continued = false;
  preventQueryOperatorInjection(req, res, () => { continued = true; });
  assert.equal(continued, false);
  assert.equal(res.statusCode, 400);
  assert.equal(res.body.error.code, "UNSAFE_QUERY_KEY");
});

test("Mongo dotted-path keys are rejected in request input", () => {
  const req = { body: { customFields: { "profile.email": "attacker@example.com" } }, query: {} };
  const res = response();
  let continued = false;
  preventQueryOperatorInjection(req, res, () => { continued = true; });
  assert.equal(continued, false);
  assert.equal(res.statusCode, 400);
});
