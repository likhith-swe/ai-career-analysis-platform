import type { ResourceLink } from "./types";

export type SkillCategory = "Engineering" | "Data" | "Product" | "Design" | "Business";

export type SkillDefinition = {
  name: string;
  category: SkillCategory;
  aliases: string[];
  neighbours: string[];
  docs: string;
  practice: string;
  outcome: string;
};

const unstop = (skill: string) => `https://unstop.com/jobs?searchTerm=${encodeURIComponent(skill)}`;

export const skills: SkillDefinition[] = [
  { name: "Python", category: "Engineering", aliases: ["python3"], neighbours: ["SQL", "Pandas", "Machine Learning", "DSA"], docs: "https://docs.python.org/3/tutorial/", practice: "https://exercism.org/tracks/python", outcome: "Automate a data or backend workflow and expose the result through a tested script." },
  { name: "DSA", category: "Engineering", aliases: ["data structures", "algorithms", "data structures and algorithms", "problem solving"], neighbours: ["Python", "Java", "C++"], docs: "https://cp-algorithms.com/", practice: "https://leetcode.com/problemset/", outcome: "Explain time and space complexity while solving unseen array, graph and dynamic-programming problems." },
  { name: "Java", category: "Engineering", aliases: ["core java", "java 17", "java 21"], neighbours: ["DSA", "SQL", "Test Automation"], docs: "https://dev.java/learn/", practice: "https://exercism.org/tracks/java", outcome: "Build a typed service with collections, streams, exceptions and unit tests." },
  { name: "C++", category: "Engineering", aliases: ["cpp", "c plus plus"], neighbours: ["DSA", "Linux"], docs: "https://en.cppreference.com/w/cpp", practice: "https://exercism.org/tracks/cpp", outcome: "Use modern ownership, containers and complexity trade-offs in a compilable project." },
  { name: "JavaScript", category: "Engineering", aliases: ["js", "es6", "ecmascript"], neighbours: ["TypeScript", "React", "Node.js"], docs: "https://developer.mozilla.org/en-US/docs/Web/JavaScript", practice: "https://javascript.info/", outcome: "Ship an accessible interactive browser feature using modules, async flows and the DOM." },
  { name: "TypeScript", category: "Engineering", aliases: ["ts"], neighbours: ["JavaScript", "React", "Next.js", "Node.js"], docs: "https://www.typescriptlang.org/docs/", practice: "https://typescript-exercises.github.io/", outcome: "Model API boundaries with strict types and remove unchecked any usage." },
  { name: "React", category: "Engineering", aliases: ["react.js", "reactjs"], neighbours: ["JavaScript", "TypeScript", "Next.js", "Test Automation"], docs: "https://react.dev/learn", practice: "https://react.dev/learn/tutorial-tic-tac-toe", outcome: "Build a stateful interface with reusable components, loading, empty and error states." },
  { name: "Next.js", category: "Engineering", aliases: ["next", "nextjs"], neighbours: ["React", "TypeScript", "Node.js"], docs: "https://nextjs.org/docs", practice: "https://nextjs.org/learn", outcome: "Ship an App Router product with server data, mutations, streaming and production build checks." },
  { name: "Node.js", category: "Engineering", aliases: ["node", "nodejs", "express", "express.js"], neighbours: ["JavaScript", "TypeScript", "SQL", "Docker"], docs: "https://nodejs.org/en/learn", practice: "https://github.com/goldbergyoni/nodebestpractices", outcome: "Build a documented API with validation, authentication, errors and integration tests." },
  { name: "AWS", category: "Engineering", aliases: ["amazon web services", "ec2", "s3", "lambda"], neighbours: ["Linux", "Docker", "Git & CI/CD"], docs: "https://docs.aws.amazon.com/", practice: "https://aws.amazon.com/training/digital/", outcome: "Deploy a small workload with least-privilege IAM, logs and a calculated monthly cost." },
  { name: "Docker", category: "Engineering", aliases: ["containers", "containerisation", "containerization"], neighbours: ["Linux", "Kubernetes", "Git & CI/CD"], docs: "https://docs.docker.com/get-started/", practice: "https://labs.play-with-docker.com/", outcome: "Containerise an app reproducibly with a small image, healthcheck and non-root runtime." },
  { name: "Kubernetes", category: "Engineering", aliases: ["k8s"], neighbours: ["Docker", "Linux", "AWS"], docs: "https://kubernetes.io/docs/tutorials/", practice: "https://killercoda.com/kubernetes", outcome: "Deploy, scale and debug a service using probes, resource limits and rolling updates." },
  { name: "Git & CI/CD", category: "Engineering", aliases: ["git", "github", "ci/cd", "cicd", "github actions", "continuous integration"], neighbours: ["Linux", "Docker", "Test Automation"], docs: "https://git-scm.com/doc", practice: "https://docs.github.com/en/actions/quickstart", outcome: "Protect a main branch with review, automated tests and a repeatable deployment workflow." },
  { name: "Linux", category: "Engineering", aliases: ["unix", "bash", "shell scripting"], neighbours: ["Git & CI/CD", "Docker", "AWS"], docs: "https://linuxjourney.com/", practice: "https://overthewire.org/wargames/bandit/", outcome: "Inspect processes, permissions, networks and logs to diagnose a failing deployment." },
  { name: "Test Automation", category: "Engineering", aliases: ["unit testing", "testing", "jest", "playwright", "selenium", "cypress", "qa"], neighbours: ["Git & CI/CD", "React", "Node.js"], docs: "https://playwright.dev/docs/intro", practice: "https://playwright.dev/docs/writing-tests", outcome: "Cover the critical workflow with deterministic unit and browser tests in CI." },
  { name: "SQL", category: "Data", aliases: ["postgres", "postgresql", "mysql", "sqlite", "structured query language"], neighbours: ["Python", "Advanced Excel", "Power BI", "Statistics"], docs: "https://www.postgresql.org/docs/current/tutorial.html", practice: "https://sqlzoo.net/wiki/SQL_Tutorial", outcome: "Answer a business question with joins, aggregation, window functions and a checked query plan." },
  { name: "Machine Learning", category: "Data", aliases: ["ml", "scikit-learn", "sklearn", "supervised learning"], neighbours: ["Python", "Pandas", "Statistics"], docs: "https://scikit-learn.org/stable/user_guide.html", practice: "https://www.kaggle.com/learn/intro-to-machine-learning", outcome: "Train and evaluate a baseline with leakage-safe validation and an error analysis." },
  { name: "LLMs", category: "Data", aliases: ["llm", "large language models", "generative ai", "gen ai", "genai", "prompt engineering", "rag", "langchain"], neighbours: ["Python", "Machine Learning", "Node.js"], docs: "https://ai.google.dev/gemini-api/docs", practice: "https://www.kaggle.com/learn/intro-to-ai-ethics", outcome: "Build a grounded model workflow with structured outputs, evaluation cases and failure handling." },
  { name: "Pandas", category: "Data", aliases: ["dataframe", "numpy"], neighbours: ["Python", "SQL", "Machine Learning", "Statistics"], docs: "https://pandas.pydata.org/docs/getting_started/", practice: "https://www.kaggle.com/learn/pandas", outcome: "Clean and join a messy dataset with reproducible transformations and validation checks." },
  { name: "Statistics", category: "Data", aliases: ["statistical analysis", "probability", "hypothesis testing", "a/b testing"], neighbours: ["Python", "Machine Learning", "Product Management"], docs: "https://openstax.org/details/books/introductory-statistics-2e", practice: "https://www.khanacademy.org/math/statistics-probability", outcome: "Choose and justify a test, quantify uncertainty and explain practical versus statistical significance." },
  { name: "Power BI", category: "Data", aliases: ["powerbi", "dax"], neighbours: ["SQL", "Advanced Excel", "Statistics"], docs: "https://learn.microsoft.com/en-us/power-bi/", practice: "https://learn.microsoft.com/en-us/training/powerplatform/power-bi", outcome: "Publish a dashboard with a clean model, documented measures and drill-down decisions." },
  { name: "Product Management", category: "Product", aliases: ["product manager", "product strategy", "roadmap", "product analytics"], neighbours: ["Statistics", "Communication", "Growth Marketing"], docs: "https://www.productplan.com/learn/", practice: "https://www.atlassian.com/agile/product-management", outcome: "Turn discovery evidence into a prioritised roadmap, success metric and experiment brief." },
  { name: "Figma", category: "Design", aliases: ["ui design", "ux design", "prototyping"], neighbours: ["Product Management", "Communication", "React"], docs: "https://help.figma.com/hc/en-us/categories/360002051613-Get-started", practice: "https://www.figma.com/resource-library/design-basics/", outcome: "Prototype a responsive workflow with reusable components and test it with five users." },
  { name: "Advanced Excel", category: "Business", aliases: ["excel", "ms excel", "microsoft excel", "spreadsheet", "spreadsheets", "xlookup", "pivot tables"], neighbours: ["SQL", "Power BI", "Statistics"], docs: "https://support.microsoft.com/en-us/excel", practice: "https://exceljet.net/formulas", outcome: "Build an auditable model using lookups, pivots, validation and documented assumptions." },
  { name: "Communication", category: "Business", aliases: ["communication skills", "verbal communication", "written communication", "presentation", "stakeholder management"], neighbours: ["Product Management", "Sales & BD"], docs: "https://www.toastmasters.org/resources/public-speaking-tips", practice: "https://www.coursera.org/learn/public-speaking", outcome: "Deliver a concise recommendation with context, evidence, trade-offs and a clear next action." },
  { name: "Growth Marketing", category: "Business", aliases: ["digital marketing", "growth", "performance marketing", "seo", "marketing analytics"], neighbours: ["Statistics", "Advanced Excel", "Product Management"], docs: "https://support.google.com/analytics/", practice: "https://grow.google/intl/en_in/certificates/digital-marketing-ecommerce/", outcome: "Design an acquisition experiment with a funnel baseline, hypothesis and guardrail metrics." },
  { name: "Sales & BD", category: "Business", aliases: ["sales", "business development", "lead generation", "client relationship", "negotiation"], neighbours: ["Communication", "Growth Marketing", "Advanced Excel"], docs: "https://www.salesforce.com/resources/articles/sales-skills/", practice: "https://www.hubspot.com/sales-training", outcome: "Run a discovery call, qualify the opportunity and maintain an evidence-based pipeline." },
];

export const skillMap = new Map(skills.map((skill) => [skill.name, skill]));

export function normalise(value: string) {
  return value.toLowerCase().replace(/[_.]/g, " ").replace(/[‐‑‒–—]/g, "-").replace(/\s+/g, " ").trim();
}

export function containsTerm(text: string, term: string) {
  const haystack = normalise(text);
  const needle = normalise(term);
  if (!needle) return false;
  const escaped = needle.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(`(^|[^a-z0-9])${escaped}([^a-z0-9]|$)`, "i").test(haystack);
}

export function canonicalSkill(value: string) {
  const needle = normalise(value);
  return skills.find((skill) =>
    normalise(skill.name) === needle || skill.aliases.some((alias) => normalise(alias) === needle),
  )?.name ?? null;
}

export function extractSkills(text: string) {
  return skills.filter((skill) =>
    containsTerm(text, skill.name) || skill.aliases.some((alias) => containsTerm(text, alias)),
  ).map((skill) => skill.name);
}

export function resourcesFor(skillName: string): ResourceLink[] {
  const skill = skillMap.get(skillName);
  const links: ResourceLink[] = [
    { label: `Live ${skillName} roles on Unstop`, url: unstop(skillName), kind: "unstop" },
  ];
  if (skill) {
    links.push(
      { label: `${skillName} learning reference`, url: skill.docs, kind: "docs" },
      { label: `${skillName} guided practice`, url: skill.practice, kind: "practice" },
      { label: `Courses mentioning ${skillName} on Unstop`, url: `https://unstop.com/courses?searchTerm=${encodeURIComponent(skillName)}`, kind: "course" },
    );
  } else {
    links.push({ label: `Search ${skillName} courses on Unstop`, url: `https://unstop.com/courses?searchTerm=${encodeURIComponent(skillName)}`, kind: "course" });
  }
  return links;
}

export function adjacency(skillName: string, held: string[]) {
  const skill = skillMap.get(skillName);
  if (!skill || skill.neighbours.length === 0) return 0;
  const owned = new Set(held);
  return Math.round((skill.neighbours.filter((name) => owned.has(name)).length / skill.neighbours.length) * 100);
}

export const skillCategories: SkillCategory[] = ["Engineering", "Data", "Product", "Design", "Business"];
