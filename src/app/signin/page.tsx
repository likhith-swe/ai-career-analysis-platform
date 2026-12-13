import type { Metadata } from "next";
import { AuthForm } from "@/components/AuthForm";
import { getAllowedEmailDomains } from "@/lib/security";

export const metadata: Metadata = { title: "Sign in" };
export const dynamic = "force-dynamic";

export default async function SignInPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const params = await searchParams;
  return (
    <AuthForm
      mode="signin"
      allowedDomains={getAllowedEmailDomains()}
      initialError={params.error ?? ""}
    />
  );
}
