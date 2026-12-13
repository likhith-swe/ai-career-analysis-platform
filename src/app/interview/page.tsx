import type { Metadata } from "next";
import { InterviewWorkspace } from "@/components/InterviewWorkspace";
import { requirePageAuth } from "@/lib/auth";

export const metadata: Metadata = { title: "Mock Interview Room", description: "Create a persistent role-aware mock interview and grade every answer for structure, relevance and evidence." };
export const dynamic = "force-dynamic";

export default async function InterviewPage() {
  await requirePageAuth();
  return <InterviewWorkspace />;
}
