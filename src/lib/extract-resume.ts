import mammoth from "mammoth";
import { extractText, getDocumentProxy } from "unpdf";

export type ResumeExtractedProfile = {
  text: string;
  links: string[];
  githubUrl: string;
  linkedinUrl: string;
  registrationNo: string;
  department: string;
  semester: string;
};

const GITHUB_RESERVED_SEGMENTS = new Set([
  "about",
  "apps",
  "collections",
  "enterprise",
  "events",
  "explore",
  "features",
  "login",
  "marketplace",
  "orgs",
  "pricing",
  "settings",
  "signup",
  "sponsors",
  "topics",
  "trending",
]);

const ROMAN_SEMESTER_MAP: Record<string, string> = {
  I: "1",
  II: "2",
  III: "3",
  IV: "4",
  V: "5",
  VI: "6",
  VII: "7",
  VIII: "8",
};

const DEPARTMENT_RULES: Array<[RegExp, string]> = [
  [/\b(?:ai\s*(?:&|and|\/)?\s*ml|aiml|artificial\s+intelligence(?:\s*(?:&|and)\s*machine\s+learning)?)\b/i, "AI & ML"],
  [/\b(?:data\s+science|cse[\s\-]*ds)\b/i, "Data Science"],
  [/\b(?:cyber\s*security|cse[\s\-]*cs)\b/i, "Cyber Security"],
  [/\b(?:cse|computer\s+science(?:\s*(?:&|and)\s*engineering)?)\b/i, "CSE"],
  [/\b(?:ise|information\s+science(?:\s*(?:&|and)\s*engineering)?)\b/i, "ISE"],
  [/\b(?:information\s+technology|b\.?\s*tech\s+it)\b/i, "IT"],
  [/\b(?:ece|electronics\s*(?:&|and)\s*communication)\b/i, "ECE"],
  [/\b(?:eee|electrical\s*(?:&|and)\s*electronics)\b/i, "EEE"],
  [/\b(?:mechanical\s+engineering)\b/i, "ME"],
  [/\b(?:m\.?\s*c\.?\s*a\.?|master\s+of\s+computer\s+applications)\b/i, "MCA"],
  [/\b(?:b\.?\s*c\.?\s*a\.?|bachelor\s+of\s+computer\s+applications)\b/i, "BCA"],
];

function cleanCandidateUrl(raw: string): string {
  const trimmed = raw.trim().replace(/[.,;:!?)\]}'"]+$/, "");
  if (!trimmed) return "";
  return /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
}

function extractGitHubFromUrls(urls: string[]): string {
  for (const candidate of urls) {
    try {
      const parsed = new URL(cleanCandidateUrl(candidate));
      const host = parsed.hostname.toLowerCase();
      if (host !== "github.com" && host !== "www.github.com") continue;
      const firstSegment = parsed.pathname.split("/").filter(Boolean)[0]?.replace(/^@/, "") ?? "";
      if (!firstSegment || GITHUB_RESERVED_SEGMENTS.has(firstSegment.toLowerCase())) continue;
      if (!/^[a-zA-Z0-9-]{1,39}$/.test(firstSegment)) continue;
      return `https://github.com/${firstSegment}`;
    } catch {
      continue;
    }
  }
  return "";
}

function extractLinkedInFromUrls(urls: string[]): string {
  for (const candidate of urls) {
    try {
      const parsed = new URL(cleanCandidateUrl(candidate));
      const host = parsed.hostname.toLowerCase();
      if (!host.endsWith("linkedin.com")) continue;
      const parts = parsed.pathname.split("/").filter(Boolean);
      if (parts.length < 2) continue;
      if (!["in", "pub"].includes(parts[0].toLowerCase())) continue;
      const slug = parts[1].replace(/[/?#]+$/, "");
      if (!slug) continue;
      return `https://www.linkedin.com/${parts[0].toLowerCase()}/${slug}`;
    } catch {
      continue;
    }
  }
  return "";
}

function extractRegistrationNo(text: string): string {
  const labeled = text.match(
    /\b(?:reg(?:istration)?\.?\s*(?:no\.?|number|#)|usn|roll\s*(?:no\.?|number)|student\s*id|university\s*(?:id|no\.?))\s*[:\-–]?\s*([A-Z0-9][A-Z0-9\-\/]{5,19})/i,
  );
  if (labeled?.[1] && /\d{4}/.test(labeled[1])) {
    return labeled[1].trim();
  }
  const allianceNumeric = text.match(/\b(2\d{10,13})\b/);
  return allianceNumeric?.[1] ?? "";
}

function extractDepartment(text: string): string {
  for (const [pattern, label] of DEPARTMENT_RULES) {
    if (pattern.test(text)) return label;
  }
  return "";
}

function extractSemester(text: string): string {
  const match =
    text.match(/\b(?:sem(?:ester)?\.?\s*[:\-\.]?\s*)(VIII|VII|VI|IV|V|III|II|I|[1-8])\b/i) ??
    text.match(/\b([1-8])(?:st|nd|rd|th)?\s+sem(?:ester)?\b/i) ??
    text.match(/\b(VIII|VII|VI|IV|V|III|II|I)\s+sem(?:ester)?\b/i);
  const raw = match?.[1]?.trim().toUpperCase() ?? "";
  if (!raw) return "";
  return ROMAN_SEMESTER_MAP[raw] ?? raw;
}

export function extractProfileSignals(text: string, embeddedLinks: string[] = []): ResumeExtractedProfile {
  const inlineUrls =
    text.match(/(?:https?:\/\/)?(?:www\.)?(?:github\.com|linkedin\.com)\/[^\s<>"')\]\}]+/gi) ?? [];
  const links = [...new Set([...embeddedLinks, ...inlineUrls].map(cleanCandidateUrl).filter(Boolean))];
  return {
    text,
    links,
    githubUrl: extractGitHubFromUrls(links),
    linkedinUrl: extractLinkedInFromUrls(links),
    registrationNo: extractRegistrationNo(text),
    department: extractDepartment(text),
    semester: extractSemester(text),
  };
}

export async function extractResumeWithLinks(file: File): Promise<{ text: string; links: string[] }> {
  if (file.size > 8 * 1024 * 1024) throw new Error("Resume files must be 8 MB or smaller.");
  const extension = file.name.split(".").pop()?.toLowerCase() ?? "";
  const buffer = Buffer.from(await file.arrayBuffer());
  let text = "";
  const links: string[] = [];

  if (extension === "pdf" || file.type === "application/pdf") {
    const document = await getDocumentProxy(new Uint8Array(buffer));
    const result = await extractText(document, { mergePages: true });
    text = Array.isArray(result.text) ? result.text.join("\n") : result.text;

    for (let pageNumber = 1; pageNumber <= document.numPages; pageNumber++) {
      try {
        const page = await document.getPage(pageNumber);
        const annotations = (await page.getAnnotations()) as Array<{ url?: string; unsafeUrl?: string }>;
        for (const item of annotations) {
          if (typeof item.url === "string" && item.url.trim()) links.push(item.url.trim());
          else if (typeof item.unsafeUrl === "string" && item.unsafeUrl.trim()) links.push(item.unsafeUrl.trim());
        }
      } catch {
        // Skip unreadable annotation streams on a page without blocking text extraction.
      }
    }
    const rawLatin = buffer.toString("latin1");
    for (const match of rawLatin.matchAll(/\/URI\s*\(([^)]+)\)/g)) {
      if (match[1]?.trim()) links.push(match[1].trim());
    }
  } else if (extension === "docx" || file.type === "application/vnd.openxmlformats-officedocument.wordprocessingml.document") {
    const result = await mammoth.extractRawText({ buffer });
    text = result.value;
    try {
      const htmlResult = await mammoth.convertToHtml({ buffer });
      for (const match of htmlResult.value.matchAll(/href=["']([^"']+)["']/gi)) {
        if (match[1]?.trim()) links.push(match[1].trim());
      }
    } catch {
      // Fall back to visible text URLs if HTML hyperlink extraction fails.
    }
  } else if (["txt", "md", "text"].includes(extension) || file.type.startsWith("text/")) {
    text = buffer.toString("utf8");
  } else {
    throw new Error("Use a text-based PDF, DOCX, TXT or MD file. Legacy DOC and scanned images are not supported.");
  }

  const cleaned = text.replace(/\u0000/g, "").replace(/[ \t]+\n/g, "\n").trim();
  if (cleaned.length < 80) {
    throw new Error("Only a few characters could be extracted. If this is a scanned PDF, export a text-based PDF or paste the resume text instead.");
  }
  if (cleaned.length > 120_000) throw new Error("The extracted resume is too long. Keep it under 120,000 characters.");
  return { text: cleaned, links };
}

export async function extractResumeProfileData(file: File): Promise<ResumeExtractedProfile> {
  const { text, links } = await extractResumeWithLinks(file);
  return extractProfileSignals(text, links);
}

export async function extractResumeFile(file: File): Promise<string> {
  const { text } = await extractResumeWithLinks(file);
  return text;
}
