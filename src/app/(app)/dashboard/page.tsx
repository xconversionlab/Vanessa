import type { Metadata } from "next";
import Link from "next/link";
import {
  Clock, MessageCircle, Search as SearchIcon, GraduationCap, AlertTriangle,
  Phone, Mail, Zap, FileText, Building2, BarChart3,
} from "lucide-react";
import { getCommandCenterData, getPipelineSummary } from "@/actions/search";
import { getTodaysBrief } from "@/actions/daily-brief";
import { Button } from "@/components/ui/button";
import { DailyBriefCard } from "@/components/dashboard/daily-brief-card";
import { FollowUpItem } from "@/components/dashboard/follow-up-item";
import { PipelineSummary } from "@/components/dashboard/pipeline-summary";

export const metadata: Metadata = { title: "Annie's Overview — Vanessa" };

/**
 * Command Center (Module 12, DL-027) — the default landing page. Every
 * section here is deterministic (zero executeAgent() calls), reusing
 * already-computed data from Modules 7-11. This replaces the Module
 * 1-era honest placeholder now that the modules it depended on exist.
 */
export default async function DashboardPage() {
  const [dataResult, briefResult, pipelineResult] = await Promise.all([
    getCommandCenterData(),
    getTodaysBrief(),
    getPipelineSummary(),
  ]);

  if (!dataResult.success) {
    return (
      <div className="mx-auto max-w-5xl px-4 py-8 md:px-6">
        <p className="mb-1 text-xs font-medium uppercase tracking-wider text-text-secondary">
          Annie&apos;s Overview
        </p>
        <h1 className="text-2xl font-semibold tracking-tight text-text-primary">
          Hey Annie
        </h1>
        <p className="mt-2 text-sm text-danger">{dataResult.error}</p>
      </div>
    );
  }

  const d = dataResult.data;
  const hasAnyData =
    d.todaysPriorities.length > 0 || d.upcomingFollowUps.length > 0 || d.outstandingPromises.length > 0 ||
    d.recentlyProcessedCalls.length > 0 || d.relationshipAlerts.length > 0 ||
    d.recentCoaching.length > 0 || (pipelineResult.success && pipelineResult.data.length > 0);

  return (
    <div className="mx-auto max-w-5xl px-4 py-8 md:px-6">
      <div className="mb-6">
        <p className="mb-1 text-xs font-medium uppercase tracking-wider text-text-secondary">
          Annie&apos;s Overview
        </p>
        <h1 className="text-2xl font-semibold tracking-tight text-text-primary">
          Hey Annie
        </h1>
        <p className="mt-1 text-sm text-text-secondary">
          Here&apos;s what needs your attention today.
        </p>
      </div>

      <div className="mb-8 flex flex-wrap gap-2">
        <Link href="/process"><Button size="sm"><Phone className="h-3.5 w-3.5" aria-hidden="true" />Process a call</Button></Link>
        <Link href="/companies/new"><Button size="sm" variant="secondary"><Building2 className="h-3.5 w-3.5" aria-hidden="true" />Add company</Button></Link>
        <Link href="/emails/compose"><Button size="sm" variant="secondary"><Mail className="h-3.5 w-3.5" aria-hidden="true" />Compose email</Button></Link>
        <Link href="/search"><Button size="sm" variant="secondary"><SearchIcon className="h-3.5 w-3.5" aria-hidden="true" />Search</Button></Link>
      </div>

      {pipelineResult.success && (
        <div className="mb-6 grid grid-cols-2 gap-3">
          <Link href="/companies" className="rounded-[8px] border border-border bg-surface p-4"><p className="text-sm text-text-secondary">Active companies</p><p className="text-2xl font-semibold text-text-primary">{pipelineResult.data.reduce((total, stage) => total + stage.count, 0)}</p></Link>
          <Link href="/leads" className="rounded-[8px] border border-border bg-surface p-4"><p className="text-sm text-text-secondary">New leads</p><p className="text-2xl font-semibold text-text-primary">{pipelineResult.data.find((stage) => stage.stage === "raw")?.count ?? 0}</p></Link>
        </div>
      )}
      <div className="mb-8">
        <DailyBriefCard initialBrief={briefResult.success ? briefResult.data : null} />
      </div>

      {!hasAnyData ? (
        <div className="flex flex-col items-center gap-3 rounded-[8px] border border-border bg-surface py-16 text-center">
          <p className="text-text-primary">Nothing needs attention yet.</p>
          <p className="max-w-sm text-sm text-text-secondary">
            Process a call, and this page fills in with your priorities, follow-ups, and outstanding promises automatically.
          </p>
        </div>
      ) : (
        <div className="grid gap-6 lg:grid-cols-2">
          {d.todaysPriorities.length > 0 && (
            <Section title="Today's priorities" icon={Zap}>
              {d.todaysPriorities.map((p, i) => (
                <Link key={i} href={`/companies/${p.companyId}`} className="block rounded-[6px] p-2 hover:bg-surface-elevated">
                  <p className="text-sm font-medium text-text-primary">{p.companyName}</p>
                  <p className="text-xs text-text-secondary">{p.reason}</p>
                </Link>
              ))}
            </Section>
          )}

          {d.upcomingFollowUps.length > 0 && (
            <Section title="Upcoming follow-ups" icon={Clock}>
              {d.upcomingFollowUps.map((f) => (
                <FollowUpItem key={f.id} id={f.id} title={f.title} companyName={f.companyName} dueDate={f.dueDate} />
              ))}
            </Section>
          )}

          {d.outstandingPromises.length > 0 && (
            <Section title="Outstanding promises" icon={MessageCircle}>
              {d.outstandingPromises.map((p) => (
                <div key={p.id} className="p-2">
                  <p className="text-sm text-text-primary">{p.text}</p>
                  <p className="text-xs text-text-secondary">{p.companyName ?? "—"} · {p.direction}</p>
                </div>
              ))}
            </Section>
          )}

          {d.relationshipAlerts.length > 0 && (
            <Section title="Relationship alerts" icon={AlertTriangle}>
              {d.relationshipAlerts.map((r) => (
                <Link key={r.companyId} href={`/relationships/${r.companyId}`} className="block rounded-[6px] p-2 hover:bg-surface-elevated">
                  <p className="text-sm text-text-primary">{r.companyName}</p>
                  <p className="text-xs text-text-secondary">{r.daysSinceLastContact} days since last contact</p>
                </Link>
              ))}
            </Section>
          )}

          {d.recentCoaching.length > 0 && (
            <Section title="Recent coaching" icon={GraduationCap}>
              {d.recentCoaching.map((c) => (
                <Link key={c.interactionId} href={`/coaching/${c.interactionId}`} className="block rounded-[6px] p-2 hover:bg-surface-elevated">
                  <p className="text-sm text-text-primary">{c.companyName ?? "—"}</p>
                  <p className="text-xs text-text-secondary">{c.overallScore}/10 · {new Date(c.date).toLocaleDateString()}</p>
                </Link>
              ))}
            </Section>
          )}

          {d.recentlyProcessedCalls.length > 0 && (
            <Section title="Recently processed calls" icon={FileText}>
              {d.recentlyProcessedCalls.map((c) => (
                <div key={c.interactionId} className="p-2">
                  <p className="text-sm text-text-primary">{c.companyName ?? "—"}</p>
                  <p className="text-xs text-text-secondary">{new Date(c.occurredAt).toLocaleDateString()}</p>
                </div>
              ))}
            </Section>
          )}

          {pipelineResult.success && pipelineResult.data.length > 0 && (
            <Section title="Pipeline summary" icon={BarChart3}>
              <div className="p-2">
                <PipelineSummary stages={pipelineResult.data} />
              </div>
            </Section>
          )}
        </div>
      )}
    </div>
  );
}

function Section({ title, icon: Icon, children }: { title: string; icon: React.ComponentType<{ className?: string }>; children: React.ReactNode }) {
  return (
    <section className="rounded-[8px] border border-border bg-surface p-4">
      <h2 className="mb-2 flex items-center gap-1.5 text-sm font-semibold text-text-primary">
        <Icon className="h-4 w-4 text-accent-primary" aria-hidden="true" />
        {title}
      </h2>
      <div className="flex flex-col divide-y divide-border">{children}</div>
    </section>
  );
}
