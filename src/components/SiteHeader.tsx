"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Menu, X, ArrowUpRight } from "lucide-react";
import { authClient } from "@/lib/auth-client";
import { Brand, LogoMark } from "./Logo";

type User = { id: string; name: string; email: string; isAdmin?: boolean } | null;
const links = [{ href: "/", label: "Index" }, { href: "/checker", label: "Checker" }, { href: "/market", label: "Market" }, { href: "/interview", label: "Mock" }, { href: "/video", label: "Video" }];

export function SiteHeader() {
  const pathname = usePathname();
  const router = useRouter();
  const [user, setUser] = useState<User>(null);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    fetch("/api/auth/me").then((response) => response.json()).then((data: { user: User }) => setUser(data.user)).catch(() => setUser(null));
  }, [pathname]);
  useEffect(() => {
    queueMicrotask(() => setOpen(false));
  }, [pathname]);
  async function signOut() {
    setBusy(true);
    await authClient.signOut().catch(() => undefined);
    setUser(null);
    setBusy(false);
    router.push("/signin");
    router.refresh();
  }
  return <>
    <aside className="left-rail" aria-hidden="true">
      <div className="rail-logo"><LogoMark /></div>
      <div className="rail-ticks" />
      <span className="rail-text">Evidence-first · 8 criteria · 100 points</span>
      <div className="rail-bottom"><span className="live-dot" /><span className="rail-text" style={{ margin: 0 }}>Live</span></div>
    </aside>
    <header className="site-header">
      <Link href={user ? "/" : "/signin"} aria-label="ATS Lab home"><Brand /></Link>
      <button className="mobile-toggle" onClick={() => setOpen((value) => !value)} aria-label="Toggle navigation" aria-expanded={open}>{open ? <X size={22} /> : <Menu size={22} />}</button>
      <nav className={`header-nav ${open ? "open" : ""}`} aria-label="Primary navigation">
        {user ? <>
          {links.map((link) => <Link key={link.href} href={link.href} className={`nav-link ${pathname === link.href ? "active" : ""}`}>{link.label}</Link>)}
          <span className="nav-divider" />
          <Link href="/history" className={`nav-link ${pathname === "/history" ? "active" : ""}`}>{(user.name.trim() ? user.name.trim().split(" ")[0] : user.email.split("@")[0])}&apos;s file</Link>
          <Link href="/settings" className={`nav-link ${pathname === "/settings" ? "active" : ""}`}>Settings</Link>
          {user.isAdmin && <Link href="/admin" className={`nav-link ${pathname === "/admin" ? "active" : ""}`}>Admin</Link>}
          <button className="nav-link" style={{ background: "none", border: 0 }} onClick={signOut} disabled={busy}>Sign out</button>
        </> : <>
          <Link href="/signin" className={`nav-link ${pathname === "/signin" ? "active" : ""}`}>Sign in</Link>
          <Link href="/admin/login" className={`nav-link ${pathname === "/admin/login" ? "active" : ""}`}>Admin login</Link>
          <Link href="/signup" className="btn btn-dark" style={{ minHeight: 44 }}>Create account <ArrowUpRight size={14} /></Link>
        </>}
      </nav>
    </header>
  </>;
}
