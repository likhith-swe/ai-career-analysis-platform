import type { Metadata } from "next";
import { AdminPortal } from "@/components/AdminPortal";

export const metadata: Metadata = {
  title: "Admin Portal",
  description: "Restricted administrator portal for viewing user accounts, login audit history, and exporting CSV reports.",
};

export default function AdminPage() {
  return <AdminPortal />;
}
