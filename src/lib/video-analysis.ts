import { extractSkills, resourcesFor } from "./skills";
import type { VideoMetrics, VideoReport } from "./types";

const fillers = ["um", "uh", "like", "basically", "actually", "you know", "i mean", "sort of", "kind of", "right"];
const starMarkers = {
  situation: /\b(situation|context|background|at the time|when i was|while working)\b/i,
  task: /\b(task|goal|objective|needed to|had to|responsible for|challenge)\b/i,
  action: /\b(i built|i led|i created|i designed|i implemented|i analysed|i analyzed|i decided|i worked|my approach|i used)\b/i,
  result: /\b(result|outcome|impact|as a result|therefore|improved|reduced|increased|achieved|learned)\b/i,
};

export function transcriptSignals(transcript: string, durationSeconds: number) {
  const words = transcript.match(/[\p{L}\p{N}'-]+/gu) ?? [];
  const fillerCount = fillers.reduce((total, filler) => total + (transcript.toLowerCase().match(new RegExp(`\\b${filler.replace(" ", "\\s+")}\\b`, "g"))?.length ?? 0), 0);
  return {
    words: words.length,
    wordsPerMinute: durationSeconds > 0 ? Math.round(words.length / (durationSeconds / 60)) : null,
    fillerPerHundred: words.length ? Math.round((fillerCount / words.length) * 1000) / 10 : null,
    starParts: Object.values(starMarkers).filter((pattern) => pattern.test(transcript)).length,
    numbers: (transcript.match(/\b\d+(?:\.\d+)?%?\b/g) ?? []).length,
  };
}

export function buildLocalVideoReport(metrics: VideoMetrics, transcript: string, targetRole: string, extraLimitations: string[] = []): VideoReport {
  const signals = transcriptSignals(transcript, metrics.durationSeconds);
  const hasTranscript = signals.words >= 10;
  const dimensions: VideoReport["dimensions"] = [];
  const flaws: string[] = [];
  const strengths: string[] = [];
  const actions: string[] = [];

  if (hasTranscript) {
    const structureScore = Math.min(100, signals.starParts * 20 + Math.min(20, signals.numbers * 10));
    dimensions.push({ name: "Answer structure", score: structureScore, finding: `${signals.starParts}/4 STAR signals and ${signals.numbers} numeric evidence points detected in the supplied transcript.`, evidence: transcript.slice(0, 240) });
    if (signals.starParts < 3) flaws.push("The transcript does not make the situation, action and result equally explicit.");
    else strengths.push("The answer contains a recognisable context-to-result structure.");
    if (signals.numbers === 0) actions.push("Add one verified metric or concrete before/after observation to the answer.");

    if (signals.wordsPerMinute !== null) {
      const wpm = signals.wordsPerMinute;
      const paceScore = wpm >= 110 && wpm <= 170 ? 100 : wpm >= 90 && wpm <= 195 ? 75 : 45;
      dimensions.push({ name: "Estimated speaking pace", score: paceScore, finding: `${wpm} words/minute, calculated from the supplied transcript and media duration.`, evidence: `${signals.words} transcript words ÷ ${metrics.durationSeconds.toFixed(1)} seconds` });
      if (wpm > 195) flaws.push("The transcript implies a very fast pace; important phrases may be hard to follow.");
      if (wpm < 90) flaws.push("The transcript implies a slow pace or substantial non-speaking time.");
      if (wpm >= 110 && wpm <= 170) strengths.push("Estimated pace sits inside the 110–170 WPM rehearsal range.");
    }
    if (signals.fillerPerHundred !== null) {
      const rate = signals.fillerPerHundred;
      dimensions.push({ name: "Filler density", score: Math.max(0, Math.round(100 - rate * 12)), finding: `${rate} tracked filler words per 100 transcript words.`, evidence: fillers.filter((filler) => transcript.toLowerCase().includes(filler)).join(", ") || "No tracked fillers detected" });
      if (rate > 3) actions.push("Pause silently instead of filling transitions; rehearse the first sentence of each answer.");
    }
  } else {
    dimensions.push({ name: "Answer content", score: null, finding: "Not measured. No transcript was supplied and no AI video provider completed a review.", evidence: "Add a transcript or configure GEMINI_API_KEY for content analysis." });
  }

  if (metrics.pauseCount !== null && metrics.longestPauseSeconds !== null) {
    dimensions.push({ name: "Audio pauses", score: null, finding: `${metrics.pauseCount} low-audio intervals over 0.7s; longest ${metrics.longestPauseSeconds.toFixed(1)}s. This measures audio energy, not confirmed speech.`, evidence: `Active-audio ratio ${metrics.activeAudioRatio === null ? "not measured" : `${Math.round(metrics.activeAudioRatio * 100)}%`}` });
    if (metrics.longestPauseSeconds > 8) actions.push(`Review the ${metrics.longestPauseSeconds.toFixed(1)}s low-audio interval; if it is an answer pause, use a short bridging sentence.`);
  }
  if (metrics.averageDbfs !== null) {
    if (metrics.averageDbfs < -38) flaws.push("Average recorded audio is very quiet; check microphone gain before judging delivery.");
    if (metrics.averageDbfs > -8) flaws.push("Average recorded audio is very hot and may clip; lower microphone gain.");
    if (metrics.averageDbfs >= -30 && metrics.averageDbfs <= -12) strengths.push("Recorded audio level is in a usable rehearsal range.");
  }
  if (metrics.averageLuminance !== null && (metrics.averageLuminance < 45 || metrics.averageLuminance > 225)) {
    actions.push("Adjust lighting so facial expression is visible; sampled frames are extremely dark or bright.");
  }

  const scored = dimensions.filter((item) => item.score !== null);
  const readiness = hasTranscript && scored.length ? Math.round(scored.reduce((sum, item) => sum + (item.score ?? 0), 0) / scored.length) : null;
  const roleSkills = extractSkills(`${targetRole} ${transcript}`).slice(0, 3);
  const resources = [...resourcesFor("Communication"), ...roleSkills.flatMap((skill) => resourcesFor(skill).slice(0, 2))];
  return {
    readiness,
    verdict: readiness === null ? "Content readiness not measured" : readiness >= 80 ? "Strong rehearsal evidence" : readiness >= 60 ? "Developing—another focused rep is needed" : "Rebuild the answer before the real interview",
    provider: "local-signals",
    summary: hasTranscript ? `A deterministic review of the supplied transcript and ${metrics.sampledFrames} sampled frames. It grades answer evidence and pace; it does not claim to understand body language or eye contact.` : "Media metadata and signal levels were measured, but interview readiness requires answer content. No readiness number has been invented.",
    dimensions,
    strengths: strengths.length ? strengths : ["The file was readable and its technical signals were measured locally."],
    flaws: flaws.length ? flaws : ["No additional deterministic content flaw was detected; this is not a substitute for human review."],
    actions: actions.length ? actions : ["Record a second answer to the same prompt and compare transcript evidence, pace and pauses."],
    limitations: [
      "Audio activity is not speech recognition; pauses are low-energy intervals and may include music or silence.",
      "Luminance and frame change describe recording quality, not confidence, eye contact, emotion or body language.",
      ...(hasTranscript ? ["Transcript-based WPM assumes the transcript covers the full media duration."] : ["No answer transcript was available, so content, relevance and correctness remain ungraded."]),
      ...extraLimitations,
    ],
    resources: [...new Map(resources.map((link) => [link.url, link])).values()],
  };
}
