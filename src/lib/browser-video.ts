import type { VideoMetrics } from "./types";

function wait(eventTarget: HTMLVideoElement, event: string, timeout = 15_000) {
  return new Promise<void>((resolve, reject) => {
    const timer = window.setTimeout(() => { cleanup(); reject(new Error(`Video ${event} timed out.`)); }, timeout);
    const done = () => { cleanup(); resolve(); };
    const failed = () => { cleanup(); reject(new Error("The browser could not decode this video. Try MP4/H.264 or WebM.")); };
    const cleanup = () => { window.clearTimeout(timer); eventTarget.removeEventListener(event, done); eventTarget.removeEventListener("error", failed); };
    eventTarget.addEventListener(event, done, { once: true });
    eventTarget.addEventListener("error", failed, { once: true });
  });
}

function rms(channel: Float32Array, start: number, end: number) {
  let sum = 0;
  for (let index = start; index < end; index += 1) sum += channel[index] * channel[index];
  return Math.sqrt(sum / Math.max(1, end - start));
}

async function resolveWebmDuration(video: HTMLVideoElement) {
  if (Number.isFinite(video.duration) && video.duration > 0) return video.duration;
  await new Promise<void>((resolve) => {
    const finish = () => {
      video.removeEventListener("durationchange", finish);
      video.removeEventListener("timeupdate", finish);
      resolve();
    };
    video.addEventListener("durationchange", finish, { once: true });
    video.addEventListener("timeupdate", finish, { once: true });
    try {
      video.currentTime = 1e10;
    } catch {
      finish();
    }
    window.setTimeout(finish, 1800);
  });
  const detected = Number.isFinite(video.duration) && video.duration > 0 ? video.duration : null;
  try {
    video.currentTime = 0;
    await wait(video, "seeked", 2000).catch(() => undefined);
  } catch {
    // Ignore reset errors on streaming WebM containers.
  }
  return detected;
}

async function measureAudio(
  file: File,
): Promise<Pick<VideoMetrics, "audioAvailable" | "averageDbfs" | "activeAudioRatio" | "pauseCount" | "longestPauseSeconds"> & { decodedDuration: number | null }> {
  let context: AudioContext | null = null;
  try {
    context = new AudioContext();
    const buffer = await file.arrayBuffer();
    const decoded = await context.decodeAudioData(buffer.slice(0));
    const channel = decoded.getChannelData(0);
    const windowSize = Math.max(1, Math.floor(decoded.sampleRate * .05));
    const windowCount = Math.ceil(channel.length / windowSize);
    const levels = new Float32Array(windowCount);
    let sum = 0;
    for (let index = 0; index < windowCount; index += 1) {
      const value = rms(channel, index * windowSize, Math.min(channel.length, (index + 1) * windowSize));
      levels[index] = value; sum += value;
    }
    const sorted = Array.from(levels).sort((a, b) => a - b);
    const noiseFloor = sorted[Math.floor(sorted.length * .2)] ?? 0;
    const threshold = Math.max(.004, noiseFloor * 2.2);
    const active = levels.filter((level) => level >= threshold).length;
    let pauseCount = 0; let longestPauseSeconds = 0; let currentPause = 0;
    for (const level of levels) {
      if (level < threshold) currentPause += .05;
      else { if (currentPause >= .7) { pauseCount += 1; longestPauseSeconds = Math.max(longestPauseSeconds, currentPause); } currentPause = 0; }
    }
    if (currentPause >= .7) { pauseCount += 1; longestPauseSeconds = Math.max(longestPauseSeconds, currentPause); }
    const average = sum / Math.max(1, levels.length);
    return {
      audioAvailable: true,
      averageDbfs: average > 0 ? Math.round(20 * Math.log10(average) * 10) / 10 : -100,
      activeAudioRatio: Math.round(active / Math.max(1, levels.length) * 1000) / 1000,
      pauseCount,
      longestPauseSeconds: Math.round(longestPauseSeconds * 10) / 10,
      decodedDuration: Number.isFinite(decoded.duration) && decoded.duration > 0 ? decoded.duration : null,
    };
  } catch {
    return { audioAvailable: false, averageDbfs: null, activeAudioRatio: null, pauseCount: null, longestPauseSeconds: null, decodedDuration: null };
  } finally {
    if (context) await context.close().catch(() => undefined);
  }
}

export async function measureVideo(
  file: File,
  onProgress: (label: string, ratio: number) => void,
  fallbackDurationSeconds?: number,
): Promise<VideoMetrics> {
  onProgress("Reading media metadata", .03);
  const url = URL.createObjectURL(file);
  const video = document.createElement("video");
  video.preload = "auto"; video.muted = true; video.playsInline = true; video.src = url;
  try {
    await wait(video, "loadedmetadata");
    const audioPromise = measureAudio(file);
    const probedDuration = await resolveWebmDuration(video);
    const audio = await audioPromise;
    const durationSeconds =
      probedDuration ??
      audio.decodedDuration ??
      (fallbackDurationSeconds && fallbackDurationSeconds > 0 ? fallbackDurationSeconds : null);
    if (!durationSeconds || !Number.isFinite(durationSeconds) || durationSeconds <= 0) {
      throw new Error("The video has no readable duration.");
    }
    const width = video.videoWidth; const height = video.videoHeight;
    const sampleCount = Math.max(2, Math.min(60, Math.ceil(durationSeconds)));
    const canvas = document.createElement("canvas"); canvas.width = 64; canvas.height = 36;
    const context = canvas.getContext("2d", { willReadFrequently: true });
    if (!context) throw new Error("Canvas frame sampling is unavailable in this browser.");
    const luminances: number[] = []; const changes: number[] = [];
    let previous: Uint8ClampedArray | null = null;
    for (let index = 0; index < sampleCount; index += 1) {
      const time = Math.min(durationSeconds - .05, (index + .5) / sampleCount * durationSeconds);
      try {
        video.currentTime = Math.max(0, time);
        await wait(video, "seeked", 2500);
      } catch {
        // Fallback: sample current decoded frame if container lacks a seek index (common in recorded WebM).
      }
      context.drawImage(video, 0, 0, 64, 36);
      const pixels = context.getImageData(0, 0, 64, 36).data;
      let luminance = 0; let difference = 0;
      for (let pixel = 0; pixel < pixels.length; pixel += 4) {
        const value = pixels[pixel] * .2126 + pixels[pixel + 1] * .7152 + pixels[pixel + 2] * .0722;
        luminance += value;
        if (previous) difference += Math.abs(value - previous[pixel / 4]);
      }
      const count = pixels.length / 4;
      luminances.push(luminance / count);
      if (previous) changes.push(difference / count / 255);
      const grey = new Uint8ClampedArray(count);
      for (let pixel = 0; pixel < count; pixel += 1) grey[pixel] = pixels[pixel * 4] * .2126 + pixels[pixel * 4 + 1] * .7152 + pixels[pixel * 4 + 2] * .0722;
      previous = grey;
      onProgress(`Sampling frames across the full timeline (${index + 1}/${sampleCount})`, .08 + (index + 1) / sampleCount * .67);
    }
    onProgress("Decoding audio and measuring low-energy intervals", .8);
    const mean = luminances.reduce((sum, value) => sum + value, 0) / Math.max(1, luminances.length);
    const variance = luminances.reduce((sum, value) => sum + (value - mean) ** 2, 0) / Math.max(1, luminances.length);
    onProgress("Local signal measurement complete", .9);
    return {
      durationSeconds,
      width,
      height,
      fileBytes: file.size,
      audioAvailable: audio.audioAvailable,
      averageDbfs: audio.averageDbfs,
      activeAudioRatio: audio.activeAudioRatio,
      pauseCount: audio.pauseCount,
      longestPauseSeconds: audio.longestPauseSeconds,
      averageLuminance: Math.round(mean * 10) / 10,
      luminanceVariation: Math.round(Math.sqrt(variance) * 10) / 10,
      visualChangeRatio: changes.length ? Math.round(changes.reduce((sum, value) => sum + value, 0) / changes.length * 1000) / 1000 : null,
      sampledFrames: sampleCount,
      transcriptWords: null, wordsPerMinute: null, fillerPerHundredWords: null,
    };
  } finally {
    video.removeAttribute("src"); video.load(); URL.revokeObjectURL(url);
  }
}
