import type { Metadata } from "next";
import { AuthForm } from "@/components/AuthForm";
import { getSocialProviderStatuses } from "@/lib/better-auth";
import { getEmailDeliveryStatus } from "@/lib/mailer";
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
      providers={getSocialProviderStatuses()}
      emailDelivery={getEmailDeliveryStatus()}
      allowedDomains={getAllowedEmailDomains()}
      initialError={params.error ?? ""}
    />
  );
}
