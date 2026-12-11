import type { Metadata } from "next";
import { InterviewWorkspace } from "@/components/InterviewWorkspace";
export const metadata: Metadata = { title: "Mock Interview Room", description: "Create a persistent role-aware mock interview and grade every answer for structure, relevance and evidence." };
export default function InterviewPage() { return <InterviewWorkspace />; }
