"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Sparkles, Send, Save, Smartphone, Monitor, FileText } from "lucide-react";
import {
  createEmailDraft,
  updateEmailDraft,
  generateEmailDraft,
  approveAndQueueEmail,
  applyEmailTemplate,
} from "@/actions/email";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { FormError } from "@/components/ui/form-error";
import { htmlToPlainTextPreview } from "@/lib/email/sanitize-client";
import { EMAIL_TYPES } from "@/lib/ai/schemas/email-composer";
import { cn } from "@/lib/utils/cn";
import type { Email } from "@/types/email";
import type { EmailTemplate } from "@/types/email";

const EMAIL_TYPE_LABELS: Record<string, string> = {
  introduction: "Introduction",
  follow_up: "Follow-up",
  meeting_request: "Meeting request",
  thank_you: "Thank-you",
  cold_outreach: "Cold outreach",
  relationship_follow_up: "Relationship follow-up",
  recruiting: "Recruiting",
  proposal_follow_up: "Proposal follow-up",
  re_engagement: "Re-engagement",
  custom: "Custom",
};

type PreviewMode = "desktop" | "mobile" | "plain";

/**
 * The email composer (Module 8). Draft → AI Assist → Approval, in one
 * component — mirrors ImportWizard's (Module 5) and ProcessorClient's
 * (Module 7) established wizard pattern: distinct visual states driven
 * by one piece of client state, not a multi-route flow.
 */
export function EmailComposer({
  companyId,
  contactId,
  contactEmail,
  contactName,
  templates,
}: {
  companyId: string;
  contactId: string | null;
  contactEmail: string | null;
  contactName: string | null;
  templates: EmailTemplate[];
}) {
  const router = useRouter();
  const [email, setEmail] = useState<Email | null>(null);
  const [subject, setSubject] = useState("");
  const [body, setBody] = useState("");
  const [toEmail, setToEmail] = useState(contactEmail ?? "");
  const [emailType, setEmailType] = useState<string>("follow_up");
  const [customInstructions, setCustomInstructions] = useState("");
  const [selectedTemplateId, setSelectedTemplateId] = useState("");
  const [preview, setPreview] = useState<PreviewMode | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const [isQueued, setIsQueued] = useState(false);

  function handleUseTemplate(templateId: string) {
    setSelectedTemplateId(templateId);
    if (!templateId) return;
    setError(null);
    startTransition(async () => {
      const result = await applyEmailTemplate(templateId, companyId, contactId);
      if (!result.success) {
        setError(result.error);
        return;
      }
      setSubject(result.data.subject);
      setBody(result.data.body);
    });
  }

  function handleGenerate() {
    setError(null);
    startTransition(async () => {
      const result = await generateEmailDraft({
        company_id: companyId,
        contact_id: contactId,
        email_type: emailType,
        custom_instructions: emailType === "custom" ? customInstructions : undefined,
      });
      if (!result.success) {
        setError(result.error);
        return;
      }
      setEmail(result.data);
      setSubject(result.data.subject ?? "");
      setBody(result.data.body);
      if (result.data.to_email) setToEmail(result.data.to_email);
    });
  }

  function handleSaveDraft() {
    setError(null);
    startTransition(async () => {
      const input = {
        company_id: companyId,
        contact_id: contactId,
        to_email: toEmail,
        to_name: contactName,
        subject,
        body,
      };
      const result = email
        ? await updateEmailDraft(email.id, input)
        : await createEmailDraft(input);
      if (!result.success) {
        setError(result.error);
        return;
      }
      setEmail(result.data);
    });
  }

  function handleApproveAndQueue() {
    setError(null);
    startTransition(async () => {
      // Save latest edits first, then queue.
      const saveInput = { company_id: companyId, contact_id: contactId, to_email: toEmail, to_name: contactName, subject, body };
      const saveResult = email ? await updateEmailDraft(email.id, saveInput) : await createEmailDraft(saveInput);
      if (!saveResult.success) {
        setError(saveResult.error);
        return;
      }
      const queueResult = await approveAndQueueEmail(saveResult.data.id);
      if (!queueResult.success) {
        setError(queueResult.error);
        return;
      }
      setEmail(queueResult.data);
      setIsQueued(true);
      router.refresh();
    });
  }

  if (isQueued) {
    return (
      <div className="flex flex-col items-center gap-3 rounded-[8px] border border-success/30 bg-success/5 p-8 text-center">
        <Send className="h-6 w-6 text-success" aria-hidden="true" />
        <p className="text-sm font-medium text-text-primary">Email queued for sending</p>
        <p className="text-sm text-text-secondary">
          It&apos;ll go out within the next few minutes and appear on the timeline.
        </p>
        <Button
          size="sm"
          variant="secondary"
          onClick={() => {
            setIsQueued(false);
            setEmail(null);
            setSubject("");
            setBody("");
          }}
        >
          Compose another
        </Button>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      {templates.length > 0 && (
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="template">Start from a template (optional)</Label>
          <select
            id="template"
            value={selectedTemplateId}
            onChange={(e) => handleUseTemplate(e.target.value)}
            className="h-10 rounded-[8px] border border-border bg-surface px-3 text-sm text-text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-primary"
          >
            <option value="">Write from scratch</option>
            {templates.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </select>
          <p className="text-xs text-text-secondary">
            Fills in the subject and body with {"{{contact_name}}"}, {"{{company_name}}"}, etc. resolved to
            real values — you can still edit before sending.
          </p>
        </div>
      )}

      <div className="flex flex-col gap-3 rounded-[8px] border border-ai/30 bg-ai/5 p-4">
        <div className="flex items-center gap-2">
          <Sparkles className="h-4 w-4 text-ai" aria-hidden="true" />
          <span className="text-sm font-medium text-text-primary">AI assist</span>
        </div>
        <div className="grid gap-3 sm:grid-cols-[1fr_auto]">
          <select
            value={emailType}
            onChange={(e) => setEmailType(e.target.value)}
            className="h-10 rounded-[8px] border border-border bg-surface px-3 text-sm text-text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-primary"
          >
            {EMAIL_TYPES.map((t) => (
              <option key={t} value={t}>
                {EMAIL_TYPE_LABELS[t]}
              </option>
            ))}
          </select>
          <Button type="button" onClick={handleGenerate} isLoading={isPending} variant="secondary">
            Generate draft
          </Button>
        </div>
        {emailType === "custom" && (
          <textarea
            value={customInstructions}
            onChange={(e) => setCustomInstructions(e.target.value)}
            rows={2}
            placeholder="Tell Vanessa what this email should say…"
            className="rounded-[8px] border border-border bg-surface px-3 py-2 text-sm text-text-primary placeholder:text-text-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-primary"
          />
        )}
      </div>

      <div className="flex flex-col gap-1.5">
        <Label htmlFor="to_email">To</Label>
        <Input id="to_email" type="email" value={toEmail} onChange={(e) => setToEmail(e.target.value)} required />
      </div>

      <div className="flex flex-col gap-1.5">
        <Label htmlFor="subject">Subject</Label>
        <Input id="subject" value={subject} onChange={(e) => setSubject(e.target.value)} required />
      </div>

      <div className="flex flex-col gap-1.5">
        <div className="flex items-center justify-between">
          <Label htmlFor="body">Body</Label>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => setPreview(preview === "desktop" ? null : "desktop")}
              className={cn("rounded p-1.5", preview === "desktop" ? "bg-accent-primary/15 text-accent-primary" : "text-text-secondary")}
              title="Desktop preview"
            >
              <Monitor className="h-4 w-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => setPreview(preview === "mobile" ? null : "mobile")}
              className={cn("rounded p-1.5", preview === "mobile" ? "bg-accent-primary/15 text-accent-primary" : "text-text-secondary")}
              title="Mobile preview"
            >
              <Smartphone className="h-4 w-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => setPreview(preview === "plain" ? null : "plain")}
              className={cn("rounded p-1.5", preview === "plain" ? "bg-accent-primary/15 text-accent-primary" : "text-text-secondary")}
              title="Plain text preview"
            >
              <FileText className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        {preview ? (
          <div
            className={cn(
              "rounded-[8px] border border-border bg-white p-4 text-sm text-black",
              preview === "mobile" && "mx-auto max-w-sm"
            )}
          >
            {preview === "plain" ? (
              <pre className="whitespace-pre-wrap font-sans">{htmlToPlainTextPreview(body)}</pre>
            ) : (
              // Sandboxed iframe (final review hardening): the body can
              // be AI-generated from untrusted transcript content, so it
              // must never execute in the app's origin. sandbox with no
              // allow-scripts blocks all JS; srcDoc renders the HTML
              // visually identically to the old dangerouslySetInnerHTML.
              <iframe
                title="Email preview"
                sandbox=""
                srcDoc={body}
                className="h-64 w-full border-0 bg-white"
              />
            )}
          </div>
        ) : (
          <textarea
            id="body"
            value={body}
            onChange={(e) => setBody(e.target.value)}
            rows={12}
            placeholder="Write the email, or generate a draft above…"
            className="rounded-[8px] border border-border bg-surface px-3 py-2 font-mono text-sm text-text-primary placeholder:text-text-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-primary"
          />
        )}
      </div>

      <FormError message={error} />

      <div className="flex gap-3">
        <Button type="button" variant="secondary" onClick={handleSaveDraft} isLoading={isPending}>
          <Save className="h-4 w-4" aria-hidden="true" />
          Save draft
        </Button>
        <Button
          type="button"
          onClick={handleApproveAndQueue}
          isLoading={isPending}
          disabled={!toEmail || !subject || !body}
        >
          <Send className="h-4 w-4" aria-hidden="true" />
          Approve &amp; send
        </Button>
      </div>
    </div>
  );
}
