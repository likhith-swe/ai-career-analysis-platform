import { eq } from "drizzle-orm";
import { db } from "@/db";
import { profiles } from "@/db/schema";

export async function readProfile(ownerKey: string) {
  const rows = await db.select().from(profiles).where(eq(profiles.ownerKey, ownerKey)).limit(1);
  return rows[0] ?? { ownerKey, targetRole: "", skills: [] as string[], userId: null, updatedAt: new Date(0) };
}

export async function writeProfile(ownerKey: string, userId: string | null, input: { targetRole?: string; skills?: string[] }) {
  const current = await readProfile(ownerKey);
  const targetRole = input.targetRole === undefined ? current.targetRole : input.targetRole.trim().slice(0, 160);
  const selected = input.skills === undefined ? current.skills : input.skills;
  const cleanSkills = [...new Set(selected.map((skill) => skill.trim()).filter(Boolean))].slice(0, 60);
  await db.insert(profiles).values({ ownerKey, userId, targetRole, skills: cleanSkills, updatedAt: new Date() }).onConflictDoUpdate({
    target: profiles.ownerKey,
    set: { targetRole, skills: cleanSkills, userId, updatedAt: new Date() },
  });
  return { ownerKey, userId, targetRole, skills: cleanSkills, updatedAt: new Date() };
}
