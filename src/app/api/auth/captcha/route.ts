import { NextResponse } from "next/server";
import { errorResponse } from "@/lib/http";
import { createCaptchaChallenge, enforceRateLimit } from "@/lib/security";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    await enforceRateLimit(request, "captcha_challenge", 40, 60);
    return NextResponse.json(createCaptchaChallenge(), {
      headers: { "Cache-Control": "private, no-store, max-age=0" },
    });
  } catch (error) {
    return errorResponse(error);
  }
}
