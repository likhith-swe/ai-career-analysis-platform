import { extractSkills, resourcesFor } from "./skills";
import type { CriterionResult, Improvement, ScanReport } from "./types";

const strongVerbs = new Set([
  "accelerated", "achieved", "analysed", "analyzed", "architected", "automated", "built", "coached",
  "created", "cut", "decreased", "delivered", "designed", "developed", "drove", "engineered", "established",
  "generated", "grew", "implemented", "improved", "increased", "launched", "led", "migrated", "optimised",
  "optimized", "orchestrated", "owned", "reduced", "refactored", "resolved", "scaled", "shipped", "streamlined",
  "tested", "trained", "transformed", "validated", "won", "wrote",
]);

const cliches = ["team player", "hard worker", "hardworking", "go-getter", "think outside the box", "synergy", "results-driven", "detail-oriented", "responsible for", "duties included", "worked on", "helped with", "passionate about"];
const cities = ["bengaluru", "bangalore", "mumbai", "delhi", "new delhi", "noida", "gurugram", "gurgaon", "hyderabad", "pune", "chennai", "kolkata", "ahmedabad", "jaipur", "kochi", "coimbatore", "indore", "bhopal", "remote", "india"];
const stopWords = new Set("a an and are as at be been by can could for from has have in into is it its of on or our that the their this to we will with you your years year experience experienced work working role job candidate candidates required requirements requirement skills skill ability strong plus good knowledge using use used must should who across within including include preferred nice have responsibilities responsibility about company team teams business new more other etc minimum preferred qualification qualifications day days".split(" "));

const BULLET_CHAR = "[-•●○▪▫◦‣⁃❖➢➤*·]";
const BULLET_LINE_RE = new RegExp(`^(?:${BULLET_CHAR}|\\d+[.)]\\s)`);
const BULLET_STRIP_RE = new RegExp(`^(?:${BULLET_CHAR}|\\d+[.)]|\\s)+`);

function stripBulletPrefix(line: string) {
  return line.replace(BULLET_STRIP_RE, "");
}

function linesOf(text: string) {
  return text.replace(/\r/g, "").split("\n").map((line) => line.trim()).filter(Boolean);
}

function quote(line: string) {
  const clean = line.replace(/\s+/g, " ").trim();
  return clean.length > 180 ? `${clean.slice(0, 177)}…` : clean;
}

function statusFor(score: number, max: number): CriterionResult["status"] {
  const ratio = score / max;
  return ratio >= 0.8 ? "pass" : ratio >= 0.45 ? "warn" : "fail";
}

function criterion(id: string, name: string, max: number, rawScore: number, summary: string, evidence: string[], fix: string): CriterionResult {
  const score = Math.max(0, Math.min(max, Math.round(rawScore)));
  return { id, name, max, score, status: statusFor(score, max), summary, evidence: evidence.filter(Boolean).slice(0, 3).map(quote), fix };
}

function frequentJobTerms(jobText: string) {
  const phrases = new Map<string, number>();
  const words = jobText.toLowerCase().match(/[a-z][a-z+#.-]{2,}/g) ?? [];
  const singles = new Map<string, number>();
  for (const word of words) {
    const clean = word.replace(/^[.-]+|[.-]+$/g, "");
    if (clean.length < 4 || stopWords.has(clean)) continue;
    singles.set(clean, (singles.get(clean) ?? 0) + 1);
  }
  for (const [word, count] of singles) if (count >= 2) phrases.set(word, count * 2);
  for (let i = 0; i < words.length - 1; i += 1) {
    const a = words[i].replace(/^[.-]+|[.-]+$/g, "");
    const b = words[i + 1].replace(/^[.-]+|[.-]+$/g, "");
    if (stopWords.has(a) || stopWords.has(b) || a.length < 4 || b.length < 4) continue;
    const phrase = `${a} ${b}`;
    phrases.set(phrase, (phrases.get(phrase) ?? 0) + 3);
  }
  return [...phrases.entries()].sort((a, b) => b[1] - a[1]).slice(0, 10).map(([term]) => term);
}

function hasPhrase(text: string, phrase: string) {
  return text.toLowerCase().includes(phrase.toLowerCase());
}

export function gradeResume(resumeText: string, jobText: string): ScanReport {
  const lines = linesOf(resumeText);
  const lower = resumeText.toLowerCase();
  const words = resumeText.match(/[\p{L}\p{N}+#.-]+/gu) ?? [];
  const bulletLines = lines.filter((line) => BULLET_LINE_RE.test(line));
  const consideredBullets = bulletLines.length ? bulletLines : lines.filter((line) => line.length > 45);

  const emailLine = lines.find((line) => /[\w.+-]+@[\w.-]+\.[a-z]{2,}/i.test(line));
  const phoneLine = lines.find((line) => /(?:\+?\d[\d\s()-]{8,}\d)/.test(line));
  const linkedinLine = lines.find((line) => /linkedin\.com\/(?:in|pub)\//i.test(line));
  const cityLine = lines.find((line) => cities.some((city) => hasPhrase(line, city)) || /\blocation\s*:/i.test(line));
  const contact = { email: Boolean(emailLine), phone: Boolean(phoneLine), linkedin: Boolean(linkedinLine), city: Boolean(cityLine) };
  const contactScore = (contact.email ? 3 : 0) + (contact.phone ? 2 : 0) + (contact.linkedin ? 3 : 0) + (contact.city ? 2 : 0);

  const sectionPatterns = {
    Experience: /^(work\s+)?(experience|employment|professional\s+experience|internships?)\b/i,
    Education: /^(education|academic\s+background|academics)\b/i,
    Skills: /^(technical\s+)?(skills|technologies|tech\s+stack|core\s+competencies)\b/i,
    Summary: /^(summary|profile|objective|about\s+me|professional\s+summary)\b/i,
  };
  const detectedSections = Object.entries(sectionPatterns).filter(([, pattern]) => lines.some((line) => pattern.test(line.replace(/:$/, "")))).map(([name]) => name);
  const sectionEvidence = lines.filter((line) => Object.values(sectionPatterns).some((pattern) => pattern.test(line.replace(/:$/, ""))));

  const catalogueJobSkills = extractSkills(jobText);
  const jobSkills = catalogueJobSkills.length ? catalogueJobSkills : frequentJobTerms(jobText);
  const resumeSkills = extractSkills(resumeText);
  const matchedRequired = jobSkills.filter((skill) => hasPhrase(resumeText, skill) || resumeSkills.includes(skill));
  const missingSkills = jobSkills.filter((skill) => !matchedRequired.includes(skill));
  const weightedCoverage = jobSkills.length ? matchedRequired.length / jobSkills.length : 0;
  const keywordScore = jobSkills.length ? weightedCoverage * 25 : 0;
  const keywordEvidence = [
    ...matchedRequired.slice(0, 2).map((skill) => {
      const line = lines.find((item) => hasPhrase(item, skill));
      return line ? `Matched “${skill}”: ${line}` : `Matched “${skill}”`;
    }),
    ...missingSkills.slice(0, 2).map((skill) => `Posting term not found in resume: “${skill}”`),
  ];

  const pipeLines = lines.filter((line) => (line.match(/\|/g) ?? []).length >= 2);
  const columnLines = lines.filter((line) => /\S\s{4,}\S/.test(line));
  const emojiLines = lines.filter((line) => /[\u{1F300}-\u{1FAFF}]/u.test(line));
  const shoutedLines = lines.filter((line) => line.length > 8 && line.length < 70 && /^[A-Z0-9\s&/+.-]+$/.test(line) && /[A-Z]/.test(line) && !Object.values(sectionPatterns).some((pattern) => pattern.test(line)));
  const longLines = lines.filter((line) => line.length > 240);
  const parsePenalty = Math.min(15, pipeLines.length * 2 + columnLines.length * 1.5 + emojiLines.length * 2 + Math.max(0, shoutedLines.length - 4) + longLines.length + Math.max(0, lines.length - 90) * 0.2);
  const parseEvidence = [...pipeLines, ...columnLines, ...emojiLines, ...longLines];

  const numberPattern = /(?:\b\d+(?:\.\d+)?%|\b\d+(?:\.\d+)?[xkK]\b|[₹$€£]\s?\d|\b\d+(?:\.\d+)?\s?(?:users|customers|clients|hours|days|weeks|months|projects|records|requests|transactions|leads|sales|downloads|ms|seconds|minutes|people|members|percent)\b|\b\d+(?:\.\d+)?x\b)/i;
  const quantifiedBullets = consideredBullets.filter((line) => numberPattern.test(line));
  const distinctFigures = new Set((resumeText.match(/\b\d+(?:\.\d+)?%?\b/g) ?? []).filter((value) => !/^(19|20)\d{2}$/.test(value)));
  const impactRatio = consideredBullets.length ? quantifiedBullets.length / consideredBullets.length : 0;
  const impactScore = Math.min(12, impactRatio * 9 + Math.min(3, distinctFigures.size / 3));
  const unquantified = consideredBullets.filter((line) => !numberPattern.test(line));

  const strongBullets = consideredBullets.filter((line) => {
    const first = stripBulletPrefix(line).split(/\s+/)[0]?.toLowerCase().replace(/[^a-z]/g, "");
    return strongVerbs.has(first);
  });
  const weakBullets = consideredBullets.filter((line) => !strongBullets.includes(line));
  const verbRatio = consideredBullets.length ? strongBullets.length / consideredBullets.length : 0;
  const passiveLines = lines.filter((line) => /\b(was|were|been|being)\s+\w+(ed|en)\b/i.test(line) || /responsible for|duties included/i.test(line));
  const verbScore = Math.max(0, verbRatio * 10 - Math.min(3, passiveLines.length));

  let lengthScore = 8;
  if (words.length < 250) lengthScore = Math.max(0, (words.length / 250) * 4);
  else if (words.length < 450) lengthScore = 4 + ((words.length - 250) / 200) * 4;
  else if (words.length <= 850) lengthScore = 8;
  else if (words.length <= 1250) lengthScore = 8 - ((words.length - 850) / 400) * 5;
  else lengthScore = 1;
  if (consideredBullets.length < 6) lengthScore = Math.min(lengthScore, 4 + consideredBullets.length * 0.5);

  const foundCliches = cliches.filter((phrase) => hasPhrase(resumeText, phrase));
  const firstPersonCount = (resumeText.match(/\b(I|me|my|mine)\b/g) ?? []).length;
  const fillerScore = Math.max(0, 8 - foundCliches.length * 1.75 - Math.min(3, firstPersonCount * 0.35));
  const fillerEvidence = foundCliches.map((phrase) => lines.find((line) => hasPhrase(line, phrase)) ?? phrase);

  const criteria = [
    criterion("contact", "Contactability", 10, contactScore, `${Object.values(contact).filter(Boolean).length}/4 routing fields found: email, phone, LinkedIn and location.`, [emailLine ?? "No email address detected", phoneLine ?? "No phone number detected", linkedinLine ?? "No LinkedIn profile URL detected", cityLine ?? "No city or location line detected"], "Put a clickable email, phone, full LinkedIn URL and city in the header. Do not add details you do not want a recruiter to use."),
    criterion("sections", "Required sections", 12, detectedSections.length * 3, `${detectedSections.length}/4 recognisable section headings found.`, detectedSections.length ? sectionEvidence : ["No standard Experience, Education, Skills or Summary heading was detected"], "Use literal headings: Summary, Experience, Skills and Education. Rename decorative headings so a parser can index them."),
    criterion("keywords", "Keyword match vs posting", 25, keywordScore, jobSkills.length ? `${matchedRequired.length}/${jobSkills.length} high-signal posting terms appear in the resume.` : "No reliable terms could be extracted from the posting.", keywordEvidence, "Mirror only skills you genuinely hold, and prove each in a project or experience bullet. Never keyword-stuff invisible text."),
    criterion("parseability", "Parseability", 15, 15 - parsePenalty, `${pipeLines.length} pipe-table lines, ${columnLines.length} multi-column lines, ${emojiLines.length} emoji lines and ${longLines.length} overlong lines detected.`, parseEvidence.length ? parseEvidence : ["No major table, emoji or overlong-line obstruction detected"], "Use one column, plain bullets and short lines. Convert pipe tables and text-box-style spacing into ordinary headings and bullets."),
    criterion("impact", "Quantified impact", 12, impactScore, `${quantifiedBullets.length}/${consideredBullets.length} bullets contain a measurable outcome; ${distinctFigures.size} distinct non-date figures found.`, quantifiedBullets.length ? quantifiedBullets : unquantified.slice(0, 2), "Add a truthful baseline, result, scale or time saved to each important bullet. If a number is unknown, measure it before claiming it."),
    criterion("verbs", "Action-verb strength", 10, verbScore, `${strongBullets.length}/${consideredBullets.length} bullets open with a recognised outcome verb; ${passiveLines.length} passive/duty lines found.`, [...passiveLines, ...weakBullets].slice(0, 3), "Open with what you delivered—Built, Reduced, Launched, Validated—then name the method and result."),
    criterion("length", "Length & density", 8, lengthScore, `${words.length} words across ${lines.length} non-empty lines and ${consideredBullets.length} bullets. Target: 450–850 words and at least 6 bullets.`, [lines[0] ?? "Empty resume", `Measured ${words.length} words and ${consideredBullets.length} bullets`], "Prioritise relevant evidence. Remove repeated coursework and old duties, or add missing project outcomes if the document is too thin."),
    criterion("filler", "Filler & voice", 8, fillerScore, `${foundCliches.length} cliché/duty phrases and ${firstPersonCount} first-person pronouns found.`, fillerEvidence.length ? fillerEvidence : ["No tracked cliché phrases detected"], "Replace adjectives such as ‘results-driven’ with the result itself. Remove first-person pronouns and duty labels."),
  ];

  const score = criteria.reduce((total, item) => total + item.score, 0);
  const improvements: Improvement[] = criteria.filter((item) => item.score < item.max).map((item, index) => {
    const before = item.evidence.find((line) => !line.startsWith("No ") && !line.startsWith("Measured"));
    const missingForCriterion = item.id === "keywords" ? missingSkills.slice(0, 4) : [];
    const after = item.id === "verbs" && before
      ? `${stripBulletPrefix(before).replace(/^(responsible for|worked on|helped with)\s*/i, "Delivered ")} [add verified outcome]`
      : item.id === "impact" && before
        ? `${stripBulletPrefix(before)} — [add verified metric: baseline → result over time]`
        : undefined;
    return {
      id: item.id,
      priority: index + 1,
      title: `${item.name}: recover up to ${item.max - item.score} points`,
      detail: item.fix,
      before,
      after,
      possibleGain: item.max - item.score,
      links: missingForCriterion.flatMap((skill) => resourcesFor(skill).slice(0, 2)),
    };
  }).sort((a, b) => b.possibleGain - a.possibleGain).map((item, index) => ({ ...item, priority: index + 1 }));

  if (missingSkills.length) {
    const learningLinks = [...new Map(missingSkills.slice(0, 6).flatMap((skill) => resourcesFor(skill)).map((link) => [link.url, link])).values()];
    improvements.push({
      id: "learning-links",
      priority: improvements.length + 1,
      title: "Close the posting gap without inventing experience",
      detail: `The posting names ${missingSkills.slice(0, 5).join(", ")}${missingSkills.length > 5 ? " and more" : ""}. Learn or practise the missing item first; then add a real project bullet and rerun the scan.`,
      possibleGain: 0,
      links: learningLinks,
    });
  }

  return {
    score,
    criteria,
    stats: { words: words.length, bullets: consideredBullets.length, lines: lines.length, quantifiedBullets: quantifiedBullets.length, strongVerbBullets: strongBullets.length, detectedSections },
    matchedSkills: resumeSkills,
    jobSkills,
    missingSkills,
    improvements,
    contact,
    engine: "ATS-LAB deterministic rubric rev 3.0 — 8 criteria / 100 points",
    gradedAt: new Date().toISOString(),
  };
}
