import { valueLeagues } from "@/lib/value";
import { LEAGUES } from "@/lib/standings";
import { LEVELS, SORTS, STATUSES } from "@/lib/query";

const param = (name: string, schema: object, description: string) => ({ name, in: "query", required: false, schema, description });

export function GET() {
  return Response.json({
    openapi: "3.1.0",
    info: { title: "Where's My Bridge API", version: "1.0.0", description: "Budgets, deadlines, contractors and progress for public projects. No key needed." },
    paths: {
      "/api/v1/projects": { get: { summary: "Search projects", parameters: [
        param("q", { type: "string" }, "Words to find in the name, place, agency or contractor"),
        param("status", { enum: STATUSES }, "Headline status"), param("level", { enum: LEVELS }, "Who runs the project"),
        param("state", { type: "string", pattern: "^[A-Z]{2}$" }, "Two-letter state code"), param("source", { type: "string" }, "Source key"), param("agency", { type: "string" }, "Exact agency name"),
        param("sort", { enum: SORTS, default: "cost" }, "Largest first, except name"),
        param("limit", { type: "integer", minimum: 1, maximum: 500, default: 50 }, "Page size"),
        param("offset", { type: "integer", minimum: 0, default: 0 }, "Rows to skip"),
        param("format", { enum: ["json", "csv"], default: "json" }, "CSV returns every match unless limit is set"),
      ], responses: { 200: { description: "Matching projects, without history" }, 400: { description: "Invalid parameter" } } } },
      "/api/v1/projects/{id}": { get: { summary: "One project with its full history",
        parameters: [{ name: "id", in: "path", required: true, schema: { type: "string" } }],
        responses: { 200: { description: "The project" }, 404: { description: "Not found" } } } },
      "/api/v1/value": { get: { summary: "What governments spend and what they get for it, within groups doing the same job", parameters: [param("league", { enum: valueLeagues.map((l) => l.key) }, "One group only")], responses: { 200: { description: "Ranked governments with every underlying number" }, 400: { description: "Unknown group" } } } },
      "/api/v1/standings": { get: { summary: "Budgets and deadlines kept, by agency or state, within leagues measured the same way", parameters: [param("league", { enum: LEAGUES.map((l) => l.key) }, "One league only")], responses: { 200: { description: "Ranked teams and the league average" }, 400: { description: "Unknown league" } } } },
      "/api/v1/worth": { get: { summary: "Return per dollar studies, the federal budget by area, and spending and results in other rich countries", responses: { 200: { description: "Everything behind the Worth it page" } } } },
      "/api/v1/public-private": { get: { summary: "The same job done by government and by companies", responses: { 200: { description: "Comparisons with sources" } } } },
      "/api/v1/stats": { get: { summary: "Counts by status, level, state and source", responses: { 200: { description: "Counts" } } } },
    },
  });
}
