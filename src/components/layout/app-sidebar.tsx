"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  LayoutDashboard,
  FileText,
  Building2,
  Users,
  Mail,
  GraduationCap,
  Brain,
  Target,
} from "lucide-react";
import { cn } from "@/lib/utils/cn";

const NAV_ITEMS = [
  { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { href: "/process", label: "Process a Call", icon: FileText },
  { href: "/companies", label: "Companies", icon: Building2 },
  { href: "/contacts", label: "Contacts", icon: Users },
  { href: "/emails", label: "Emails", icon: Mail },
  { href: "/coaching", label: "Coaching", icon: GraduationCap },
  { href: "/relationships", label: "Relationships", icon: Brain },
  { href: "/leads", label: "Leads", icon: Target },
] as const;

/**
 * Desktop/Chromebook sidebar. Collapses to icon-only at narrower widths via
 * the `md:` breakpoint; below that, AppShell swaps in MobileNav instead
 * (Section 13.1: "mobile: sidebar collapses to bottom navigation").
 */
export function AppSidebar() {
  const pathname = usePathname();

  return (
    <aside className="hidden w-60 shrink-0 flex-col border-r border-border bg-surface md:flex">
      <div className="flex h-16 items-center px-5">
        <Link href="/dashboard" className="text-lg font-bold text-text-primary">
          Vanessa
        </Link>
      </div>

      <nav className="flex flex-1 flex-col gap-1 px-3">
        {NAV_ITEMS.map(({ href, label, icon: Icon }) => {
          const isActive = pathname === href || pathname.startsWith(`${href}/`);
          return (
            <Link
              key={href}
              href={href}
              className={cn(
                "flex items-center gap-3 rounded-[8px] px-3 py-2 text-sm font-medium transition-colors",
                isActive
                  ? "bg-accent-primary/15 text-accent-primary"
                  : "text-text-secondary hover:bg-surface-elevated hover:text-text-primary"
              )}
              aria-current={isActive ? "page" : undefined}
            >
              <Icon className="h-4 w-4" aria-hidden="true" />
              {label}
            </Link>
          );
        })}
      </nav>
    </aside>
  );
}
