import { NextResponse } from "next/server";
import { requireApiAuth, UnauthorizedError } from "@/lib/auth";
import { extractResumeProfileData } from "@/lib/extract-resume";
import type { PreparedQuestion } from "@/lib/types";

export const runtime = "nodejs";
export const maxDuration = 45;

type GitHubSnapshot = {
  username: string;
  publicRepos: number;
  languages: string[];
  repos: { name: string; language: string; stars: number; description: string }[];
};

function parseGitHubUsername(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return "";
  if (!trimmed.includes("/") && !trimmed.includes(".")) return trimmed.replace(/^@/, "");
  try {
    const url = new URL(/^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`);
    if (!url.hostname.toLowerCase().includes("github.com")) return "";
    return url.pathname.split("/").filter(Boolean)[0] ?? "";
  } catch {
    return "";
  }
}

function normalizeLinkedInUrl(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return "";
  try {
    const url = new URL(/^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`);
    if (!url.hostname.toLowerCase().includes("linkedin.com") || url.pathname.length < 2) return "";
    return url.toString();
  } catch {
    return "";
  }
}

async function fetchGitHubSnapshot(username: string): Promise<GitHubSnapshot | null> {
  try {
    const headers = { Accept: "application/vnd.github+json", "User-Agent": "ATS-LAB-Mock-Interview" };
    const [userRes, reposRes] = await Promise.all([
      fetch(`https://api.github.com/users/${encodeURIComponent(username)}`, { headers, cache: "no-store" }),
      fetch(`https://api.github.com/users/${encodeURIComponent(username)}/repos?sort=updated&per_page=8`, { headers, cache: "no-store" }),
    ]);
    if (!userRes.ok) return null;
    const user = (await userRes.json()) as { login: string; public_repos: number };
    const repos = reposRes.ok
      ? ((await reposRes.json()) as { name: string; description: string | null; language: string | null; stargazers_count: number }[])
      : [];
    return {
      username: user.login,
      publicRepos: user.public_repos,
      languages: [...new Set(repos.map((repo) => repo.language).filter((lang): lang is string => Boolean(lang)))],
      repos: repos.slice(0, 6).map((repo) => ({ name: repo.name, language: repo.language ?? "Unknown", stars: repo.stargazers_count, description: repo.description ?? "" })),
    };
  } catch {
    return null;
  }
}

type Context = {
  targetRole: string;
  jobDescription: string;
  resumeText: string;
  github: GitHubSnapshot | null;
  linkedinUrl: string;
  linkedinText: string;
};

function fallbackQuestions(ctx: Context): { profileSummary: string; questions: PreparedQuestion[] } {
  const { targetRole, jobDescription, resumeText, github } = ctx;
  const topRepo = github?.repos[0]?.name;
  const langs = github?.languages.slice(0, 3).join(", ") || "your core skills";
  const parts = [
    `Role: ${targetRole}${jobDescription ? " + job description" : ""}`,
    resumeText ? `resume (${resumeText.length.toLocaleString()} characters read)` : "",
    github ? `GitHub @${github.username} (${github.publicRepos} repos · ${langs})` : "",
    ctx.linkedinUrl ? "LinkedIn profile linked" : "",
  ].filter(Boolean);
  return {
    profileSummary: `Interview prepared from ${parts.join(" · ")}.`,
    questions: [
      {
        id: "q1",
        topic: "Introduction",
        question: `Please introduce yourself and tell me why you are a strong fit for the ${targetRole} role.`,
        rationale: "Opens the conversation and tests how clearly you position yourself.",
      },
      {
        id: "q2",
        topic: topRepo ? `Project · ${topRepo}` : resumeText ? "Resume deep-dive" : "Project deep-dive",
        question: topRepo
          ? `Walk me through ${topRepo} from your GitHub. What was the hardest problem you solved, and how did you know it worked?`
          : `Tell me about a project you are proud of. What was your exact contribution and what was the measurable result?`,
        rationale: "Probes ownership, depth and evidence of impact.",
      },
      {
        id: "q3",
        topic: "Role fit",
        question: `Which parts of the ${targetRole} role match your background best today, and how are you closing the remaining gaps?`,
        rationale: "Connects your experience to the job requirements.",
      },
      {
        id: "q4",
        topic: "Problem solving",
        question: `Describe a bug, delay or design trade-off you faced while working with ${langs}. How did you change your approach?`,
        rationale: "Tests debugging depth and trade-off thinking.",
      },
      {
        id: "q5",
        topic: "Teamwork & ownership",
        question: "Tell me about a time requirements were unclear or a teammate disagreed with you. What did you do and what happened?",
        rationale: "Assesses communication, ownership and delivery under ambiguity.",
      },
    ],
  };
}

async function generateQuestions(ctx: Context): Promise<{ profileSummary: string; questions: PreparedQuestion[] }> {
  const fallback = fallbackQuestions(ctx);
  const apiKey = process.env.GEMINI_API_KEY ?? process.env.GOOGLE_API_KEY;
  if (!apiKey) return fallback;
  const model = process.env.GEMINI_MODEL ?? "gemini-2.5-flash";
  const prompt = `You are a warm but sharp interviewer starting a live video mock interview. Prepare exactly 5 spoken questions.
Target role: ${ctx.targetRole}
Job description: ${ctx.jobDescription ? ctx.jobDescription.slice(0, 3000) : "Infer typical expectations from the target role."}
Candidate resume: ${ctx.resumeText ? ctx.resumeText.slice(0, 8000) : "Not provided."}
GitHub: ${ctx.github ? JSON.stringify(ctx.github) : "Not provided."}
LinkedIn: ${ctx.linkedinUrl || "Not provided."} ${ctx.linkedinText ? `Notes: ${ctx.linkedinText.slice(0, 3000)}` : ""}

Return strictly valid JSON: {"profileSummary":"1-2 sentences on how the candidate's background lines up with the role","questions":[{"id":"q1","topic":"short label","question":"spoken question","rationale":"why you ask this"}]}
Rules:
- Question 1 is a friendly opener (introduce yourself and why this role).
- Question 2 probes a specific project or metric from the resume or a real GitHub repository name when available.
- Question 3 tests fit against the target role / job description.
- Question 4 probes debugging, trade-offs or testing in their stack.
- Question 5 probes ownership, collaboration or handling ambiguity.
- Each question must be 1-2 natural spoken sentences, no bullet points, no markdown.`;
  try {
    const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
      method: "POST",
      headers: { "x-goog-api-key": apiKey, "Content-Type": "application/json" },
      body: JSON.stringify({ contents: [{ parts: [{ text: prompt }] }], generationConfig: { responseMimeType: "application/json", temperature: 0.4 } }),
    });
    if (!response.ok) return fallback;
    const payload = (await response.json()) as { candidates?: { content?: { parts?: { text?: string }[] } }[] };
    const raw = payload.candidates?.[0]?.content?.parts?.[0]?.text ?? "";
    const cleaned = raw.trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/i, "").trim();
    const parsed = JSON.parse(cleaned) as { profileSummary?: string; questions?: Partial<PreparedQuestion>[] };
    const questions = (parsed.questions ?? []).filter((item) => typeof item.question === "string" && item.question.trim()).slice(0, 5);
    if (questions.length < 3) return fallback;
    return {
      profileSummary: parsed.profileSummary || fallback.profileSummary,
      questions: questions.map((item, index) => ({
        id: item.id || `q${index + 1}`,
        topic: item.topic || `Question ${index + 1}`,
        question: String(item.question),
        rationale: item.rationale || "",
      })),
    };
  } catch {
    return fallback;
  }
}

export async function POST(request: Request) {
  try {
    await requireApiAuth();
    const form = await request.formData();
    const targetRole = String(form.get("targetRole") ?? "").trim().slice(0, 160);
    if (targetRole.length < 2) {
      return NextResponse.json({ error: "Choose or type the role you are interviewing for." }, { status: 400 });
    }
    const jobDescription = String(form.get("jobDescription") ?? "").trim().slice(0, 4000);
    const resumeFile = form.get("resumeFile");
    let resumeText = "";
    let extractedGithubUrl = "";
    let extractedLinkedinUrl = "";
    if (resumeFile instanceof File && resumeFile.size > 0) {
      const parsedResume = await extractResumeProfileData(resumeFile);
      resumeText = parsedResume.text;
      extractedGithubUrl = parsedResume.githubUrl;
      extractedLinkedinUrl = parsedResume.linkedinUrl;
    }

    const rawGithubUrl = String(form.get("githubUrl") ?? "").trim() || extractedGithubUrl;
    const rawLinkedinUrl = String(form.get("linkedinUrl") ?? "").trim() || extractedLinkedinUrl;
    const githubUser = parseGitHubUsername(rawGithubUrl);
    const github = githubUser ? await fetchGitHubSnapshot(githubUser) : null;
    const linkedinUrl = normalizeLinkedInUrl(rawLinkedinUrl);

    const prepared = await generateQuestions({ targetRole, jobDescription, resumeText, github, linkedinUrl, linkedinText: "" });
    return NextResponse.json({
      profileSummary: prepared.profileSummary,
      questions: prepared.questions,
      aiPersonalised: Boolean(process.env.GEMINI_API_KEY ?? process.env.GOOGLE_API_KEY),
      githubFound: Boolean(github),
    });
  } catch (error) {
    if (error instanceof UnauthorizedError) {
      return NextResponse.json({ error: error.message }, { status: 401 });
    }
    return NextResponse.json({ error: error instanceof Error ? error.message : "Could not prepare the interview." }, { status: 400 });
  }
}
