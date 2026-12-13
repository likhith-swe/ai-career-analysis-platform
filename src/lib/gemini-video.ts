import type { QuestionMark, VideoMetrics, VideoReport } from "./types";
import { resourcesFor } from "./skills";

const videoReportSchema = {
  type: "OBJECT",
  properties: {
    readiness: { type: "INTEGER", nullable: true },
    verdict: { type: "STRING" },
    summary: { type: "STRING" },
    dimensions: {
      type: "ARRAY",
      items: {
        type: "OBJECT",
        properties: {
          name: { type: "STRING" },
          score: { type: "INTEGER", nullable: true },
          finding: { type: "STRING" },
          evidence: { type: "STRING" },
        },
        required: ["name", "score", "finding", "evidence"],
      },
    },
    questionReviews: {
      type: "ARRAY",
      items: {
        type: "OBJECT",
        properties: {
          question: { type: "STRING" },
          score: { type: "INTEGER", nullable: true },
          feedback: { type: "STRING" },
          improvement: { type: "STRING" },
        },
        required: ["question", "score", "feedback", "improvement"],
      },
    },
    strengths: { type: "ARRAY", items: { type: "STRING" } },
    flaws: { type: "ARRAY", items: { type: "STRING" } },
    actions: { type: "ARRAY", items: { type: "STRING" } },
    timestamps: {
      type: "ARRAY",
      items: {
        type: "OBJECT",
        properties: {
          time: { type: "STRING" },
          observation: { type: "STRING" },
        },
        required: ["time", "observation"],
      },
    },
    transcriptExcerpt: { type: "STRING" },
    fullTranscript: { type: "STRING" },
  },
  required: ["readiness", "verdict", "summary", "dimensions", "questionReviews", "strengths", "flaws", "actions", "timestamps", "transcriptExcerpt", "fullTranscript"],
};

function parseJsonResponse(raw: string): Partial<VideoReport> {
  const cleaned = raw.trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/i, "").trim();
  try {
    return JSON.parse(cleaned) as Partial<VideoReport>;
  } catch {
    const start = cleaned.indexOf("{");
    const end = cleaned.lastIndexOf("}");
    if (start >= 0 && end > start) {
      return JSON.parse(cleaned.slice(start, end + 1)) as Partial<VideoReport>;
    }
    throw new Error("Gemini returned malformed JSON.");
  }
}

async function check(response: Response, stage: string) {
  if (!response.ok) {
    const body = await response.text();
    throw new Error(`${stage} failed (HTTP ${response.status}): ${body.slice(0, 240)}`);
  }
  return response;
}

/** Retries transient Gemini demand/rate-limit spikes without re-uploading the video. */
async function generateWithRetry(url: string, init: RequestInit) {
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const response = await fetch(url, init);
    if (response.status !== 429 && response.status !== 503) return check(response, "Gemini video review");
    if (attempt === 2) return check(response, "Gemini video review");
    await new Promise((resolve) => setTimeout(resolve, 2000 * (attempt + 1)));
  }
  throw new Error("Gemini video review failed.");
}

const clock = (seconds: number) => `${String(Math.floor(seconds / 60)).padStart(2, "0")}:${String(Math.floor(seconds % 60)).padStart(2, "0")}`;

export async function analyseWholeVideo(
  file: File,
  targetRole: string,
  marks: QuestionMark[],
  fallbackQuestion: string,
  metrics: VideoMetrics,
): Promise<VideoReport> {
  const apiKey = process.env.GEMINI_API_KEY ?? process.env.GOOGLE_API_KEY;
  if (!apiKey) throw new Error("No Gemini API key is configured.");
  const model = process.env.GEMINI_MODEL ?? "gemini-2.5-flash";
  const mimeType = file.type.split(";")[0].toLowerCase();
  const start = await fetch("https://generativelanguage.googleapis.com/upload/v1beta/files", {
    method: "POST",
    headers: {
      "x-goog-api-key": apiKey,
      "X-Goog-Upload-Protocol": "resumable",
      "X-Goog-Upload-Command": "start",
      "X-Goog-Upload-Header-Content-Length": String(file.size),
      "X-Goog-Upload-Header-Content-Type": mimeType,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ file: { display_name: file.name.slice(0, 100) } }),
  });
  await check(start, "Gemini file upload start");
  const uploadUrl = start.headers.get("x-goog-upload-url");
  if (!uploadUrl) throw new Error("Gemini did not return a resumable upload URL.");
  const upload = await fetch(uploadUrl, {
    method: "POST",
    headers: { "Content-Length": String(file.size), "X-Goog-Upload-Offset": "0", "X-Goog-Upload-Command": "upload, finalize" },
    body: file,
    duplex: "half",
  } as RequestInit & { duplex: "half" });
  await check(upload, "Gemini video upload");
  const uploaded = (await upload.json()) as { file?: { name?: string; uri?: string; state?: string } };
  const fileName = uploaded.file?.name;
  const fileUri = uploaded.file?.uri;
  if (!fileName || !fileUri) throw new Error("Gemini returned no file reference.");

  let state = uploaded.file?.state ?? "PROCESSING";
  for (let attempt = 0; attempt < 24 && state !== "ACTIVE"; attempt += 1) {
    if (state === "FAILED") throw new Error("Gemini could not process this video file.");
    await new Promise((resolve) => setTimeout(resolve, 4000));
    const status = await fetch(`https://generativelanguage.googleapis.com/v1beta/${fileName}`, { headers: { "x-goog-api-key": apiKey } });
    await check(status, "Gemini file status");
    const payload = (await status.json()) as { state?: string };
    state = payload.state ?? "PROCESSING";
  }
  if (state !== "ACTIVE") throw new Error("Gemini video processing timed out. The local signal report is still available.");

  const agenda = marks.length
    ? marks.map((mark) => `Q${mark.index + 1} (asked at ${clock(mark.startSeconds)}): ${mark.question}`).join("\n")
    : `Q1: ${fallbackQuestion || "General mock interview answer"}`;

  const prompt = `You are an exacting but encouraging interview coach reviewing a recorded mock interview. Watch and listen to the ENTIRE attached video before judging it. Target role: ${targetRole}.
The AI interviewer asked these questions, at these times in the recording (the interviewer's voice may be faintly audible; judge only the CANDIDATE's words):
${agenda}
Browser measured metadata: ${JSON.stringify(metrics)}.
Return only valid JSON with this shape: {"readiness":number|null,"verdict":string,"summary":string,"dimensions":[{"name":string,"score":number|null,"finding":string,"evidence":string}],"questionReviews":[{"question":string,"score":number|null,"feedback":string,"improvement":string}],"strengths":string[],"flaws":string[],"actions":string[],"timestamps":[{"time":"MM:SS","observation":string}],"transcriptExcerpt":string,"fullTranscript":string}.
Rules:
- Transcribe what the candidate actually said word for word into "fullTranscript", keeping filler words (um, uh, like) exactly as spoken, and prefix each answer with its question label such as "[Q1]".
- Analyse every answer word by word for relevance, structure (situation, task, action, result), specificity, evidence/metrics, vocabulary, filler words, and clarity. Produce exactly one entry in "questionReviews" per question asked, in order.
- readiness and every score must be a 0-100 integer (for example 85, never out of 10) when the answer content is understandable; otherwise null. Include dimensions for: Answer relevance, Structure, Specificity & evidence, Communication clarity, Role readiness.
- "verdict" must clearly say whether the candidate is prepared for a real interview for this role (for example "Interview-ready", "Almost ready — tighten two answers", or "Not ready yet — rebuild your answers").
- Every flaw must cite observable audio, transcript, or visual evidence and a timestamp where possible. Do not infer emotion, identity, health, honesty, confidence, or personality from appearance. Do not invent eye-contact or body-language observations. Clearly distinguish facts from coaching judgement. Give 3-6 specific actions.`;

  const generated = await generateWithRetry(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
    method: "POST",
    headers: { "x-goog-api-key": apiKey, "Content-Type": "application/json" },
    body: JSON.stringify({
      contents: [{ role: "user", parts: [{ file_data: { file_uri: fileUri, mime_type: mimeType } }, { text: prompt }] }],
      generationConfig: { responseMimeType: "application/json", responseSchema: videoReportSchema, temperature: 0.2 },
    }),
  });
  const payload = (await generated.json()) as { candidates?: { content?: { parts?: { text?: string }[] } }[] };
  const text = payload.candidates?.[0]?.content?.parts?.map((part) => part.text ?? "").join("") ?? "";
  if (!text) throw new Error("Gemini returned an empty review.");
  const parsed = parseJsonResponse(text);
  const score = (value: unknown) => (typeof value === "number" ? Math.max(0, Math.min(100, Math.round(value))) : null);
  return {
    readiness: score(parsed.readiness),
    verdict: String(parsed.verdict ?? "AI review complete"),
    provider: "gemini",
    summary: String(parsed.summary ?? "The full video was reviewed by Gemini."),
    dimensions: Array.isArray(parsed.dimensions)
      ? parsed.dimensions.slice(0, 8).map((item) => ({ name: String(item.name), score: score(item.score), finding: String(item.finding), evidence: String(item.evidence) }))
      : [],
    questionReviews: Array.isArray(parsed.questionReviews)
      ? parsed.questionReviews.slice(0, 10).map((item) => ({ question: String(item.question), score: score(item.score), feedback: String(item.feedback), improvement: String(item.improvement) }))
      : [],
    strengths: Array.isArray(parsed.strengths) ? parsed.strengths.map(String).slice(0, 8) : [],
    flaws: Array.isArray(parsed.flaws) ? parsed.flaws.map(String).slice(0, 8) : [],
    actions: Array.isArray(parsed.actions) ? parsed.actions.map(String).slice(0, 8) : [],
    timestamps: Array.isArray(parsed.timestamps) ? parsed.timestamps.slice(0, 12).map((item) => ({ time: String(item.time), observation: String(item.observation) })) : [],
    transcriptExcerpt: typeof parsed.transcriptExcerpt === "string" ? parsed.transcriptExcerpt.slice(0, 1500) : undefined,
    fullTranscript: typeof parsed.fullTranscript === "string" ? parsed.fullTranscript.slice(0, 40_000) : undefined,
    limitations: [
      "AI observations are probabilistic coaching judgements, not hiring decisions. Verify timestamped claims against the recording.",
      "The video was transmitted to Google Gemini for this review; ATS·LAB stores the report and measurements, not the video bytes.",
    ],
    resources: resourcesFor("Communication"),
  };
}
