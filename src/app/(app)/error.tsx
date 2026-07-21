"use client";

import { useEffect } from "react";
import { AlertTriangle } from "lucide-react";
import { Button } from "@/components/ui/button";

/**
 * Shared error boundary for every authenticated route (Next.js App
 * Router convention — must be a Client Component). Catches unhandled
 * exceptions in Server Components (e.g. a transient network error
 * talking to Supabase) with a recoverable, branded state instead of
 * Next.js's default unstyled error page.
 */
export default function AppError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    // Client-side console only — no PII, no stack trace sent anywhere.
    // This does not replace server-side error logging/monitoring,
    // which is out of scope for Phase 1 (docs/Deployment.md).
    console.error(error);
  }, [error]);

  return (
    <div className="flex h-full min-h-[50vh] flex-col items-center justify-center gap-3 px-4 text-center">
      <AlertTriangle className="h-8 w-8 text-danger" aria-hidden="true" />
      <p className="text-sm font-medium text-text-primary">Something went wrong.</p>
      <p className="max-w-sm text-sm text-text-secondary">
        This page hit an unexpected error. Try again, or head back to the dashboard.
      </p>
      <div className="flex gap-2">
        <Button size="sm" onClick={reset}>
          Try again
        </Button>
        <Button size="sm" variant="secondary" onClick={() => (window.location.href = "/dashboard")}>
          Dashboard
        </Button>
      </div>
    </div>
  );
}
