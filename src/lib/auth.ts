import { randomUUID } from "node:crypto";
import { cookies, headers } from "next/headers";
import { auth } from "./better-auth";
import { isUserAdmin } from "./admin";
import { claimGuestDataForId, GUEST_COOKIE } from "./guest-claim";

export type Identity = {
  ownerKey: string;
  userId: string | null;
  guestId: string | null;
  user: { id: string; name: string; email: string; isAdmin?: boolean } | null;
};

/** Resolves the current Better Auth user session or falls back to the guest profile cookie. */
export async function getIdentity(): Promise<Identity> {
  const jar = await cookies();
  const guestId = jar.get(GUEST_COOKIE)?.value ?? null;
  try {
    const session = await auth.api.getSession({ headers: await headers() });
    const sessionUser = session?.user;
    if (sessionUser) {
      const admin = await isUserAdmin(sessionUser.id);
      return {
        ownerKey: `user:${sessionUser.id}`,
        userId: sessionUser.id,
        guestId,
        user: { id: sessionUser.id, name: sessionUser.name, email: sessionUser.email, isAdmin: admin },
      };
    }
  } catch {
    // Fall back to guest identity if session verification throws on malformed cookies.
  }
  return {
    ownerKey: guestId ? `guest:${guestId}` : "guest:pending",
    userId: null,
    guestId,
    user: null,
  };
}

/** Ensures every browser visitor has either an authenticated user or a persistent guest cookie. */
export async function ensureIdentity(): Promise<Identity> {
  const identity = await getIdentity();
  if (identity.userId || identity.guestId) return identity;
  const guestId = randomUUID();
  const jar = await cookies();
  jar.set(GUEST_COOKIE, guestId, { httpOnly: true, sameSite: "lax", path: "/", maxAge: 60 * 60 * 24 * 365 });
  return { ...identity, guestId, ownerKey: `guest:${guestId}` };
}

/** Claims guest records from the active cookie into the authenticated user account. */
export async function claimGuestData(userId: string) {
  const jar = await cookies();
  const guestId = jar.get(GUEST_COOKIE)?.value;
  if (!guestId) return;
  await claimGuestDataForId(userId, guestId);
}

export function publicUser(identity: Identity) {
  return identity.user;
}
