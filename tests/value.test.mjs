import assert from "node:assert/strict";
import { test } from "node:test";
import { ols, powerFit } from "../lib/math.ts";
import { promise, rollup, verdict } from "../lib/promise.ts";
import { score, valueLeagues } from "../lib/value.ts";

const axis = { label: "", short: "", unit: "", fmt: String };
const cfg = { key: "x", source: "x", level: "state", mode: "standard", artBy: "state", yards: [], extra: [], xAxis: axis, yAxis: axis, x: (t) => t.metrics.c, y: (t) => t.metrics.r, spent: (t) => t.metrics.c, price: (t) => ({ actual: t.metrics.c, fair: 100 }) };
const src = (rows) => ({ key: "x", level: "state", year: "2024", sources: [], notes: [], teams: rows.map(([name, c, r]) => ({ name, metrics: { c, r }, sourceUrls: [] })) });

test("a whole group that overpays gets bad grades, even its best member", () => {
  const l = score(cfg, src([["A", 250, 1], ["B", 400, 1], ["C", 1000, 1]]));
  assert.deepEqual(l.teams.map((t) => [t.name, Math.round(t.cents), verdict(t.cents)]), [["A", 40, "bad"], ["B", 25, "bad"], ["C", 10, "bad"]]);
  assert.equal(l.reasonable, 0);
});
test("one thrifty member can't hide another's waste", () => {
  const l = score(cfg, src([["Thrifty", 50, 1], ["Wasteful", 200, 1]]));
  assert.equal(Math.round(l.teams[0].cents), 200);
  assert.equal(Math.round(l.cents), 60);
});
test("cheap but failing the condition limit is held down", () => {
  const l = score({ ...cfg, cap: (t) => (t.metrics.r > 5 ? { max: 69, why: "poor" } : null) }, src([["Cheap", 50, 20], ["Sound", 100, 2]]));
  assert.deepEqual(l.teams.map((t) => [t.name, Math.round(t.cents)]), [["Sound", 100], ["Cheap", 69]]);
});
test("missing data is left out by name, never guessed", () => assert.deepEqual(score(cfg, src([["A", 100, 1], ["Gone", null, 1]])).left, ["Gone"]));
test("a league with no fair standard gives no cents", () => {
  const l = score({ ...cfg, mode: "trend" }, src([["A", 10, 10], ["B", 100, 100], ["C", 1000, 1000]]));
  for (const t of l.teams) { assert.equal(t.cents, null); assert.ok(Math.abs(t.versusTrend - 1) < 1e-9); }
  assert.equal(l.cents, null);
});
test("the fits recover known curves", () => {
  const X = [[1, 0, 1], [1, 1, 3], [1, 2, 2], [1, 3, 5], [1, 4, 1]], b = ols(X, X.map((r) => 2 + 3 * r[1] - r[2]));
  [2, 3, -1].forEach((v, i) => assert.ok(Math.abs(b[i] - v) < 1e-9));
  assert.ok(Math.abs(powerFit([[1, 3], [4, 6], [9, 9]])(16) - 12) < 1e-9);
});

const P = (cost, schedule = {}, more = {}) => ({ asOf: "2026-01-01", flags: [], costChangePct: 1, cost: { original: null, current: null, ...cost }, schedule: { start: null, original: null, current: null, actual: null, ...schedule }, ...more });
test("a project within 10% of its promise scores 100, and double the cost scores 55", () => {
  assert.equal(promise(P({ original: 100, current: 110 }), "2026-01-01").cost, 100);
  assert.equal(Math.round(promise(P({ original: 100, current: 200 }), "2026-01-01").cost), 55);
});
test("a silent project past its date keeps getting later", () => {
  const p = P({}, { start: "2020-01-01", original: "2021-01-01", current: "2021-01-01" }, { flags: ["date_passed"], asOf: "2024-01-01" });
  assert.ok(promise(p, "2026-01-01").time < 30);
});
test("big projects count for more in the rollup", () => {
  const r = rollup([P({ original: 1e9, current: 2.2e9 }), P({ original: 1e6, current: 1e6 })], "2026-01-01");
  assert.ok(r.cost.value > 49 && r.cost.value < 51);
});

test("published leagues are complete, unique and cover every level", () => {
  assert.ok(valueLeagues.length >= 6);
  for (const l of valueLeagues) {
    assert.ok(l.teams.length >= 8, l.key);
    assert.equal(new Set(l.teams.map((t) => t.id)).size, l.teams.length, l.key);
    for (const t of l.teams) assert.ok(l.mode === "standard" ? t.cents > 0 && t.cents < 1000 : t.versusTrend > 0, `${l.key} ${t.name}`);
    if (l.basis === "law" || l.basis === "abroad") assert.ok(l.yards.length && l.yards.every((y) => y.sources.length), l.key);
  }
  assert.deepEqual([...new Set(valueLeagues.map((l) => l.level))].sort(), ["federal", "local", "state"]);
});
