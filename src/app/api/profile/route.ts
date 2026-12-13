import { requireApiAuth } from "@/lib/auth";
import { errorResponse } from "@/lib/http";
import { readProfile, writeProfile } from "@/lib/profile";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const identity = await requireApiAuth();
    const profile = await readProfile(identity.ownerKey);
    return Response.json({ profile, user: identity.user });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function PUT(request: Request) {
  try {
    const identity = await requireApiAuth();
    const input = await request.json() as { targetRole?: string; skills?: string[] };
    if (input.skills !== undefined && !Array.isArray(input.skills)) throw new Error("Skills must be a list.");
    const profile = await writeProfile(identity.ownerKey, identity.userId, input);
    return Response.json({ profile });
  } catch (error) {
    return errorResponse(error);
  }
}
