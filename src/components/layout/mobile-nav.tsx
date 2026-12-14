"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { LayoutDashboard, FileText, Building2, Users, Mail, MoreHorizontal, Brain, GraduationCap, Search, Target, X } from "lucide-react";
import { cn } from "@/lib/utils/cn";

const NAV = [
  { href: "/dashboard", label: "Home", icon: LayoutDashboard },
  { href: "/process", label: "Process", icon: FileText },
  { href: "/companies", label: "Companies", icon: Building2 },
  { href: "/contacts", label: "Contacts", icon: Users },
] as const;
const MORE = [
  { href: "/search", label: "Ask Vanessa", icon: Search },
  { href: "/leads", label: "Lead intelligence", icon: Target },
  { href: "/relationships", label: "Relationships", icon: Brain },
  { href: "/emails", label: "Emails", icon: Mail },
  { href: "/coaching", label: "Coaching", icon: GraduationCap },
] as const;

export function MobileNav() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const active = (href: string) => pathname === href || pathname.startsWith(`${href}/`);
  return (
    <>
      {open && <div className="fixed inset-x-0 bottom-16 z-50 rounded-t-3xl border border-border bg-surface p-4 shadow-xl md:hidden" id="mobile-more-menu">
        <div className="mb-3 flex items-center justify-between"><span className="font-semibold">More tools</span><button onClick={() => setOpen(false)} className="rounded-xl border border-border p-2" aria-label="Close navigation"><X size={18}/></button></div>
        <div className="grid grid-cols-2 gap-2">{MORE.map(({ href, label, icon: Icon }) => <Link key={href} href={href} onClick={() => setOpen(false)} aria-current={active(href) ? "page" : undefined} className={cn("flex items-center gap-2 rounded-xl p-3 text-sm font-medium",active(href) ? "bg-[#EDE5FD] text-accent-primary" : "bg-background text-text-secondary")}><Icon size={17}/>{label}</Link>)}</div>
      </div>}
      <nav className="fixed inset-x-0 bottom-0 z-40 flex h-16 items-center justify-around border-t border-border bg-surface md:hidden" aria-label="Primary">
        {NAV.map(({ href, label, icon: Icon }) => <Link key={href} href={href} onClick={() => setOpen(false)} className={cn("flex flex-col items-center gap-1 px-1.5 py-1 text-[11px] font-medium",active(href) ? "text-accent-primary" : "text-text-secondary")} aria-current={active(href) ? "page" : undefined}><Icon className="h-5 w-5" aria-hidden="true"/>{label}</Link>)}
        <button type="button" onClick={() => setOpen(!open)} aria-expanded={open} aria-controls="mobile-more-menu" className={cn("flex flex-col items-center gap-1 px-1.5 py-1 text-[11px] font-medium",open || MORE.some(i => active(i.href)) ? "text-accent-primary" : "text-text-secondary")}><MoreHorizontal size={20}/>More</button>
      </nav>
    </>
  );
}
