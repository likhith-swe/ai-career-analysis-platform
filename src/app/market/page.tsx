import type { Metadata } from "next";
import { MarketWorkspace } from "@/components/MarketWorkspace";
import { requirePageAuth } from "@/lib/auth";

export const metadata: Metadata = { title: "Live Role Market", description: "Rank real Unstop jobs and internships against your skills, then inspect evidence-based learning links." };
export const dynamic = "force-dynamic";

export default async function MarketPage() {
  await requirePageAuth();
  return <MarketWorkspace />;
}
