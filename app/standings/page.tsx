import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { LEAGUES } from "@/lib/standings";

export const metadata: Metadata = { title: "Standings" };
export default function Page() { redirect(`/standings/${LEAGUES[0].key}`); }
