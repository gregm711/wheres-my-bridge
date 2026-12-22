import { areas, budgetYear, returns, worth } from "@/lib/worth";

export const dynamic = "force-static";
/** Return per dollar studies, the federal budget by area, and the country series behind the charts. */
export const GET = () => Response.json({ generatedAt: worth.generatedAt, budgetYear, areas, returns, countries: worth.countries, indicators: worth.indicators });
