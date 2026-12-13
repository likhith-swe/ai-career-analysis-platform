import { randomUUID } from "node:crypto";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { auth } from "./better-auth";
import { isUserAdmin } from "./admin";
import { claimGuestDataForId, GUEST_COOKIE } from "./guest-claim";

export type AuthenticatedUser = { id: string; name: string; email: string; isAdmin?: boolean };

export type Identity = {
  ownerKey: string;
  userId: string | null;
  guestId: string | null;
  user: AuthenticatedUser | null;
};

export type AuthenticatedIdentity = Identity & {
  userId: string;
  user: AuthenticatedUser;
};

export class UnauthorizedError extends Error {
  readonly status = 401;
  constructor(message = "Authentication required. Please sign in or create an account.") {
    super(message);
  }
}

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

/** Requires an authenticated session for a Server Component page, redirecting to /signin otherwise. */
export async function requirePageAuth(): Promise<AuthenticatedIdentity> {
  const identity = await getIdentity();
  if (!identity.userId || !identity.user) {
    redirect("/signin");
  }
  return identity as AuthenticatedIdentity;
}

/** Requires an authenticated administrator for /admin, redirecting guests to /admin/login and students to /checker. */
export async function requireAdminPageAuth(): Promise<AuthenticatedIdentity> {
  const identity = await getIdentity();
  if (!identity.userId || !identity.user) {
    redirect("/admin/login");
  }
  if (!identity.user.isAdmin) {
    redirect("/checker");
  }
  return identity as AuthenticatedIdentity;
}

/** Requires an authenticated session for an API route handler, throwing UnauthorizedError (401) otherwise. */
export async function requireApiAuth(): Promise<AuthenticatedIdentity> {
  const identity = await getIdentity();
  if (!identity.userId || !identity.user) {
    throw new UnauthorizedError();
  }
  return identity as AuthenticatedIdentity;
}

export function publicUser(identity: Identity) {
  return identity.user;
}
