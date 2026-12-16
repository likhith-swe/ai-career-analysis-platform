import { NextResponse } from "next/server";
import { requireApiAuth, UnauthorizedError } from "@/lib/auth";
import { extractResumeProfileData } from "@/lib/extract-resume";
import { assertSameOrigin } from "@/lib/security";

export const runtime = "nodejs";
export const maxDuration = 30;

export async function POST(request: Request) {
  try {
    assertSameOrigin(request);
    await requireApiAuth();
    const form = await request.formData();
    const resumeFile = form.get("resumeFile");
    if (!(resumeFile instanceof File) || resumeFile.size === 0) {
      return NextResponse.json({ error: "Please upload a PDF, DOCX, or TXT resume file." }, { status: 400 });
    }

    const parsed = await extractResumeProfileData(resumeFile);
    return NextResponse.json({
      ok: true,
      githubUrl: parsed.githubUrl,
      linkedinUrl: parsed.linkedinUrl,
      registrationNo: parsed.registrationNo,
      department: parsed.department,
      semester: parsed.semester,
      characterCount: parsed.text.length,
    });
  } catch (error) {
    if (error instanceof UnauthorizedError) {
      return NextResponse.json({ error: error.message }, { status: 401 });
    }
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Could not extract links from the resume." },
      { status: 400 },
    );
  }
}
