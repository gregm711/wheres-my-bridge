import type { Project, Status } from "./types";

export const STATUS_TEXT: Record<Status, { label: string; help: string }> = {
  on_track: { label: "On track", help: "Close to its original cost and date, or its own agency rates it Green" },
  slipping: { label: "Slipping", help: "Cost is up 5% or more, or it's at least 90 days late" },
  off_track: { label: "Off track", help: "Both over cost and late, or its own agency rates it Red" },
  gone_quiet: { label: "Gone quiet", help: "The published finish date has passed and the source hasn't marked it finished" },
  no_baseline: { label: "Can't tell", help: "Not enough has been published to judge both cost and timing" },
};
export const LEVEL_TEXT = { federal: "Federal", state: "State", local: "City and transit" } as const;

export function money(n: number | null): string {
  if (n === null) return "Not published";
  const abs = Math.abs(n);
  if (abs >= 999_500_000) return `$${(n / 1e9).toFixed(abs >= 99.95e9 ? 0 : 1)}B`;
  if (abs >= 1e6) return `$${Math.round(n / 1e6)}M`;
  if (abs >= 1e3) return `$${Math.round(n / 1e3)}K`;
  return `$${n}`;
}

export function monthYear(iso: string | null): string {
  if (!iso) return "Not published";
  return new Date(iso + "T00:00:00Z").toLocaleDateString("en-US", { month: "short", year: "numeric", timeZone: "UTC" });
}

export function duration(days: number): string {
  const months = Math.round(Math.abs(days) / 30.44);
  if (months < 1) return "less than a month";
  if (months < 24) return `${months} month${months === 1 ? "" : "s"}`;
  const years = Math.round(months / 6) / 2;
  return `${years} years`;
}

export function costLine(p: Project): string {
  const { original, current } = p.cost;
  if (current === null) return "Cost not published.";
  if (p.source === "fta-grants") return `Federal grant of ${money(current)}.`;
  if (original === null || p.costChangePct === null) return `Now ${money(current)}. No comparable original budget.`;
  if (p.costChangePct >= 1) return `Up ${Math.round(p.costChangePct)}%, from ${money(original)} to ${money(current)}.`;
  if (p.costChangePct <= -1) return `Down ${Math.round(-p.costChangePct)}%, from ${money(original)} to ${money(current)}.`;
  return `Holding at ${money(current)}.`;
}

export function dateLine(p: Project): string {
  const { current, actual } = p.schedule;
  const end = actual ?? current;
  if (!end) return "No finish date published.";
  const when = monthYear(end), permit = p.source === "permitting";
  if (p.flags.includes("date_passed")) return `${permit ? "Permits were" : "Was"} due ${when}. Not marked finished.`;
  const verb = permit ? (actual ? "Permits finished" : "Permits due") : actual ? "Finished" : "Due";
  if (p.delayDays !== null && p.delayDays > 30) return `${verb} ${when}, ${duration(p.delayDays)} late.`;
  if (p.delayDays !== null && p.delayDays < -30) return `${verb} ${when}, ${duration(p.delayDays)} early.`;
  return `${verb} ${when}.`;
}

export const signedPct = (n: number | null) => (n === null ? "No data" : `${Math.round(n) > 0 ? "+" : ""}${Math.round(n) || 0}%`);
export function typicalDelay(days: number | null): string {
  if (days === null) return "No data";
  return Math.abs(days) < 15 ? "None" : `${duration(days)}${days < 0 ? " early" : ""}`;
}
