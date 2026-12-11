import { cookies } from "next/headers";
import { getIdentity } from "@/lib/auth";
import { claimGuestDataForId, GUEST_COOKIE } from "@/lib/guest-claim";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET() {
  const identity = await getIdentity();
  if (identity.userId && identity.guestId) {
    await claimGuestDataForId(identity.userId, identity.guestId);
    const jar = await cookies();
    jar.delete(GUEST_COOKIE);
  }
  return Response.json({ user: identity.user, guest: !identity.user, isAdmin: Boolean(identity.user?.isAdmin) });
}
