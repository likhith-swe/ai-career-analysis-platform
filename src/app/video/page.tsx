import type { Metadata } from "next";
import { VideoWorkspace } from "@/components/VideoWorkspace";
import { requirePageAuth } from "@/lib/auth";

export const metadata: Metadata = { title: "Video Analysis Lab", description: "Upload or record an interview answer for measured media signals, transcript rubric analysis and optional full-video Gemini review." };
export const dynamic = "force-dynamic";

export default async function VideoPage() {
  await requirePageAuth();
  return <VideoWorkspace />;
}
