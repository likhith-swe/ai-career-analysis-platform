import type { Metadata } from "next";
import { AuthForm } from "@/components/AuthForm";
import { getAllowedEmailDomains } from "@/lib/security";

export const metadata: Metadata = { title: "Create account" };
export const dynamic = "force-dynamic";

export default async function SignUpPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const params = await searchParams;
  return (
    <AuthForm
      mode="signup"
      allowedDomains={getAllowedEmailDomains()}
      initialError={params.error ?? ""}
    />
  );
}
