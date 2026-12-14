import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, ArrowUpRight, Building2, CircleCheck, Clock, FileText, GraduationCap, Mail, Phone, Radar, Search, Sparkles, Target, Upload, Zap, type LucideIcon } from "lucide-react";
import { getCommandCenterData, getPipelineSummary } from "@/actions/search";
import { getTodaysBrief } from "@/actions/daily-brief";
import { getDealRescue } from "@/actions/sales-signals";
import { getWorkspaceOwnerName, requireAuthenticatedUser } from "@/lib/auth/require-user";
import { DailyBriefCard } from "@/components/dashboard/daily-brief-card";
import { FollowUpItem } from "@/components/dashboard/follow-up-item";
import { PipelineSummary } from "@/components/dashboard/pipeline-summary";
import { PromiseTracker } from "@/components/dashboard/promise-tracker";
import { LEAD_STAGE_LABELS } from "@/types/company";
import { RESCUE_THRESHOLD_DAYS } from "@/lib/sales/signals";

export const metadata: Metadata = { title: "Overview — Vanessa" };
const action = "inline-flex items-center justify-center gap-2 rounded-full border border-border bg-surface px-4 py-2.5 text-sm font-medium hover:border-accent-primary hover:text-accent-primary";
const listLink = "block rounded-xl px-2 py-3 hover:bg-background";

export default async function DashboardPage() {
  const [auth, dataResult, briefResult, pipelineResult, rescueResult] = await Promise.all([
    requireAuthenticatedUser(), getCommandCenterData(), getTodaysBrief(), getPipelineSummary(), getDealRescue(),
  ]);
  const fullName = auth ? getWorkspaceOwnerName(auth.user) : "";
  const firstName = fullName === "Sales professional" ? "" : fullName.split(/\s+/)[0];
  const d = dataResult.success ? dataResult.data : null;
  const pipeline = pipelineResult.success ? pipelineResult.data : null;
  const rescue = rescueResult.success ? rescueResult.data : null;
  const active = pipeline?.reduce((total, stage) => total + stage.count, 0);
  const leads = pipeline?.find(s => s.stage === "raw")?.count ?? 0;
  const followUps = d?.upcomingFollowUps.length;
  const promises = d?.outstandingPromises.length;

  return (
    <div className="mx-auto max-w-[1440px] px-4 py-6 sm:px-6 lg:px-9 lg:py-9">
      <section className="vanessa-atmosphere overflow-hidden rounded-[24px] border border-border p-5 sm:p-8 lg:p-9">
        <div className="grid items-center gap-6 lg:grid-cols-[1.05fr_.95fr]">
          <div>
            <div className="mb-3 flex items-center gap-2 text-xs font-semibold text-accent-primary"><Sparkles size={15} /> Your sales workspace</div>
            <h1 className="font-serif text-4xl font-semibold tracking-tight sm:text-5xl">{firstName ? `Hey ${firstName}.` : "Your next move."}</h1>
            <p className="mt-3 max-w-lg text-sm leading-relaxed text-text-secondary sm:text-base">See what needs attention, reconnect with open opportunities and keep your relationships moving.</p>
            <div className="mt-5 flex flex-wrap gap-2">
              <Link href="/process" className="inline-flex items-center gap-2 rounded-full bg-accent-primary px-4 py-2.5 text-sm font-semibold text-white hover:bg-accent-primary/90"><Phone size={16}/> Process a call</Link>
              <Link href="/companies/new" className={action}><Building2 size={16}/> Add company</Link>
              <Link href="/companies/import" className={action}><Upload size={16}/> Import CSV</Link>
            </div>
          </div>
          <div className="rounded-[20px] border border-[#DDD4EE] bg-surface/95 p-4 sm:p-5">
            <div className="flex items-center gap-2 font-semibold text-text-primary"><Search size={18} className="text-accent-primary"/> Ask Vanessa</div>
            <p className="mt-2 text-sm text-text-secondary">Find facts and context in your saved CRM records.</p>
            <form action="/search" method="GET" className="mt-4 flex gap-2">
              <input name="q" required minLength={2} maxLength={200} aria-label="Search workspace records" placeholder="Search your records" className="min-w-0 flex-1 rounded-xl border border-border bg-background px-3 py-3 text-sm focus:border-accent-primary"/>
              <button type="submit" className="inline-flex shrink-0 items-center gap-2 rounded-xl bg-accent-primary px-3 text-white" aria-label="Search"><ArrowRight size={18}/></button>
            </form>
            <div className="mt-3 flex flex-wrap gap-2"><Link href="/leads" className="inline-flex items-center gap-1 text-xs font-medium text-accent-primary">Lead intelligence <ArrowUpRight size={12} aria-hidden="true"/></Link><Link href="/relationships" className="inline-flex items-center gap-1 text-xs font-medium text-accent-primary">Relationship memory <ArrowUpRight size={12} aria-hidden="true"/></Link></div>
          </div>
        </div>
      </section>

      <div className="mt-6 grid grid-cols-2 gap-3 xl:grid-cols-4">
        <Metric label="Active companies" value={active} href="/companies" icon={Building2} tone="bg-[#E9E2F7] text-[#6839AA]" />
        <Metric label="New leads" value={pipeline ? leads : undefined} href="/companies?leadStage=raw" icon={Target} tone="bg-[#E3EBF7] text-[#285D9B]" />
        <Metric label="Due follow-ups shown" value={followUps} href="#follow-ups" icon={Clock} tone="bg-[#F8E7D1] text-[#945515]" />
        <Metric label="Open promises shown" value={promises} href="#promises" icon={CircleCheck} tone="bg-[#DBEBDF] text-[#246344]" />
      </div>

      {!dataResult.success && <p role="alert" className="mt-5 rounded-xl border border-danger/30 bg-danger/5 p-4 text-sm text-danger">{dataResult.error}</p>}
      <div className="mt-6 grid items-start gap-5 xl:grid-cols-[1.05fr_.95fr]">
        <div className="space-y-5">
          <Section title="Pipeline" icon={Target} subtitle="Active companies by recorded lead stage." href="/leads">
            {pipelineResult.success ? <PipelineSummary stages={pipelineResult.data}/> : <p className="text-sm text-danger">{pipelineResult.error}</p>}
          </Section>
          <Section title="Deal rescue" icon={Radar} subtitle={`Open stages unchanged for at least ${RESCUE_THRESHOLD_DAYS} days, based on saved stage-change dates.`} href="/leads">
            {!rescueResult.success ? <p className="text-sm text-danger">{rescueResult.error}</p> : rescue?.length ? <div className="divide-y divide-border">{rescue.map(r => <Link key={r.companyId} href={`/companies/${r.companyId}`} className={`${listLink} flex items-start justify-between gap-3`}>
              <div className="min-w-0"><p className="break-words text-sm font-semibold">{r.name}</p><p className="mt-1 text-xs text-text-secondary">{LEAD_STAGE_LABELS[r.stage as keyof typeof LEAD_STAGE_LABELS] ?? r.stage}</p></div><span className="shrink-0 rounded-full bg-[#F8E7D1] px-2.5 py-1 text-xs font-semibold text-warning">{r.days} days</span>
            </Link>)}</div> : <p className="py-3 text-sm text-text-secondary">No aged opportunities with a recorded stage-change date meet this rule.</p>}
          </Section>
          <Section title="Today's priorities" icon={Zap} subtitle="Follow-ups that need action." >
            {d?.todaysPriorities.length ? <div className="divide-y divide-border">{d.todaysPriorities.map(p => <Link key={p.companyId} href={`/companies/${p.companyId}`} className={listLink}><p className="text-sm font-medium">{p.companyName}</p><p className="mt-1 text-xs text-text-secondary">{p.reason}</p></Link>)}</div> : <p className="py-3 text-sm text-text-secondary">{d ? "No due company priorities in this list." : "Priorities unavailable."}</p>}
          </Section>
        </div>
        <div className="space-y-5">
          <Section title="Daily intelligence" icon={Sparkles} subtitle="Generate briefings from your workspace.">
            {briefResult.success ? <DailyBriefCard initialBrief={briefResult.data} /> : <p className="text-sm text-danger">{briefResult.error}</p>}
          </Section>
          <section id="follow-ups" className="scroll-mt-5">
            <Section title="Follow-up queue" icon={Clock} subtitle="Up to 10 earliest outstanding items due today or earlier.">
              {d?.upcomingFollowUps.length ? <div className="divide-y divide-border">{d.upcomingFollowUps.map(f => <FollowUpItem key={f.id} id={f.id} title={f.title} companyName={f.companyName} dueDate={f.dueDate}/>)}</div> : <p className="py-3 text-sm text-text-secondary">{d ? "No follow-ups are due." : "Follow-ups unavailable."}</p>}
            </Section>
          </section>
          <section id="promises" className="scroll-mt-5"><Section title="Promise tracker" icon={CircleCheck} subtitle="Up to 10 most recent outstanding commitments." href="/relationships">
            {d ? <PromiseTracker promises={d.outstandingPromises}/> : <p className="text-sm text-text-secondary">Promises unavailable.</p>}
          </Section></section>
        </div>
      </div>

      <div className="mt-5 grid gap-5 md:grid-cols-2 xl:grid-cols-3">
        <Section title="Relationship memory" icon={Radar} subtitle="Company records unchanged for 90 days." href="/relationships">
          {d?.relationshipAlerts.length ? d.relationshipAlerts.map(r => <Link key={r.companyId} href={`/relationships/${r.companyId}`} className={listLink}><p className="text-sm font-medium">{r.companyName}</p><p className="mt-1 text-xs text-text-secondary">{r.daysSinceLastUpdate} days since record update</p></Link>) : <p className="py-3 text-sm text-text-secondary">{d ? "No matching records." : "Relationship data unavailable."}</p>}
        </Section>
        <Section title="Recent coaching" icon={GraduationCap} href="/coaching">
          {d?.recentCoaching.length ? d.recentCoaching.map(c => <Link key={c.interactionId} href={`/coaching/${c.interactionId}`} className={listLink}><p className="text-sm font-medium">{c.companyName ?? "Unlinked company"}</p><p className="mt-1 text-xs text-text-secondary">{c.overallScore}/10 · {new Date(c.date).toLocaleDateString()}</p></Link>) : <p className="py-3 text-sm text-text-secondary">{d ? "Process a call to build coaching history." : "Coaching unavailable."}</p>}
        </Section>
        <Section title="Recent calls" icon={FileText} href="/process">
          {d?.recentlyProcessedCalls.length ? d.recentlyProcessedCalls.map(c => <div key={c.interactionId} className="px-2 py-3"><p className="text-sm font-medium">{c.companyName ?? "Unlinked company"}</p><p className="mt-1 text-xs text-text-secondary">{new Date(c.occurredAt).toLocaleDateString()}</p></div>) : <p className="py-3 text-sm text-text-secondary">{d ? "No processed calls yet." : "Call history unavailable."}</p>}
        </Section>
      </div>
      <div className="mt-6 flex justify-end"><Link className={action} href="/emails/compose"><Mail size={16}/> Compose email</Link></div>
    </div>
  );
}

function Metric({ label, value, href, icon: Icon, tone }: { label: string; value?: number; href: string; icon: LucideIcon; tone: string }) {
  return <Link href={href} className="vanessa-panel vanessa-lift p-4">
    <div className="flex items-start justify-between gap-2"><div className={`rounded-xl p-2.5 ${tone}`}><Icon size={19}/></div><ArrowUpRight size={15} className="text-text-secondary"/></div>
    <p className="mt-3 text-3xl font-semibold tabular-nums">{value ?? "—"}</p><p className="mt-1 text-xs font-medium text-text-secondary sm:text-sm">{label}</p>
  </Link>;
}

function Section({ title, subtitle, icon: Icon, href, children }: { title: string; subtitle?: string; icon: LucideIcon; href?: string; children: React.ReactNode }) {
  return <section className="vanessa-panel p-4 sm:p-5">
    <div className="mb-4 flex items-start justify-between gap-2"><div><h2 className="flex items-center gap-2 text-base font-semibold"><Icon size={18} className="shrink-0 text-accent-primary"/>{title}</h2>{subtitle && <p className="mt-1 text-xs leading-relaxed text-text-secondary">{subtitle}</p>}</div>{href && <Link href={href} aria-label={`Open ${title}`} className="rounded-full border border-border p-2 text-text-secondary hover:text-accent-primary"><ArrowUpRight size={15}/></Link>}</div>
    {children}
  </section>;
}
