import type { Metadata } from "next";
import { CheckerWorkspace } from "@/components/CheckerWorkspace";

export const metadata: Metadata = { title: "ATS Checker", description: "Upload a resume, compare a real posting and inspect every point of the 100-point evidence rubric." };

export default function CheckerPage() { return <CheckerWorkspace />; }
