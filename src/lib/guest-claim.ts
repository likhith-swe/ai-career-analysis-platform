import { scryptSync, timingSafeEqual } from "node:crypto";
import { hashPassword as baHashPassword, verifyPassword as baVerifyPassword } from "better-auth/crypto";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { mockSessions, profiles, savedRoles, scans, videoAnalyses } from "@/db/schema";

export const GUEST_COOKIE = "ats_guest";

/** Hashes new passwords using Better Auth's built-in scrypt helper. */
export function hashBetterAuthPassword(password: string) {
  return baHashPassword(password);
}

/**
 * Verifies both Better Auth hashes and legacy ATS-LAB `salt:hash` hashes
 * migrated from the original `users` table so existing users keep access.
 */
export async function verifyLegacyOrBetterAuthPassword({ hash, password }: { hash: string; password: string }) {
  const [salt, expected] = hash.split(":");
  if (salt?.length === 32 && expected?.length === 128 && /^[0-9a-f]+$/i.test(salt) && /^[0-9a-f]+$/i.test(expected)) {
    const actual = scryptSync(password, salt, 64);
    const expectedBuffer = Buffer.from(expected, "hex");
    if (actual.length === expectedBuffer.length && timingSafeEqual(actual, expectedBuffer)) {
      return true;
    }
  }
  return baVerifyPassword({ hash, password });
}

/** Parses a named cookie value from an HTTP Cookie header. */
export function extractCookieValue(cookieHeader: string | null | undefined, name: string) {
  if (!cookieHeader) return null;
  for (const part of cookieHeader.split(";")) {
    const index = part.indexOf("=");
    if (index === -1) continue;
    if (part.slice(0, index).trim() === name) {
      return decodeURIComponent(part.slice(index + 1).trim());
    }
  }
  return null;
}

/** Transfers any guest scans, mocks, videos, saved roles, and skill profile into `user:<userId>`. */
export async function claimGuestDataForId(userId: string, guestId: string | null | undefined) {
  if (!guestId) return;
  const from = `guest:${guestId}`;
  const to = `user:${userId}`;
  const existing = await db.select().from(profiles).where(eq(profiles.ownerKey, from)).limit(1);
  await db.update(scans).set({ ownerKey: to, userId }).where(eq(scans.ownerKey, from));
  await db.update(videoAnalyses).set({ ownerKey: to, userId }).where(eq(videoAnalyses.ownerKey, from));
  await db.update(mockSessions).set({ ownerKey: to, userId }).where(eq(mockSessions.ownerKey, from));

  const guestSaved = await db.select({ roleId: savedRoles.roleId }).from(savedRoles).where(eq(savedRoles.ownerKey, from));
  const accountSaved = await db.select({ roleId: savedRoles.roleId }).from(savedRoles).where(eq(savedRoles.ownerKey, to));
  const alreadySaved = new Set(accountSaved.map((item) => item.roleId));
  for (const item of guestSaved) {
    if (alreadySaved.has(item.roleId)) {
      await db.delete(savedRoles).where(and(eq(savedRoles.ownerKey, from), eq(savedRoles.roleId, item.roleId)));
    } else {
      await db.update(savedRoles).set({ ownerKey: to }).where(and(eq(savedRoles.ownerKey, from), eq(savedRoles.roleId, item.roleId)));
    }
  }

  if (existing[0]) {
    const accountProfile = await db.select().from(profiles).where(eq(profiles.ownerKey, to)).limit(1);
    const mergedSkills = [...new Set([...(accountProfile[0]?.skills ?? []), ...existing[0].skills])].slice(0, 60);
    const targetRole = accountProfile[0]?.targetRole || existing[0].targetRole;
    await db
      .insert(profiles)
      .values({ ownerKey: to, userId, targetRole, skills: mergedSkills, updatedAt: new Date() })
      .onConflictDoUpdate({
        target: profiles.ownerKey,
        set: { skills: mergedSkills, targetRole, userId, updatedAt: new Date() },
      });
    await db.delete(profiles).where(eq(profiles.ownerKey, from));
  } else {
    await db.insert(profiles).values({ ownerKey: to, userId }).onConflictDoNothing();
  }
}
