import raw from "../data/projects.json";
import type { Project } from "./types";

const data = raw as unknown as {
  generatedAt: string;
  sources: Record<string, { count: number; fetchedAt: string }>;
  projects: Project[];
};
export const generatedAt = data.generatedAt;
export const sourceMeta = data.sources;
export const projects = data.projects;
const byId = new Map(projects.map((p) => [p.id, p]));
export const getProject = (id: string) => byId.get(id);
/** List responses leave history out to stay small. */
export const summary = ({ history: _history, ...rest }: Project) => rest;
