import { randomUUID } from "node:crypto";
import { extractSkills, resourcesFor } from "./skills";
import type { MockAnswer, MockQuestion, MockReport } from "./types";

const behavioural = [
  { prompt: "Tell me about a time you inherited an unclear problem and turned it into a plan.", probes: ["What was ambiguous?", "What did you personally decide?", "What changed because of the plan?"], keywords: ["problem", "plan", "clarify", "stakeholder", "result"] },
  { prompt: "Describe a project that missed its first expected outcome. What did you change?", probes: ["Show the baseline", "Name your own contribution", "Explain the second result"], keywords: ["outcome", "changed", "learned", "result", "metric"] },
  { prompt: "Tell me about a disagreement with a teammate or stakeholder.", probes: ["Steel-person the other view", "What evidence resolved it?", "What was the trade-off?"], keywords: ["disagreement", "evidence", "trade-off", "team", "resolved"] },
  { prompt: "Give an example of delivering under a hard deadline without hiding the quality cost.", probes: ["What did you cut?", "How did you communicate risk?", "What did you measure after release?"], keywords: ["deadline", "quality", "risk", "priority", "delivered"] },
  { prompt: "What is the most useful piece of critical feedback you have acted on?", probes: ["Quote the feedback accurately", "Show the behaviour change", "Give subsequent evidence"], keywords: ["feedback", "changed", "improved", "learned", "evidence"] },
];

const situational = [
  { prompt: "You have one week before an interview loop. How would you allocate the preparation time?", probes: ["Prioritise by evidence", "Include a feedback loop", "Define a readiness signal"], keywords: ["practice", "feedback", "priority", "mock", "improve"] },
  { prompt: "Your first approach fails in front of the interviewer. Talk us through your next two minutes.", probes: ["State what you observe", "Narrow the hypothesis", "Communicate before switching"], keywords: ["test", "hypothesis", "debug", "communicate", "approach"] },
  { prompt: "A stakeholder asks for a result by tomorrow that reliable data cannot support. What do you do?", probes: ["Do not fabricate", "Offer a bounded answer", "State the validation path"], keywords: ["data", "assumption", "communicate", "validate", "risk"] },
];

const technicalTemplates: Record<string, { prompt: string; probes: string[]; keywords: string[] }> = {
  Python: { prompt: "Walk me through a Python workflow you built: input, transformation, failure handling and output.", probes: ["Why those data structures?", "Where does it fail?", "How is it tested?"], keywords: ["python", "data", "test", "error", "complexity"] },
  SQL: { prompt: "Explain a SQL query you would use to compare this month with last month by customer cohort.", probes: ["Define the grain", "Handle duplicates", "Use a window function"], keywords: ["sql", "join", "cohort", "window", "group"] },
  React: { prompt: "Design the state and rendering approach for a searchable interface with slow and failing API responses.", probes: ["Loading and error states", "Race conditions", "Accessibility"], keywords: ["state", "effect", "loading", "error", "component"] },
  "Machine Learning": { prompt: "How would you establish and evaluate a machine-learning baseline without data leakage?", probes: ["Split strategy", "Metric choice", "Error analysis"], keywords: ["baseline", "validation", "metric", "leakage", "model"] },
  AWS: { prompt: "Design a small production deployment on AWS and explain its security, observability and cost controls.", probes: ["Least privilege", "Logs and alerts", "Failure recovery"], keywords: ["iam", "logs", "cost", "availability", "security"] },
  "Product Management": { prompt: "Choose a product metric for a new feature and design an experiment around it.", probes: ["Guardrail metric", "Hypothesis", "Decision after the experiment"], keywords: ["metric", "hypothesis", "experiment", "user", "decision"] },
  Communication: { prompt: "Explain a technical decision you made to a non-technical stakeholder in under two minutes.", probes: ["Lead with the decision", "Quantify the trade-off", "End with an action"], keywords: ["decision", "trade-off", "stakeholder", "impact", "action"] },
};

const genericTechnical = [
  { prompt: "Pick the most technically demanding item on your resume and defend one key design decision.", probes: ["Alternatives considered", "Measured constraint", "What you would change now"], keywords: ["design", "trade-off", "constraint", "test", "improve"] },
  { prompt: "Walk me through how you test that your work is correct, not merely finished.", probes: ["Expected behaviour", "Edge cases", "Evidence after release"], keywords: ["test", "edge", "expected", "validate", "result"] },
];

export function createQuestions(targetRole: string, profileSkills: string[], difficulty: string, count = 5): MockQuestion[] {
  const relevant = [...new Set([...extractSkills(targetRole), ...profileSkills])];
  const technical = relevant.map((skill) => technicalTemplates[skill]).filter(Boolean);
  const pool = [...technical, ...genericTechnical, ...behavioural, ...situational];
  const normalisedDifficulty = difficulty === "advanced" || difficulty === "foundation" ? difficulty : "intermediate";
  return pool.slice(0, Math.max(3, Math.min(8, count))).map((item, index) => ({
    id: randomUUID(),
    prompt: normalisedDifficulty === "advanced" ? `${item.prompt} Defend the trade-off and describe one failure mode.` : item.prompt,
    category: index < technical.length ? "technical" : index < technical.length + genericTechnical.length ? "role" : index >= pool.length - situational.length ? "situational" : "behavioral",
    difficulty: normalisedDifficulty,
    probes: normalisedDifficulty === "foundation" ? [...item.probes, "Use the scaffold: context → your action → verified result."] : normalisedDifficulty === "advanced" ? [...item.probes, "Name the alternative you rejected and how the approach fails."] : item.probes,
    keywords: normalisedDifficulty === "advanced" ? [...new Set([...item.keywords, "trade-off", "failure"])] : item.keywords,
  }));
}

export function scoreAnswer(question: MockQuestion, answer: string, seconds: number): MockAnswer {
  const words = answer.match(/[\p{L}\p{N}'-]+/gu) ?? [];
  const lower = answer.toLowerCase();
  const numbers = (answer.match(/\b\d+(?:\.\d+)?%?\b/g) ?? []).length;
  const keywordHits = question.keywords.filter((keyword) => lower.includes(keyword));
  const keywordCoverage = question.keywords.length ? keywordHits.length / question.keywords.length : 0;
  const starParts = [/\b(when|while|context|situation|background)\b/i, /\b(goal|needed|task|challenge|objective)\b/i, /\b(i built|i led|i decided|i used|i created|my approach|i analysed|i analyzed)\b/i, /\b(result|outcome|as a result|improved|reduced|increased|learned|impact)\b/i].filter((pattern) => pattern.test(answer)).length;
  const fillerCount = (lower.match(/\b(um|uh|basically|actually|like|stuff|things)\b/g) ?? []).length;
  const ownership = (lower.match(/\bi\s+\w+/g) ?? []).length;
  let score = 0;
  const feedback: string[] = [];
  if (words.length === 0) {
    return { questionId: question.id, answer, seconds, score: 0, feedback: ["No answer was supplied, so this question earns no readiness evidence."], metrics: { words: 0, numbers: 0, starParts: 0, keywordCoverage: 0, fillerCount: 0 } };
  }
  score += Math.round(keywordCoverage * 25);
  score += Math.round((starParts / 4) * 25);
  score += Math.min(20, numbers * 10 + Math.min(10, ownership * 2));
  score += words.length >= 55 && words.length <= 240 ? 15 : words.length >= 30 && words.length <= 320 ? 9 : 3;
  score += Math.max(0, 15 - fillerCount * 3 - (words.length > 350 ? 8 : 0));
  score = Math.min(100, score);
  if (keywordCoverage < 0.4) feedback.push(`Relevance: only ${keywordHits.length}/${question.keywords.length} expected concepts are explicit. Address the actual prompt before adding background.`);
  else feedback.push("Relevance: the answer uses several concepts directly tied to the prompt.");
  if (starParts < 3) feedback.push(`Structure: ${starParts}/4 context, task, action and result signals found. Make the missing stage explicit.`);
  else feedback.push("Structure: the answer moves from context through action to a result.");
  if (numbers === 0) feedback.push("Specificity: add a verified scale, baseline, result or constraint instead of another adjective.");
  else feedback.push(`Specificity: ${numbers} numeric evidence point${numbers === 1 ? "" : "s"} found; make clear what each proves.`);
  if (words.length < 55) feedback.push("Depth: the answer is too short to show reasoning and trade-offs.");
  if (words.length > 240) feedback.push("Concision: tighten the opening and remove detail that does not support the decision or result.");
  return { questionId: question.id, answer, seconds, score, feedback, metrics: { words: words.length, numbers, starParts, keywordCoverage: Math.round(keywordCoverage * 100), fillerCount } };
}

export function buildMockReport(questions: MockQuestion[], answers: MockAnswer[], targetRole: string): MockReport {
  const scored = answers.filter((answer) => answer.score !== null);
  const readiness = scored.length ? Math.round(scored.reduce((sum, answer) => sum + (answer.score ?? 0), 0) / scored.length) : 0;
  const totalWords = answers.reduce((sum, answer) => sum + (answer.metrics?.words ?? 0), 0);
  const totalNumbers = answers.reduce((sum, answer) => sum + (answer.metrics?.numbers ?? 0), 0);
  const averageStar = answers.length ? answers.reduce((sum, answer) => sum + (answer.metrics?.starParts ?? 0), 0) / answers.length : 0;
  const priorities = answers.flatMap((answer) => answer.feedback).filter((item) => /only|add|too short|tighten|Structure/.test(item)).slice(0, 6);
  const strengths = [
    totalWords >= questions.length * 55 ? "You supplied enough detail to evaluate reasoning across the interview." : "You completed the rehearsal and created a baseline to improve from.",
    totalNumbers >= Math.ceil(questions.length / 2) ? "Several answers include concrete numeric evidence." : "Your responses are saved, so the next attempt can be compared like-for-like.",
    averageStar >= 3 ? "Most answers show a complete context-to-result arc." : "The clearest answers can become reusable interview stories with minor restructuring.",
  ];
  return {
    readiness,
    verdict: readiness >= 80 ? "Interview-ready evidence" : readiness >= 60 ? "Promising—tighten evidence and structure" : "More deliberate reps needed",
    summary: `${scored.length}/${questions.length} answers graded for the ${targetRole} mock. ${totalWords} words, ${totalNumbers} numeric evidence points and ${averageStar.toFixed(1)}/4 average STAR signals. Scoring is deterministic text analysis, not a hiring prediction.`,
    strengths,
    priorities: priorities.length ? priorities : ["Repeat with harder follow-up probes and compare the new evidence against this saved baseline."],
    resources: resourcesFor("Communication"),
  };
}
