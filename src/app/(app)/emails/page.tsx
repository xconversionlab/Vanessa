import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { FileText, Plus } from "lucide-react";
import { searchEmails, getEmailAnalytics } from "@/actions/email";
import { EmailAnalyticsDashboard } from "@/components/email/email-analytics";
import { EmailList } from "@/components/email/email-list";
import { ProcessQueueButton } from "@/components/email/process-queue-button";
import { Button } from "@/components/ui/button";

export const metadata: Metadata = { title: "Emails — Vanessa" };

async function EmailsContent() {
  const [emailsResult, analyticsResult] = await Promise.all([searchEmails({}), getEmailAnalytics()]);

  return (
    <div className="flex flex-col gap-8">
      {analyticsResult.success && <EmailAnalyticsDashboard analytics={analyticsResult.data} />}

      {emailsResult.success ? (
        <EmailList emails={emailsResult.data} />
      ) : (
        <p className="text-sm text-danger">{emailsResult.error}</p>
      )}
    </div>
  );
}

export default function EmailsPage() {
  return (
    <div className="mx-auto max-w-6xl px-4 py-8 md:px-6">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-xl font-bold text-text-primary">Emails</h1>
        <div className="flex flex-wrap items-center gap-2">
          <ProcessQueueButton />
          <Link href="/emails/templates">
            <Button size="sm" variant="secondary">
              <FileText className="h-4 w-4" aria-hidden="true" />
              Templates
            </Button>
          </Link>
          <Link href="/emails/compose">
            <Button size="sm">
              <Plus className="h-4 w-4" aria-hidden="true" />
              Compose
            </Button>
          </Link>
        </div>
      </div>

      <Suspense fallback={<div className="py-16 text-center text-text-secondary">Loading…</div>}>
        <EmailsContent />
      </Suspense>
    </div>
  );
}
