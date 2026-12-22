import data from "@/data/public-private.json";
export const dynamic = "force-static";
export const GET = () => Response.json(data);
