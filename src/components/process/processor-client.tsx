"use client";

import { useState, useTransition } from "react";
import { RotateCcw } from "lucide-react";
import { processCall } from "@/actions/process";
import { ProcessorForm } from "@/components/process/processor-form";
import { ProcessingProgress } from "@/components/process/processing-progress";
import { ProcessorResults } from "@/components/process/processor-results";
import { Button } from "@/components/ui/button";
import type { ProcessCallResult } from "@/types/process";

interface CompanyOption {
  id: string;
  name: string;
}
interface ContactOption {
  id: string;
  first_name: string;
  last_name: string | null;
  primary_company_id: string | null;
}

/**
 * Orchestrates the Universal Processor's three visual states (form →
 * processing → results), matching the wizard pattern established by
 * ImportWizard (Module 5). This is the ONLY client-side state for the
 * flow — everything it displays after submission is data that
 * processCall() already durably saved (Universal Processing Contract
 * Stage 6), so a page refresh never loses anything meaningful, only
 * the in-memory results view itself (which "Process another call"
 * intentionally clears anyway).
 */
export function ProcessorClient({
  companies,
  contacts,
}: {
  companies: CompanyOption[];
  contacts: ContactOption[];
}) {
  const [result, setResult] = useState<ProcessCallResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  function handleSubmit(input: {
    transcript: string;
    summary: string;
    company_id: string;
    contact_id: string | null;
  }) {
    setError(null);
    startTransition(async () => {
      const res = await processCall(input);
      if (!res.success) {
        setError(res.error);
        return;
      }
      setResult(res.data);
    });
  }

  if (isPending) {
    return <ProcessingProgress />;
  }

  if (result) {
    return (
      <div className="flex flex-col gap-4">
        <div className="flex justify-end">
          <Button variant="secondary" size="sm" onClick={() => setResult(null)}>
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            Process another call
          </Button>
        </div>
        <ProcessorResults result={result} />
      </div>
    );
  }

  return (
    <ProcessorForm
      companies={companies}
      contacts={contacts}
      onSubmit={handleSubmit}
      isPending={isPending}
      error={error}
    />
  );
}
