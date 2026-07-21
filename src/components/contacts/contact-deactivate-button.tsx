"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { deleteContact } from "@/actions/contacts";
import { Button } from "@/components/ui/button";
import { FormError } from "@/components/ui/form-error";

/** Mirrors CompanyDeactivateButton's two-step inline confirm (Module 3). */
export function ContactDeactivateButton({ contactId }: { contactId: string }) {
  const router = useRouter();
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  function handleDeactivate() {
    setError(null);
    startTransition(async () => {
      const result = await deleteContact(contactId);
      if (!result.success) {
        setError(result.error);
        return;
      }
      router.push("/contacts");
      router.refresh();
    });
  }

  if (!confirming) {
    return (
      <Button variant="secondary" size="sm" onClick={() => setConfirming(true)}>
        Remove contact
      </Button>
    );
  }

  return (
    <div className="flex flex-col items-end gap-2">
      <div className="flex items-center gap-2">
        <span className="text-sm text-text-secondary">Remove from your list?</span>
        <Button variant="danger" size="sm" isLoading={isPending} onClick={handleDeactivate}>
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
