import assert from "node:assert/strict";
import test from "node:test";
import { areas, lines, returns, worth } from "../lib/worth.ts";

test("budget areas add up to Treasury's total", () => {
  for (const [y, total] of worth.budget.Total) {
    const sum = Object.entries(worth.budget).filter(([k]) => k !== "Total").reduce((s, [, p]) => s + (p.find((q) => q[0] === y)?.[1] ?? 0), 0);
    assert.ok(Math.abs(sum - total) < 1e6, `${y}: ${sum} vs ${total}`);
  }
  assert.ok(areas.every((a) => a.share > 0 && a.share < 40));
});
test("every return has a source, and a number unless it says why not", () => {
  for (const r of returns) {
    assert.match(r.sourceUrl, /^https:/, r.id);
    assert.equal(r.value === null, r.paysForItself || r.unclear, r.id);
    if (r.low !== null && r.high !== null && r.value !== null) assert.ok(r.low <= r.value && r.value <= r.high, r.id);
  }
});
test("the middle country leaves the US out and needs most countries", () => {
  const l = lines("healthGdp"), mid = l.series[0].points, us = new Map(l.total.points);
  assert.ok(mid.length > 10 && mid.every(([y, v]) => v < us.get(y)));
});
