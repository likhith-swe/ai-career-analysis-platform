import { NextResponse } from "next/server";
import { requireApiAuth, UnauthorizedError } from "@/lib/auth";
import { extractResumeFile } from "@/lib/extract-resume";

export const runtime = "nodejs";
export const maxDuration = 45;

export interface PreparedQuestion {
  id: string;
  topic: string;
  question: string;
  rationale: string;
}

interface GitHubRepoSummary {
  name: string;
  description: string | null;
  language: string | null;
  stargazers_count: number;
}

function parseGitHubUsername(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return "";
  if (!trimmed.includes("/") && !trimmed.includes(".")) {
    return trimmed.replace(/^@/, "");
  }
  try {
    const normalized = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
    const url = new URL(normalized);
    if (!url.hostname.toLowerCase().includes("github.com")) return "";
    const parts = url.pathname.split("/").filter(Boolean);
    return parts[0] ?? "";
  } catch {
    return "";
  }
}

function normalizeLinkedInUrl(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return "";
  const normalized = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  try {
    const url = new URL(normalized);
    if (!url.hostname.toLowerCase().includes("linkedin.com")) return "";
    if (url.pathname.length < 2) return "";
    return url.toString();
  } catch {
    return "";
  }
}

async function fetchGitHubSnapshot(username: string) {
  const headers = {
    Accept: "application/vnd.github+json",
    "User-Agent": "ATS-LAB-Career-Platform",
  };
  const [userRes, reposRes] = await Promise.all([
    fetch(`https://api.github.com/users/${encodeURIComponent(username)}`, { headers, cache: "no-store" }),
    fetch(`https://api.github.com/users/${encodeURIComponent(username)}/repos?sort=updated&per_page=8`, { headers, cache: "no-store" }),
  ]);
  if (!userRes.ok) {
    throw new Error(userRes.status === 404 ? `GitHub user "${username}" was not found.` : `GitHub lookup failed (HTTP ${userRes.status}).`);
  }
  const user = (await userRes.json()) as {
    login: string;
    name: string | null;
    bio: string | null;
    public_repos: number;
    followers: number;
    company: string | null;
    location: string | null;
  };
  const repos = reposRes.ok ? ((await reposRes.json()) as GitHubRepoSummary[]) : [];
  const languages = [...new Set(repos.map((r) => r.language).filter((lang): lang is string => Boolean(lang)))];
  return {
    username: user.login,
    name: user.name ?? user.login,
    bio: user.bio ?? "",
    publicRepos: user.public_repos,
    followers: user.followers,
    languages,
    repos: repos.slice(0, 6).map((r) => ({
      name: r.name,
      language: r.language ?? "Unknown",
      stars: r.stargazers_count,
      description: r.description ?? "",
    })),
  };
}

function buildFallbackQuestions(
  targetRole: string,
  jobDescription: string,
  resumeText: string,
  github: Awaited<ReturnType<typeof fetchGitHubSnapshot>>,
  linkedinUrl: string,
  linkedinText: string,
): { profileSummary: string; questions: PreparedQuestion[] } {
  const topRepo = github.repos[0]?.name ?? "your primary repository";
  const secondRepo = github.repos[1]?.name ?? "a recent project";
  const langs = github.languages.slice(0, 3).join(", ") || "your core stack";
  const hasLinkedinNotes = linkedinText.trim().length > 0;
  const hasJd = jobDescription.trim().length > 0;
  const resumeHint = resumeText.slice(0, 180).replace(/\s+/g, " ").trim();
  return {
    profileSummary: `Verified Resume (${resumeText.length.toLocaleString()} chars), Role (${targetRole}${hasJd ? " + JD" : ""}), GitHub @${github.username} (${github.publicRepos} repos; ${langs}), and LinkedIn (${linkedinUrl})${hasLinkedinNotes ? " with PDF notes" : ""}.`,
    questions: [
      {
        id: "q1",
        topic: "Resume Deep-Dive",
        question: `Looking at your resume (${resumeHint ? "including your recent experience" : "and listed projects"}), which accomplishment best demonstrates measurable impact for ${targetRole}?`,
        rationale: "Grounded in your uploaded resume.",
      },
      {
        id: "q2",
        topic: `GitHub · ${topRepo}`,
        question: `Walk me through the architecture of ${topRepo} on your GitHub. What was the hardest technical constraint you solved, and how did you measure the result?`,
        rationale: `Grounded in your public repository ${topRepo} (${github.repos[0]?.language ?? langs}).`,
      },
      {
        id: "q3",
        topic: `JD & Role Fit (${targetRole})`,
        question: `For ${targetRole}${hasJd ? " and the listed job requirements" : ""}, where does your background map strongest today, and how have you closed any remaining skill gaps?`,
        rationale: "Connects your resume and LinkedIn trajectory to the target job role.",
      },
      {
        id: "q4",
        topic: `Stack & Trade-offs (${langs})`,
        question: `Across ${secondRepo} and your work with ${langs}, tell me about a bug, latency bottleneck, or design trade-off where you had to change your initial approach.`,
        rationale: "Tests debugging depth and engineering trade-offs.",
      },
      {
        id: "q5",
        topic: "Scaling & Ownership",
        question: `If your work in ${topRepo} needed to scale to 10x traffic and stricter reliability requirements for ${targetRole}, what are the first three changes you would ship?`,
        rationale: "Assesses systems thinking and production ownership.",
      },
    ],
  };
}

async function generateQuestionsWithGemini(
  targetRole: string,
  jobDescription: string,
  resumeText: string,
  github: Awaited<ReturnType<typeof fetchGitHubSnapshot>>,
  linkedinUrl: string,
  linkedinText: string,
): Promise<{ profileSummary: string; questions: PreparedQuestion[] }> {
  const apiKey = process.env.GEMINI_API_KEY ?? process.env.GOOGLE_API_KEY;
  if (!apiKey) return buildFallbackQuestions(targetRole, jobDescription, resumeText, github, linkedinUrl, linkedinText);

  const model = process.env.GEMINI_MODEL ?? "gemini-2.5-flash";
  const prompt = `You are a sharp technical interviewer preparing 5 tailored live-video questions after inspecting a candidate's Resume, Target Job Role / JD, GitHub, and LinkedIn.
Target role: ${targetRole}
Job Description / Requirements: ${jobDescription ? jobDescription.slice(0, 3000) : "Infer core expectations from the target role."}
Candidate Resume: ${resumeText.slice(0, 8000)}
GitHub profile: ${JSON.stringify(github)}
LinkedIn URL: ${linkedinUrl}
LinkedIn extracted text / notes: ${linkedinText ? linkedinText.slice(0, 4000) : "Not uploaded; use LinkedIn URL and resume context."}

Return strictly valid JSON:
{
  "profileSummary": "2 concise sentences summarizing how the candidate's resume, GitHub repos/languages, and LinkedIn align with the target role.",
  "questions": [
    { "id": "q1", "topic": "short label", "question": "clear spoken interview question", "rationale": "why this was asked based on their resume, JD, or links" }
  ]
}
Rules:
- Generate exactly 5 distinct, specific interview questions.
- Question 1 must probe a specific project, role, or metric from the candidate's Resume.
- Question 2 must reference a real repository name from the candidate's GitHub data when repos exist.
- Question 3 must directly test fit against the Target Role / Job Description (${targetRole}).
- Question 4 must probe debugging, latency, testing, or trade-offs in their stack (${github.languages.join(", ") || "software engineering"}).
- Question 5 must probe system scaling, ownership, or cross-functional collaboration.
- Keep each question concise enough to be spoken aloud by a voice interviewer (1-2 sentences).`;

  const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
    method: "POST",
    headers: { "x-goog-api-key": apiKey, "Content-Type": "application/json" },
    body: JSON.stringify({
      contents: [{ parts: [{ text: prompt }] }],
      generationConfig: { responseMimeType: "application/json", temperature: 0.4 },
    }),
  });
  if (!response.ok) return buildFallbackQuestions(targetRole, jobDescription, resumeText, github, linkedinUrl, linkedinText);
  const payload = (await response.json()) as {
    candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
  };
  const rawText = payload.candidates?.[0]?.content?.parts?.[0]?.text ?? "";
  try {
    const cleaned = rawText.trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/i, "").trim();
    const parsed = JSON.parse(cleaned) as { profileSummary?: string; questions?: PreparedQuestion[] };
    if (!parsed.questions?.length) return buildFallbackQuestions(targetRole, jobDescription, resumeText, github, linkedinUrl, linkedinText);
    return {
      profileSummary: parsed.profileSummary || buildFallbackQuestions(targetRole, jobDescription, resumeText, github, linkedinUrl, linkedinText).profileSummary,
      questions: parsed.questions.slice(0, 5).map((q, index) => ({
        id: q.id || `q${index + 1}`,
        topic: q.topic || `Question ${index + 1}`,
        question: q.question,
        rationale: q.rationale || "",
      })),
    };
  } catch {
    return buildFallbackQuestions(targetRole, jobDescription, resumeText, github, linkedinUrl, linkedinText);
  }
}

export async function POST(request: Request) {
  try {
    await requireApiAuth();
    const form = await request.formData();
    const githubRaw = String(form.get("githubUrl") ?? "");
    const linkedinRaw = String(form.get("linkedinUrl") ?? "");
    const targetRole = String(form.get("targetRole") ?? "").trim();
    const jobDescription = String(form.get("jobDescription") ?? "").trim();
    const linkedinSummary = String(form.get("linkedinSummary") ?? "").trim();
    const linkedinFile = form.get("linkedinFile");
    const resumeFile = form.get("resumeFile");
    const resumeTextInput = String(form.get("resumeText") ?? "").trim();

    if (targetRole.length < 2) {
      return NextResponse.json({ error: "Target job role is mandatory before starting video assessment." }, { status: 400 });
    }
    let resumeText = resumeTextInput;
    if (resumeFile instanceof File && resumeFile.size > 0) {
      resumeText = await extractResumeFile(resumeFile);
    }
    if (resumeText.trim().length < 40) {
      return NextResponse.json({ error: "Uploading your resume (PDF, DOCX, or TXT) is mandatory before starting video assessment." }, { status: 400 });
    }
    const githubUsername = parseGitHubUsername(githubRaw);
    if (!githubUsername) {
      return NextResponse.json({ error: "A valid GitHub profile URL or username is required before starting video assessment." }, { status: 400 });
    }
    const linkedinUrl = normalizeLinkedInUrl(linkedinRaw);
    if (!linkedinUrl) {
      return NextResponse.json({ error: "A valid LinkedIn profile URL (linkedin.com/in/...) is required before starting video assessment." }, { status: 400 });
    }

    let extractedLinkedinText = linkedinSummary;
    if (linkedinFile instanceof File && linkedinFile.size > 0) {
      const fileText = await extractResumeFile(linkedinFile);
      extractedLinkedinText = [fileText, linkedinSummary].filter(Boolean).join("\n\n");
    }

    const github = await fetchGitHubSnapshot(githubUsername);
    const prepared = await generateQuestionsWithGemini(targetRole, jobDescription, resumeText, github, linkedinUrl, extractedLinkedinText);

    return NextResponse.json({
      github,
      linkedinUrl,
      resumeChars: resumeText.length,
      hasLinkedinDocument: Boolean(extractedLinkedinText),
      profileSummary: prepared.profileSummary,
      questions: prepared.questions,
    });
  } catch (error) {
    if (error instanceof UnauthorizedError) {
      return NextResponse.json({ error: error.message }, { status: 401 });
    }
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Could not inspect Resume, LinkedIn, and GitHub profiles." },
      { status: 400 },
    );
  }
}
