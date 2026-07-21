import type { Metadata } from "next";
import { listSavedSearches, getSearchHistory } from "@/actions/search";
import { SearchPageClient } from "@/components/search/search-page-client";

export const metadata: Metadata = { title: "Search — Vanessa" };

export default async function SearchPage() {
  const [savedResult, historyResult] = await Promise.all([listSavedSearches(), getSearchHistory()]);

  return (
    <div className="mx-auto max-w-3xl px-4 py-8 md:px-6">
      <h1 className="mb-6 text-xl font-bold text-text-primary">Search</h1>
      <SearchPageClient
        initialSavedSearches={savedResult.success ? savedResult.data : []}
        initialHistory={historyResult.success ? historyResult.data : []}
      />
    </div>
  );
}
