export type Status = "on_track" | "slipping" | "off_track" | "gone_quiet" | "no_baseline";
export type Level = "federal" | "state" | "local";
export type HistoryPoint = { date: string; cost?: number | null; completion?: string | null; rating?: string; note?: string | null };
export type Project = {
  id: string; source: string; level: Level; name: string; description: string | null;
  category: string | null; agency: string | null; sponsor: string | null; state: string | null; location: string | null;
  contractors: { name: string; role: string }[];
  cost: { original: number | null; current: number | null; spent: number | null; federal: number | null; basis: string | null };
  schedule: { start: string | null; original: string | null; current: string | null; actual: string | null; basis: string | null };
  stage: string | null; stageLabel: string | null; rating: string | null;
  history: HistoryPoint[]; notes: string[]; sourceUrl: string; asOf: string;
  costChangePct: number | null; delayDays: number | null; spentPct: number | null;
  flags: string[]; status: Status;
  disclosure: { originalBudget: boolean; currentCost: boolean; contractors: boolean; deadline: boolean; progress: boolean; score: number };
};
