import { NextResponse } from "next/server";
import { createCaptchaChallenge } from "@/lib/security";

export const dynamic = "force-dynamic";

export async function GET() {
  return NextResponse.json(createCaptchaChallenge(), {
    headers: { "Cache-Control": "no-store" },
  });
}
