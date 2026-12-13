import type { Metadata } from "next";
import { CheckerWorkspace } from "@/components/CheckerWorkspace";
import { requirePageAuth } from "@/lib/auth";

export const metadata: Metadata = { title: "ATS Checker", description: "Upload a resume, compare a real posting and inspect every point of the 100-point evidence rubric." };
export const dynamic = "force-dynamic";

export default async function CheckerPage() {
  await requirePageAuth();
  return <CheckerWorkspace />;
}
