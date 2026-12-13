"use client";

import { useCallback, useEffect, useRef, useState } from "react";

/** Owns the camera + microphone stream and a live mic level meter (0-100, dBFS). */
export function useCameraMic() {
  const [stream, setStream] = useState<MediaStream | null>(null);
  const [error, setError] = useState("");
  const [requesting, setRequesting] = useState(false);
  const [level, setLevel] = useState(0);
  const [dbfs, setDbfs] = useState<number | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const ctxRef = useRef<AudioContext | null>(null);
  const rafRef = useRef<number | null>(null);

  const stopMeter = useCallback(() => {
    if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    rafRef.current = null;
    if (ctxRef.current) void ctxRef.current.close().catch(() => undefined);
    ctxRef.current = null;
    setLevel(0);
    setDbfs(null);
  }, []);

  const startMeter = useCallback(
    (media: MediaStream) => {
      stopMeter();
      try {
        const Ctx = window.AudioContext;
        if (!Ctx || !media.getAudioTracks().length) return;
        const ctx = new Ctx();
        ctxRef.current = ctx;
        const analyser = ctx.createAnalyser();
        analyser.fftSize = 1024;
        ctx.createMediaStreamSource(media).connect(analyser);
        const buffer = new Float32Array(analyser.fftSize);
        let last = 0;
        const tick = (now: number) => {
          rafRef.current = requestAnimationFrame(tick);
          if (now - last < 90) return;
          last = now;
          analyser.getFloatTimeDomainData(buffer);
          let sum = 0;
          for (let i = 0; i < buffer.length; i += 1) sum += buffer[i] * buffer[i];
          const rms = Math.sqrt(sum / buffer.length);
          const db = rms > 0.0001 ? Math.round(20 * Math.log10(rms)) : -80;
          setDbfs(db);
          setLevel(Math.min(100, Math.max(0, Math.round(((db + 60) / 55) * 100))));
        };
        rafRef.current = requestAnimationFrame(tick);
      } catch {
        // The meter is diagnostic only; recording continues without it.
      }
    },
    [stopMeter],
  );

  const stop = useCallback(() => {
    stopMeter();
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    setStream(null);
  }, [stopMeter]);

  const start = useCallback(async () => {
    if (streamRef.current?.active) return streamRef.current;
    setError("");
    setRequesting(true);
    try {
      if (!navigator.mediaDevices?.getUserMedia) throw new Error("This browser does not support camera access (use HTTPS or localhost).");
      const media = await navigator.mediaDevices.getUserMedia({
        video: { width: { ideal: 640 }, height: { ideal: 360 }, frameRate: { ideal: 15, max: 24 } },
        audio: { echoCancellation: true, noiseSuppression: true },
      });
      streamRef.current = media;
      setStream(media);
      startMeter(media);
      return media;
    } catch (err) {
      setError(err instanceof Error ? err.message : "Camera or microphone permission was denied.");
      return null;
    } finally {
      setRequesting(false);
    }
  }, [startMeter]);

  useEffect(
    () => () => {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
      if (ctxRef.current) void ctxRef.current.close().catch(() => undefined);
      streamRef.current?.getTracks().forEach((track) => track.stop());
    },
    [],
  );

  return { stream, error, requesting, level, dbfs, start, stop };
}
