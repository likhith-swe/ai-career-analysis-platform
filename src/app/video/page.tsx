import type { Metadata } from "next";
import { VideoWorkspace } from "@/components/VideoWorkspace";
export const metadata: Metadata = { title: "Video Analysis Lab", description: "Upload or record an interview answer for measured media signals, transcript rubric analysis and optional full-video Gemini review." };
export default function VideoPage() { return <VideoWorkspace />; }
