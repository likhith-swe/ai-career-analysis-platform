import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AuthForm } from "@/components/AuthForm";
import { getIdentity } from "@/lib/auth";
import { getAllowedEmailDomains } from "@/lib/security";

export const metadata: Metadata = {
  title: "Admin Login",
  description: "Restricted administrator sign-in for ATS Lab.",
};
export const dynamic = "force-dynamic";

export default async function AdminLoginPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const [identity, params] = await Promise.all([getIdentity(), searchParams]);
  if (identity.userId && identity.user?.isAdmin) {
    redirect("/admin");
  }

  return (
    <AuthForm
      mode="admin"
      allowedDomains={getAllowedEmailDomains()}
      initialError={params.error ?? ""}
      currentNonAdminEmail={identity.user && !identity.user.isAdmin ? identity.user.email : ""}
    />
  );
}
