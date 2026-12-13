"use client";

import { useEffect, useRef } from "react";

/** Mirrored live preview of the student's own camera (like the self-tile in a video call). */
export function SelfView({ stream }: { stream: MediaStream | null }) {
  const ref = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    const video = ref.current;
    if (!video) return;
    video.srcObject = stream;
    if (stream) void video.play().catch(() => undefined);
  }, [stream]);
  return <video ref={ref} playsInline muted autoPlay aria-label="Your camera preview" />;
}
