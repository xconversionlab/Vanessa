import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ChevronLeft } from "lucide-react";
import { getCoachingDetail } from "@/actions/coaching";
import { Scorecard } from "@/components/coaching/scorecard";
import { PersonalImprovement } from "@/components/coaching/personal-improvement";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ interactionId: string }>;
}): Promise<Metadata> {
  const { interactionId } = await params;
  const result = await getCoachingDetail(interactionId);
  const name = result.success ? result.data.report.companyName ?? "Call" : "Coaching report";
  return { title: `${name} coaching — Vanessa` };
}

export default async function CoachingDetailPage({
  params,
}: {
  params: Promise<{ interactionId: string }>;
}) {
  const { interactionId } = await params;
  const result = await getCoachingDetail(interactionId);

  if (!result.success) {
    if (result.code === "NOT_FOUND") notFound();
    return (
      <div className="mx-auto max-w-4xl px-4 py-8 md:px-6">
        <div className="rounded-[8px] border border-danger/30 bg-danger/5 p-6 text-sm text-danger">
          {result.error}
        </div>
      </div>
    );
  }

  const { report, improvement } = result.data;

  return (
    <div className="mx-auto max-w-4xl px-4 py-8 md:px-6">
      <Link href="/coaching/history" className="mb-4 flex items-center gap-1 text-sm text-text-secondary hover:text-text-primary">
        <ChevronLeft className="h-4 w-4" aria-hidden="true" />
        Back to history
      </Link>

      <h1 className="mb-6 text-xl font-bold text-text-primary">
        {report.companyName ?? "Call"} coaching report
      </h1>

      <div className="flex flex-col gap-8">
        <Scorecard report={report} />

        {improvement && (
          <section>
            <h2 className="mb-3 text-sm font-semibold text-text-primary">Personal improvement</h2>
            <PersonalImprovement improvement={improvement} />
          </section>
        )}
      </div>
    </div>
  );
}
