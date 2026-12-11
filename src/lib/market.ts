import { canonicalSkill, extractSkills, normalise, skillMap } from "./skills";
import type { MarketRole } from "./types";

type RawSkill = { skill?: string; skill_name?: string };
type RawRole = {
  id: number | string;
  title?: string;
  public_url?: string;
  seo_url?: string;
  short_url?: string;
  details?: string;
  type?: string;
  region?: string;
  status?: string;
  updated_at?: string;
  end_date?: string;
  organisation?: { name?: string };
  required_skills?: RawSkill[];
  locations?: { city?: string; state?: string; country?: string }[];
  address_with_country_logo?: { city?: string; state?: string; country?: string };
  jobDetail?: {
    min_salary?: number | null;
    max_salary?: number | null;
    min_experience?: number | null;
    max_experience?: number | null;
    show_salary?: number;
    not_disclosed?: boolean;
    pay_in?: string;
    currency?: string;
    type?: string;
  };
};

const NON_FRESHER_RE = /\b(senior|sr\.?|staff|principal|lead|manager|director|head of|vp|vice president|chief|architect|2\+\s*(?:yrs?|years?)|[3-9]\+?\s*(?:yrs?|years?)|[1-9]\d\s*(?:yrs?|years?)|minimum\s+[2-9]\s+years?)\b/i;

export function isFresherRole(role: Pick<MarketRole, "title" | "description" | "kind">, minExperience?: number | null): boolean {
  if (role.kind === "Internship") return true;
  if (typeof minExperience === "number" && minExperience > 1) return false;
  return !NON_FRESHER_RE.test(`${role.title} ${role.description.slice(0, 600)}`);
}

function stripHtml(html: string) {
  return html.replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<\/(?:p|li|h[1-6]|ul|ol)>/gi, "\n")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&ndash;/g, "–").replace(/&mdash;/g, "—")
    .replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">")
    .replace(/[ \t]+/g, " ").replace(/\n\s+/g, "\n").trim();
}

function money(value: number) {
  if (value >= 100000) return `₹${(value / 100000).toFixed(value % 100000 === 0 ? 0 : 1)} LPA`;
  return `₹${Math.round(value).toLocaleString("en-IN")}`;
}

export function normaliseRole(raw: RawRole, fetchedAt: string): MarketRole | null {
  if (!raw.id || !raw.title || !raw.seo_url) return null;
  const description = stripHtml(raw.details ?? "");
  const listedSkills = (raw.required_skills ?? []).map((item) => (item.skill_name ?? item.skill ?? "").trim()).filter(Boolean);
  const searchable = `${raw.title} ${listedSkills.join(" ")} ${description}`;
  const canonical = [...new Set([...listedSkills.map(canonicalSkill).filter((skill): skill is string => Boolean(skill)), ...extractSkills(searchable)])];
  const annualise = (value?: number | null) => {
    if (!value || raw.jobDetail?.show_salary === 0 || raw.jobDetail?.not_disclosed) return null;
    return raw.jobDetail?.pay_in === "monthly" ? value * 12 : value;
  };
  const min = annualise(raw.jobDetail?.min_salary);
  const max = annualise(raw.jobDetail?.max_salary);
  let salary: string | null = null;
  if (min && max) salary = min === max ? money(min) : `${money(min)}–${money(max)}`;
  else if (min || max) salary = money((min ?? max) as number);
  if (salary && raw.jobDetail?.pay_in === "monthly") salary += " / year equivalent";
  const locationList = (raw.locations ?? []).map((item) => item.city).filter(Boolean);
  const address = raw.address_with_country_logo;
  if (address?.city) locationList.push(address.city);
  const location = [...new Set(locationList)].join(" · ") || (raw.region === "online" ? "Remote / online" : raw.region || "Location not disclosed");
  const role: MarketRole = {
    id: String(raw.id),
    title: raw.title,
    company: raw.organisation?.name || "Organisation not disclosed",
    kind: raw.type === "internships" ? "Internship" : "Full-time",
    url: raw.seo_url,
    location,
    description: description.slice(0, 1400),
    skills: listedSkills.length ? [...new Set(listedSkills)] : canonical,
    canonicalSkills: canonical,
    salary,
    salaryAnnualMin: min,
    salaryAnnualMax: max,
    deadline: raw.end_date ?? null,
    updatedAt: raw.updated_at ?? null,
    fetchedAt,
    source: "Unstop",
  };
  return isFresherRole(role, raw.jobDetail?.min_experience) ? role : null;
}

export function rankRole(role: MarketRole, held: string[]): MarketRole {
  const owned = new Set(held.map((skill) => normalise(skill)));
  const required = role.skills.length ? role.skills : role.canonicalSkills;
  if (!required.length) return { ...role, fit: undefined, covered: [], gaps: [] };
  const covered = required.filter((requiredSkill) => {
    const canonical = canonicalSkill(requiredSkill);
    return owned.has(normalise(requiredSkill)) || (canonical ? held.includes(canonical) : false);
  });
  const gaps = required.filter((skill) => !covered.includes(skill));
  const requiredCoverage = covered.length / required.length;
  const bonusSkills = role.canonicalSkills.filter((skill) => held.includes(skill) && !required.some((req) => canonicalSkill(req) === skill));
  const adjacencyBonus = role.canonicalSkills.filter((skill) => {
    if (held.includes(skill)) return false;
    const definition = skillMap.get(skill);
    return definition?.neighbours.some((neighbour) => held.includes(neighbour));
  }).length;
  const fit = Math.min(100, Math.round(requiredCoverage * 85 + Math.min(10, bonusSkills.length * 5) + Math.min(5, adjacencyBonus * 2.5)));
  return { ...role, fit, covered, gaps };
}

export async function fetchUnstopRoles() {
  const fetchedAt = new Date().toISOString();
  const responses = await Promise.all(["jobs", "internships"].map(async (kind) => {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 12_000);
    const fresherParam = kind === "jobs" ? "&usertype=fresher" : "";
    try {
      const response = await fetch(`https://unstop.com/api/public/opportunity/search-result?opportunity=${kind}${fresherParam}&per_page=35&page=1`, {
        headers: { Accept: "application/json", "User-Agent": "ATS-LAB/3.0 (public opportunity reader)" },
        signal: controller.signal,
        cache: "no-store",
      });
      if (!response.ok) throw new Error(`Unstop ${kind} returned HTTP ${response.status}.`);
      return await response.json() as { data?: { data?: RawRole[] } };
    } finally {
      clearTimeout(timeout);
    }
  }));
  const rawRoles = responses.flatMap((response) => response.data?.data ?? []);
  return [...new Map(rawRoles.map((raw) => [String(raw.id), raw])).values()]
    .map((raw) => normaliseRole(raw, fetchedAt))
    .filter((role): role is MarketRole => Boolean(role));
}
