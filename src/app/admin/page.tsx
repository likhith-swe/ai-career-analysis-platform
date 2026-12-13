import type { Metadata } from "next";
import { AdminPortal } from "@/components/AdminPortal";
import { requireAdminPageAuth } from "@/lib/auth";

export const metadata: Metadata = {
  title: "Admin Portal",
  description: "Restricted administrator portal for viewing user accounts, login audit history, and exporting CSV reports.",
};
export const dynamic = "force-dynamic";

export default async function AdminPage() {
  await requireAdminPageAuth();
  return <AdminPortal />;
}
