import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ChevronLeft } from "lucide-react";
import { getRelationshipDashboard, getRelationshipTimeline } from "@/actions/memory";
import { RelationshipDashboard } from "@/components/memory/relationship-dashboard";
import { RelationshipTimeline } from "@/components/memory/relationship-timeline";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ companyId: string }>;
}): Promise<Metadata> {
  const { companyId } = await params;
  const result = await getRelationshipDashboard(companyId);
  return { title: result.success ? `${result.data.companyName} — Vanessa` : "Relationship — Vanessa" };
}

export default async function RelationshipDetailPage({
  params,
}: {
  params: Promise<{ companyId: string }>;
}) {
  const { companyId } = await params;
  const [dashboardResult, timelineResult] = await Promise.all([
    getRelationshipDashboard(companyId),
    getRelationshipTimeline(companyId, 1, 25),
  ]);

  if (!dashboardResult.success) {
    if (dashboardResult.code === "NOT_FOUND") notFound();
    return (
      <div className="mx-auto max-w-4xl px-4 py-8 md:px-6">
        <div className="rounded-[8px] border border-danger/30 bg-danger/5 p-6 text-sm text-danger">
          {dashboardResult.error}
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-4xl px-4 py-8 md:px-6">
      <Link href="/relationships" className="mb-4 flex items-center gap-1 text-sm text-text-secondary hover:text-text-primary">
        <ChevronLeft className="h-4 w-4" aria-hidden="true" />
        All relationships
      </Link>

      <h1 className="mb-6 text-xl font-bold text-text-primary">{dashboardResult.data.companyName}</h1>

      <div className="flex flex-col gap-8">
        <RelationshipDashboard data={dashboardResult.data} />

        <section>
          <h2 className="mb-3 text-sm font-semibold text-text-primary">Timeline</h2>
          {timelineResult.success ? (
            <RelationshipTimeline events={timelineResult.data.events} />
          ) : (
            <p className="text-sm text-danger">{timelineResult.error}</p>
          )}
        </section>
      </div>
    </div>
  );
}
