import type { Metadata } from "next";
import { searchRelationshipMemory } from "@/actions/memory";
import { RelationshipSearch } from "@/components/memory/relationship-search";

export const metadata: Metadata = { title: "Search relationship memory — Vanessa" };

export default async function RelationshipSearchPage() {
  const result = await searchRelationshipMemory({ page: 1, pageSize: 20 });
  const results = result.success ? result.data.interactions : [];
  const total = result.success ? result.data.total : 0;

  return (
    <div className="mx-auto max-w-3xl px-4 py-8 md:px-6">
      <h1 className="mb-6 text-xl font-bold text-text-primary">Search relationship memory</h1>
      {!result.success ? (
        <div className="rounded-[8px] border border-danger/30 bg-danger/5 p-6 text-sm text-danger">
          {result.error}
        </div>
      ) : (
        <RelationshipSearch initialResults={results} initialTotal={total} />
      )}
    </div>
  );
}
