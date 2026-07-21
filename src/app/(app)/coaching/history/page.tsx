import type { Metadata } from "next";
import { getCoachingHistory } from "@/actions/coaching";
import { CoachingHistory } from "@/components/coaching/coaching-history";

export const metadata: Metadata = { title: "Coaching history — Vanessa" };

export default async function CoachingHistoryPage() {
  const result = await getCoachingHistory({ page: 1, pageSize: 20 });
  const reports = result.success ? result.data.reports : [];
  const total = result.success ? result.data.total : 0;

  return (
    <div className="mx-auto max-w-5xl px-4 py-8 md:px-6">
      <h1 className="mb-6 text-xl font-bold text-text-primary">Coaching history</h1>
      {!result.success ? (
        <div className="rounded-[8px] border border-danger/30 bg-danger/5 p-6 text-sm text-danger">
          {result.error}
        </div>
      ) : (
        <CoachingHistory initialReports={reports} initialTotal={total} />
      )}
    </div>
  );
}
