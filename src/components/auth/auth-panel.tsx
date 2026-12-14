import Link from "next/link";
import { ArrowLeft, Sparkles } from "lucide-react";
import type { ReactNode } from "react";

export const fieldClass = "mt-2 w-full rounded-xl border border-border bg-surface px-4 py-3 text-sm text-text-primary focus:border-accent-primary";
export const submitClass = "mt-2 w-full rounded-full bg-accent-primary px-4 py-3.5 text-sm font-semibold text-white transition hover:bg-accent-primary/90";

export function AuthPanel({ title, subtitle, status, children }: { title: string; subtitle: string; status?: string; children: ReactNode }) {
  return (
    <main className="vanessa-atmosphere flex min-h-screen items-center justify-center px-5 py-12">
      <div className="w-full max-w-md">
        <Link href="/" className="mb-5 inline-flex items-center gap-2 text-sm font-medium text-text-secondary hover:text-accent-primary"><ArrowLeft size={16} /> Product home</Link>
        <div className="rounded-[28px] border border-border bg-surface p-7 shadow-[0_24px_80px_rgba(38,23,57,0.09)] sm:p-10">
          <Link href="/" className="flex items-center gap-2 font-serif text-2xl font-semibold"><Sparkles size={22} className="text-accent-primary" /> Vanessa</Link>
          <h1 className="mt-7 font-serif text-4xl font-semibold leading-tight tracking-tight">{title}</h1>
          <p className="mt-3 text-sm leading-relaxed text-text-secondary">{subtitle}</p>
          {status && <p role="status" className="mt-5 rounded-xl border border-border bg-surface-elevated p-3 text-sm text-text-primary">{status}</p>}
          <div className="mt-7">{children}</div>
        </div>
      </div>
    </main>
  );
}
