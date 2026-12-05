import test from "node:test";
import assert from "node:assert/strict";
import { matchesDiscoveryQuery } from "../services/discoveryService.js";

test("discovery keeps results matching both service and city", () => {
  const query = { category: "dental clinic", city: "Hyderabad" };
  assert.equal(matchesDiscoveryQuery({ title: "Apollo Dental Hyderabad", url: "https://apollodental.in/hyderabad" }, query), true);
  assert.equal(matchesDiscoveryQuery({ title: "Fitness centre Hyderabad" }, query), false);
  assert.equal(matchesDiscoveryQuery({ title: "Apollo Dental Mumbai" }, query), false);
});

test("discovery accepts common category and city variants", () => {
  assert.equal(matchesDiscoveryQuery({ title: "Best dentists in Bengaluru" }, { category: "dental clinic", city: "Bangalore" }), true);
  assert.equal(matchesDiscoveryQuery({ title: "Fitness studio in Bangalore" }, { category: "gym", city: "Bengaluru" }), true);
});
