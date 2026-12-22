import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { filterProjects, parseQuery, toCsv } from "../lib/query.ts";

const { projects } = JSON.parse(readFileSync(new URL("../data/projects.json", import.meta.url)));
const parse = (s) => parseQuery(new URLSearchParams(s));

test("rejects unknown values instead of ignoring them", () => {
  assert.equal(parse("status=bad&limit=9999&state=New+York").errors.length, 3);
  assert.deepEqual(parse("status=late").errors.length, 1);
  assert.deepEqual(parse("").errors, []);
});
test("filters combine and sort puts missing values last", () => {
  const found = filterProjects(projects, parse("state=ny&status=off_track&sort=cost_change").query);
  assert.ok(found.length > 5 && found.every((p) => p.state === "NY" && p.status === "off_track"));
  const all = filterProjects(projects, parse("sort=delay").query);
  assert.equal(all.length, projects.length);
  assert.ok(all[0].delayDays > 0 && all.at(-1).delayDays === null);
});
test("search covers contractor names", () => {
  assert.ok(filterProjects(projects, parse("q=kokosing").query).length > 0);
});
test("csv quotes commas and defuses formulas but keeps negative numbers", () => {
  const p = { ...projects[0], name: '=HYPERLINK("x"),y', costChangePct: -4.5 };
  const row = toCsv([p]).split("\r\n")[1];
  assert.ok(row.includes(`"'=HYPERLINK(""x""),y"`) && row.includes(",-4.5,"));
});
test("published data is sane", () => {
  assert.equal(new Set(projects.map((p) => p.id)).size, projects.length);
  for (const p of projects) {
    assert.ok(p.name && p.name !== "TBD", p.id);
    assert.match(p.sourceUrl, /^https:\/\//, p.id);
    assert.match(p.id, /^[a-z0-9-]+$/);
    assert.ok(p.state === null || /^[A-Z]{2}$/.test(p.state), p.id);
    assert.ok((p.cost.current ?? 1) > 0, p.id);
    for (const d of [p.schedule.start, p.schedule.original, p.schedule.current, p.schedule.actual])
      assert.ok(d === null || /^(19|20)\d\d-\d\d-\d\d$/.test(d), `${p.id} ${d}`);
    if (p.cost.basis === null || p.schedule.basis === null) assert.ok(p.source === "fta-pipeline", `${p.id} has no basis`);
    const text = [p.name, p.description, ...p.notes].join(" ");
    assert.doesNotMatch(text, /[\w.]+@[\w.]+\.(gov|com|org|mil)|\(?\d{3}\)?[-. ]\d{3}[-. ]\d{4}\b/, `${p.id} has contact details`);
  }
});

test("standings count checks correctly and hold back small samples", async () => {
  const { LEAGUES, standings, teamStats } = await import("../lib/standings.ts");
  const p = (costChangePct, delayDays, flags, original = 100) => ({ schedule: { start: null, original: null, current: null, actual: null }, asOf: "2026-01-01", costChangePct, delayDays, flags, cost: { original, current: original * (1 + (costChangePct ?? 0) / 100) } });
  const t = teamStats("X", [p(50, 0, ["cost_up"]), p(0, 400, ["late"], 300), p(0, 0, ["date_passed"]), p(null, 10, [])]);
  assert.deepEqual([t.budget, t.time], [{ hit: 2, of: 3 }, { hit: 2, of: 4 }]);
  assert.equal(Math.round(t.hitRate), 57);
  assert.equal(Math.round(t.costGrowthPct), 10); // weighted by size, not an average of percentages
  assert.equal(t.medianDelayDays, 5);
  assert.equal(t.ranked, false);
  for (const l of LEAGUES) {
    const { teams, average } = standings(projects, l);
    assert.ok(teams.filter((x) => x.ranked).length >= 4, l.key);
    assert.equal(teams.reduce((s, x) => s + x.projects, 0), average.projects);
    assert.equal(new Set(teams.map((x) => x.slug)).size, teams.length);
  }
});
