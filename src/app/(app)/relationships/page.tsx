import type { Metadata } from "next";
import Link from "next/link";
import { Search } from "lucide-react";
import { getMemoryInsights } from "@/actions/memory";
import { createClient } from "@/lib/supabase/server";
import { MemoryInsights } from "@/components/memory/memory-insights";
import { Button } from "@/components/ui/button";

export const metadata: Metadata = { title: "Relationships — Vanessa" };

export default async function RelationshipsPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const [insightsResult, companiesResult] = await Promise.all([
    getMemoryInsights(),
    user
      ? supabase
          .from("companies")
          .select("id, name, ai_relationship_score")
          .eq("user_id", user.id)
          .eq("is_active", true)
          .order("updated_at", { ascending: false })
          .limit(20)
      : Promise.resolve({ data: [] as { id: string; name: string; ai_relationship_score: number | null }[] }),
  ]);

  const companies = companiesResult.data ?? [];

  return (
    <div className="mx-auto max-w-5xl px-4 py-8 md:px-6">
      <div className="mb-6 flex items-center justify-between">
        <h1 className="text-xl font-bold text-text-primary">Relationships</h1>
        <Link href="/relationships/search">
          <Button size="sm" variant="secondary">
            <Search className="h-4 w-4" aria-hidden="true" />
            Search memory
          </Button>
        </Link>
      </div>

      <section className="mb-8">
        <h2 className="mb-3 text-sm font-semibold text-text-primary">Insights</h2>
        {insightsResult.success ? (
          <MemoryInsights insights={insightsResult.data} />
        ) : (
          <p className="text-sm text-danger">{insightsResult.error}</p>
        )}
      </section>

      <section>
        <h2 className="mb-3 text-sm font-semibold text-text-primary">Companies</h2>
        {companies.length === 0 ? (
          <p className="text-sm text-text-secondary">No companies yet.</p>
        ) : (
          <div className="grid gap-2 sm:grid-cols-2">
            {companies.map((c) => (
              <Link
                key={c.id}
                href={`/relationships/${c.id}`}
                className="flex items-center justify-between rounded-[8px] border border-border bg-surface p-4 hover:border-accent-primary/50"
              >
                <span className="text-sm font-medium text-text-primary">{c.name}</span>
                {c.ai_relationship_score !== null && (
                  <span className="rounded-full bg-accent-primary/15 px-2.5 py-1 text-xs font-medium text-accent-primary">
                    {c.ai_relationship_score}
                  </span>
                )}
              </Link>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
