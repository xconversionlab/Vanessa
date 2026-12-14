"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { LayoutDashboard, FileText, Building2, Users, Mail, GraduationCap, Brain, Target, Sparkles, Search } from "lucide-react";
import { cn } from "@/lib/utils/cn";

const NAV_GROUPS = [
  { label: "Workspace", items: [
    { href: "/dashboard", label: "Overview", icon: LayoutDashboard },
    { href: "/search", label: "Ask Vanessa", icon: Search },
    { href: "/companies", label: "Companies", icon: Building2 },
    { href: "/contacts", label: "Contacts", icon: Users },
  ] },
  { label: "Sales intelligence", items: [
    { href: "/leads", label: "Lead intelligence", icon: Target },
    { href: "/relationships", label: "Relationships", icon: Brain },
    { href: "/process", label: "Process a call", icon: FileText },
    { href: "/emails", label: "Emails", icon: Mail },
    { href: "/coaching", label: "Coaching", icon: GraduationCap },
  ] },
] as const;

export function AppSidebar() {
  const pathname = usePathname();
  return (
    <aside className="hidden w-[228px] shrink-0 flex-col overflow-y-auto border-r border-border bg-surface md:flex xl:w-[250px]">
      <Link href="/dashboard" className="flex min-h-[88px] items-center gap-3 px-6">
        <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-accent-primary text-white"><Sparkles size={23}/></div>
        <span className="font-serif text-2xl font-bold tracking-tight">Vanessa<span className="text-accent-primary">.</span></span>
      </Link>
      <nav className="flex flex-1 flex-col gap-7 px-3 py-3" aria-label="Primary">
        {NAV_GROUPS.map(group => <div key={group.label}>
          <p className="mb-2 px-3 text-[11px] font-semibold uppercase tracking-wider text-text-secondary">{group.label}</p>
          <div className="flex flex-col gap-1">{group.items.map(({ href, label, icon: Icon }) => {
            const active = pathname === href || pathname.startsWith(`${href}/`);
            return <Link key={href} href={href} className={cn("flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition",active ? "bg-[#EDE5FD] text-accent-primary" : "text-text-secondary hover:bg-background hover:text-text-primary")} aria-current={active ? "page" : undefined}><Icon className="h-4 w-4 shrink-0" aria-hidden="true"/>{label}</Link>;
          })}</div>
        </div>)}
      </nav>
    </aside>
  );
}
