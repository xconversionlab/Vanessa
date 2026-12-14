import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft, ArrowRight, Sparkles } from "lucide-react";
import { isSignupEnabled } from "@/lib/auth/mode";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Pricing preview — Vanessa" };
const plans = [
  { name: "Studio", price: "$49", detail: "For an independent seller working with a personal pipeline.", scope: "3 seats · 300 AI actions / month proposed" },
  { name: "Team", price: "$149", detail: "For a small sales team coordinating follow-ups and opportunities.", scope: "8 seats · 2,000 AI actions / month proposed" },
  { name: "Scale", price: "$399", detail: "For a growing sales organization needing higher capacity.", scope: "30 seats · 10,000 AI actions / month proposed" },
];
export default function PricingPage() {
  const signup = isSignupEnabled();
  return <main className="vanessa-atmosphere min-h-screen px-5 py-10 sm:px-8">
    <div className="mx-auto max-w-6xl">
      <nav className="flex items-center justify-between gap-3"><Link href="/" className="flex items-center gap-2 font-serif text-2xl font-bold"><Sparkles className="h-6 w-6 text-accent-primary"/>Vanessa.</Link><Link href="/" className="inline-flex items-center gap-2 text-sm font-medium text-text-secondary"><ArrowLeft size={16}/> Product home</Link></nav>
      <section className="pb-20 pt-16 sm:pt-24">
        <p className="mb-4 text-xs font-semibold uppercase tracking-[0.2em] text-accent-primary">Proposed plans</p>
        <h1 className="font-serif text-4xl font-semibold tracking-tight sm:text-6xl">Designed for the way you sell.</h1>
        <p className="mt-5 max-w-2xl leading-relaxed text-text-secondary">A pricing preview based on the V2 product concept. These are proposed prices and limits, not purchasable subscriptions. Billing, shared seats and AI quotas are not implemented or enforced.</p>
        <div className="mt-10 grid gap-4 md:grid-cols-3">{plans.map(plan => <article key={plan.name} className="vanessa-panel flex flex-col p-7">
          <h2 className="font-serif text-3xl font-semibold">{plan.name}</h2>
          <p className="mt-4 text-3xl font-semibold text-accent-primary">{plan.price}<span className="text-sm font-medium text-text-secondary"> / month</span></p>
          <p className="mt-4 flex-1 text-sm leading-relaxed text-text-secondary">{plan.detail}</p><p className="mt-6 border-t border-border pt-4 text-xs font-medium text-text-secondary">{plan.scope}</p>
        </article>)}</div>
        <div className="mt-8 flex flex-wrap items-center gap-4"><Link href={signup ? "/signup" : "/login"} className="inline-flex items-center gap-2 rounded-full bg-accent-primary px-6 py-3 font-semibold text-white">{signup ? "Create individual workspace" : "Sign in to early access"} <ArrowRight size={17}/></Link><span className="text-sm text-text-secondary">No payment is collected.</span></div>
      </section>
    </div>
  </main>;
}
