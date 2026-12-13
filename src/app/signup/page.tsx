import type { Metadata } from "next";
import { AuthForm } from "@/components/AuthForm";
import { getSocialProviderStatuses } from "@/lib/better-auth";
import { getEmailDeliveryStatus } from "@/lib/mailer";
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
      providers={getSocialProviderStatuses()}
      emailDelivery={getEmailDeliveryStatus()}
      allowedDomains={getAllowedEmailDomains()}
      initialError={params.error ?? ""}
    />
  );
}
