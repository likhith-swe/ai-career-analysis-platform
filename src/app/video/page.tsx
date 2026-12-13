import type { Metadata } from "next";
import { MockInterviewApp } from "@/components/analyzer/MockInterviewApp";
import { requirePageAuth } from "@/lib/auth";

export const metadata: Metadata = {
  title: "Video Analysis Lab",
  description: "Live AI mock interview room with voice synthesis, speech recognition captions, local signal measurement, and Gemini full-video review.",
};
export const dynamic = "force-dynamic";

export default async function VideoPage() {
  await requirePageAuth();
  return <MockInterviewApp />;
}
