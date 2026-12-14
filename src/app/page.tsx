import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowRight, Building2, CalendarCheck, BarChart3, Check, Layers3, MessageCircle, Radar, Search, Sparkles, Target, Users } from "lucide-react";
import { isPrivateOwnerMode, isSignupEnabled } from "@/lib/auth/mode";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Vanessa — Intelligence behind every sale",
  description: "A sales workspace for customer relationships, pipeline intelligence, reliable follow-ups and conversation coaching.",
};

const primary = "inline-flex min-h-12 items-center justify-center gap-2 rounded-full bg-accent-primary px-6 py-3 text-sm font-semibold text-white hover:bg-accent-primary/90 transition";
const secondary = "inline-flex min-h-12 items-center justify-center gap-2 rounded-full border border-border bg-surface px-6 py-3 text-sm font-semibold text-text-primary hover:border-accent-primary transition";

const features = [
  { icon: Search, title: "Ask Vanessa", body: "Find the companies, conversations, contacts and commitments you’ve already saved.", tone: "bg-[#E9E2F7] text-[#5B2C96]" },
  { icon: Radar, title: "Deal rescue", body: "Spot open opportunities that have stayed in the same stage too long and decide what to do next.", tone: "bg-[#F6E2DA] text-[#88482E]" },
  { icon: CalendarCheck, title: "Promise tracker", body: "Review outstanding commitments and mark them fulfilled when the work is done.", tone: "bg-[#DDEBE2] text-[#246344]" },
  { icon: Sparkles, title: "Daily intelligence", body: "Generate a daily brief from your actual pipeline, priorities and follow-ups.", tone: "bg-[#E3E8F7] text-[#3D518A]" },
  { icon: MessageCircle, title: "Conversation coaching", body: "Process call notes, review coaching feedback and prepare for your next interaction.", tone: "bg-[#F8E8C9] text-[#86551B]" },
  { icon: Layers3, title: "Relationship memory", body: "Bring company history, contacts, emails and relationship signals into one place.", tone: "bg-[#EFE4EC] text-[#7B4369]" },
] as const;

const stages = [
  { name: "Engaged", color: "bg-[#3174C6]", rows: ["Harbor & Co.", "Lumen sample"] },
  { name: "Qualified", color: "bg-[#6B43DE]", rows: ["Northwind sample", "Atlas example"] },
  { name: "Won", color: "bg-[#16805C]", rows: ["Orchard sample"] },
];

function ProductPreview() {
  return (
    <div className="relative rounded-[28px] border border-[#D8D0E6] bg-surface p-4 shadow-[0_30px_80px_rgba(64,42,100,0.13)] sm:p-6">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-sm font-semibold"><Radar className="h-5 w-5 text-accent-primary" /> Pipeline at a glance</div>
        <span className="rounded-full bg-surface-elevated px-3 py-1 text-xs text-text-secondary">Illustrative data</span>
      </div>
      <div className="grid gap-3 sm:grid-cols-3">
        {stages.map(stage => <div key={stage.name} className="min-w-0 rounded-2xl bg-surface-elevated p-3">
          <div className="mb-3 flex items-center gap-2 text-xs font-semibold"><span className={`h-2 w-2 rounded-full ${stage.color}`} />{stage.name}</div>
          {stage.rows.map(name => <div key={name} className="mb-2 rounded-xl border border-border bg-surface p-3 text-xs leading-relaxed last:mb-0">{name}</div>)}
        </div>)}
      </div>
      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        <div className="rounded-2xl bg-[#F1EAFB] p-4"><div className="flex items-center gap-2 text-xs font-semibold text-[#5B2C96]"><Sparkles size={15} /> Daily intelligence</div><p className="mt-2 text-sm">Review qualified opportunities before your next outreach.</p></div>
        <div className="rounded-2xl bg-[#E8F2E9] p-4"><div className="flex items-center gap-2 text-xs font-semibold text-[#246344]"><Check size={15} /> Commitments</div><p className="mt-2 text-sm">Bring promised follow-ups into one list.</p></div>
      </div>
    </div>
  );
}

export default function Home() {
  if (isPrivateOwnerMode()) redirect("/dashboard");
  const signup = isSignupEnabled();
  const startHref = signup ? "/signup" : "/login";
  const startLabel = signup ? "Create a workspace" : "Sign in to workspace";
  return (
    <div className="vanessa-atmosphere min-h-screen">
      <header className="border-b border-border/80 bg-background/85 backdrop-blur">
        <nav className="mx-auto flex min-h-[76px] max-w-[1360px] items-center justify-between gap-4 px-5 sm:px-8 lg:px-14" aria-label="Product navigation">
          <Link href="/" className="flex items-center gap-2 font-serif text-2xl font-bold"><Sparkles className="h-6 w-6 text-accent-primary" /><span>Vanessa<span className="text-accent-primary">.</span></span></Link>
          <div className="hidden items-center gap-7 text-sm font-medium text-text-secondary md:flex">
            <a href="#product" className="hover:text-accent-primary">Product</a>
            <a href="#workflow" className="hover:text-accent-primary">How it works</a>
            <Link href="/pricing" className="hover:text-accent-primary">Pricing</Link>
            <a href="#faq" className="hover:text-accent-primary">FAQ</a>
          </div>
          <div className="flex items-center gap-3">
            {signup && <Link href="/login" className="hidden text-sm font-medium text-text-secondary sm:block">Log in</Link>}
            <Link href={startHref} className="rounded-full bg-accent-primary px-4 py-2.5 text-sm font-semibold text-white sm:px-5">{signup ? "Start workspace" : "Sign in"}</Link>
          </div>
        </nav>
      </header>

      <main className="mx-auto max-w-[1360px] px-5 sm:px-8 lg:px-14">
        <section className="grid items-center gap-10 py-16 sm:py-24 lg:grid-cols-[1.05fr_.95fr] lg:gap-14 lg:py-28">
          <div>
            <p className="mb-5 flex items-center gap-2 text-xs font-bold uppercase tracking-[0.22em] text-accent-primary"><span className="h-2 w-2 rounded-full bg-accent-primary" /> Sales intelligence, made human</p>
            <h1 className="font-serif text-[clamp(3rem,6.2vw,6rem)] font-semibold leading-[0.99] tracking-[-0.045em]">Intelligence behind <span className="text-accent-primary">every sale.</span></h1>
            <p className="mt-6 max-w-lg text-lg leading-relaxed text-text-secondary">Your companies, people, conversations and follow-ups in one thoughtful workspace. Make the next move with context, not guesswork.</p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link href={startHref} className={primary}>{startLabel}<ArrowRight size={17}/></Link>
              <a href="#product" className={secondary}>Explore the product</a>
            </div>
          </div>
          <ProductPreview />
        </section>

        <section id="product" className="scroll-mt-8 pb-20">
          <div className="mb-8 max-w-2xl">
            <h2 className="font-serif text-4xl font-semibold tracking-tight sm:text-5xl">Less admin. More momentum.</h2>
            <p className="mt-3 text-base text-text-secondary">The intelligence layer connects your daily decisions to the records you actually maintain.</p>
          </div>
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {features.map(({ icon: Icon, title, body, tone }) => <article key={title} className="vanessa-panel vanessa-lift p-6 sm:p-7">
              <div className={`mb-5 inline-flex rounded-2xl p-3 ${tone}`}><Icon size={24}/></div>
              <h3 className="font-serif text-2xl font-semibold">{title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-text-secondary">{body}</p>
            </article>)}
          </div>
        </section>

        <section id="workflow" className="scroll-mt-8 rounded-[30px] border border-border bg-surface p-7 sm:p-12">
          <div className="grid gap-8 lg:grid-cols-[.8fr_1.2fr] lg:items-center">
            <div><h2 className="font-serif text-4xl font-semibold tracking-tight">One connected sales rhythm.</h2><p className="mt-4 text-text-secondary leading-relaxed">Import your records, plan your conversations and act on the next meaningful signal.</p></div>
            <div className="grid gap-3 sm:grid-cols-3">
              {[{ Icon: Building2, title: "Organize", text: "Companies and contacts." }, { Icon: Users, title: "Understand", text: "History and coaching." }, { Icon: Target, title: "Act", text: "Follow-ups and priorities." }].map(({ Icon, title, text }) => <div key={title} className="rounded-2xl bg-background p-4"><Icon size={22} className="text-accent-primary"/><h3 className="mt-4 font-semibold">{title}</h3><p className="mt-2 text-xs leading-relaxed text-text-secondary">{text}</p></div>)}
            </div>
          </div>
        </section>

        <section id="access" className="scroll-mt-8 py-20">
          <div className="rounded-[28px] bg-[#291C43] p-8 text-[#FFF8F2] sm:p-12 lg:flex lg:items-center lg:justify-between lg:gap-8">
            <div className="max-w-xl"><BarChart3 className="mb-4 h-8 w-8 text-[#C9B1FF]"/><h2 className="font-serif text-4xl font-semibold">Start with your own workspace.</h2><p className="mt-4 text-sm leading-relaxed text-[#E3D8F3]">{signup ? "Individual workspace registration is open. No payment is collected." : "Individual workspaces are currently available by invitation. No payment is collected."} Shared team workspaces, paid plans and billing are not available yet.</p></div>
            <Link href={startHref} className="mt-6 inline-flex shrink-0 items-center justify-center gap-2 rounded-full bg-[#E6D8FF] px-6 py-3 text-sm font-semibold text-[#291C43] lg:mt-0">{startLabel}<ArrowRight size={17}/></Link>
          </div>
        </section>

        <section id="faq" className="scroll-mt-8 pb-20">
          <div className="grid gap-8 md:grid-cols-[.65fr_1.35fr]"><h2 className="font-serif text-4xl font-semibold">A few things to know.</h2>
            <div className="divide-y divide-border rounded-[24px] border border-border bg-surface px-6">
              {[["Can I bring my existing records?", "Yes. Use the company CSV import or create companies and contacts directly in your workspace."], ["Does Vanessa make changes on its own?", "AI suggestions are distinct from stored facts. Review suggested updates and approve them through the existing CRM workflows."], ["Can my whole team share one workspace?", "Not yet. This release supports individual accounts. Shared team access and plan enforcement require additional work."], ["Does Vanessa charge my card?", "No. Billing is not connected. This is an early-access product."]].map(([q,a]) => <details key={q} className="py-5"><summary className="cursor-pointer font-semibold">{q}</summary><p className="mt-3 text-sm leading-relaxed text-text-secondary">{a}</p></details>)}
            </div>
          </div>
        </section>
      </main>
      <footer className="border-t border-border px-5 py-8 text-center text-sm text-text-secondary">Vanessa · Intelligence behind every sale.</footer>
    </div>
  );
}
