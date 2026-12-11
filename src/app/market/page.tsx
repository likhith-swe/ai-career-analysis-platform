import type { Metadata } from "next";
import { MarketWorkspace } from "@/components/MarketWorkspace";
export const metadata: Metadata = { title: "Live Role Market", description: "Rank real Unstop jobs and internships against your skills, then inspect evidence-based learning links." };
export default function MarketPage() { return <MarketWorkspace />; }
