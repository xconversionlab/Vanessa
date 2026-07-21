"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { deleteCompany } from "@/actions/companies";
import { Button } from "@/components/ui/button";
import { FormError } from "@/components/ui/form-error";

/**
 * Two-step inline confirmation rather than a native window.confirm() or
 * a full modal — matches Vanessa's calm/minimal UX register (Section
 * 13's "premium, minimal" tone) without adding a modal component for a
 * single-use case this early in the build.
 */
export function CompanyDeactivateButton({ companyId }: { companyId: string }) {
  const router = useRouter();
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  function handleDeactivate() {
    setError(null);
    startTransition(async () => {
      const result = await deleteCompany(companyId);
      if (!result.success) {
        setError(result.error);
        return;
      }
      router.push("/companies");
      router.refresh();
    });
  }

  if (!confirming) {
    return (
      <Button variant="secondary" size="sm" onClick={() => setConfirming(true)}>
        Remove company
      </Button>
    );
  }

  return (
    <div className="flex flex-col items-end gap-2">
      <div className="flex items-center gap-2">
        <span className="text-sm text-text-secondary">Remove from your list?</span>
        <Button
          variant="danger"
          size="sm"
          isLoading={isPending}
          onClick={handleDeactivate}
        >
          Confirm
        </Button>
        <Button
          variant="ghost"
          size="sm"
          onClick={() => setConfirming(false)}
          disabled={isPending}
        >
          Cancel
        </Button>
      </div>
      <FormError message={error} />
    </div>
  );
}
