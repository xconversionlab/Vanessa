"use client";

import { useState, useTransition, useMemo } from "react";
import { Star, Copy, Trash2, Plus, Search } from "lucide-react";
import { createEmailTemplate, updateEmailTemplate, deleteEmailTemplate, duplicateEmailTemplate } from "@/actions/email";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { FormError } from "@/components/ui/form-error";
import { cn } from "@/lib/utils/cn";
import type { EmailTemplate } from "@/types/email";

/** Templates CRUD (Module 8): folders, categories, search, favorites,
 * duplicate, version history (via parent_template_id chain). */
export function TemplateManager({ templates: initialTemplates }: { templates: EmailTemplate[] }) {
  const [templates, setTemplates] = useState(initialTemplates);
  const [search, setSearch] = useState("");
  const [editing, setEditing] = useState<EmailTemplate | "new" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const filtered = useMemo(() => {
    if (!search.trim()) return templates;
    const q = search.toLowerCase();
    return templates.filter((t) => t.name.toLowerCase().includes(q) || t.subject.toLowerCase().includes(q));
  }, [templates, search]);

  function handleToggleFavorite(t: EmailTemplate) {
    setError(null);
    startTransition(async () => {
      const result = await updateEmailTemplate(t.id, { is_favorite: !t.is_favorite });
      if (!result.success) {
        setError(result.error);
        return;
      }
      setTemplates((prev) => prev.map((x) => (x.id === t.id ? result.data : x)));
    });
  }

  function handleDuplicate(t: EmailTemplate) {
    setError(null);
    startTransition(async () => {
      const result = await duplicateEmailTemplate(t.id);
      if (!result.success) {
        setError(result.error);
        return;
      }
      setTemplates((prev) => [result.data, ...prev]);
    });
  }

  function handleDelete(t: EmailTemplate) {
    setError(null);
    startTransition(async () => {
      const result = await deleteEmailTemplate(t.id);
      if (!result.success) {
        setError(result.error);
        return;
      }
      setTemplates((prev) => prev.filter((x) => x.id !== t.id));
    });
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center gap-3">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-text-secondary" aria-hidden="true" />
          <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search templates…" className="pl-9" />
        </div>
        <Button size="sm" onClick={() => setEditing("new")}>
          <Plus className="h-4 w-4" aria-hidden="true" />
          New template
        </Button>
      </div>

      {editing && (
        <TemplateForm
          template={editing === "new" ? null : editing}
          onCancel={() => setEditing(null)}
          onSaved={(t) => {
            setTemplates((prev) => (editing === "new" ? [t, ...prev] : prev.map((x) => (x.id === t.id ? t : x))));
            setEditing(null);
          }}
        />
      )}

      <FormError message={error} />

      {filtered.length === 0 ? (
        <p className="py-8 text-center text-sm text-text-secondary">No templates yet.</p>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2">
          {filtered.map((t) => (
            <div key={t.id} className="flex flex-col gap-2 rounded-[8px] border border-border bg-surface p-4">
              <div className="flex items-start justify-between">
                <button onClick={() => setEditing(t)} className="text-left">
                  <p className="font-medium text-text-primary">{t.name}</p>
                  <p className="text-sm text-text-secondary">{t.subject}</p>
                </button>
                <button
                  onClick={() => handleToggleFavorite(t)}
                  disabled={isPending}
                  aria-label={t.is_favorite ? `Remove "${t.name}" from favorites` : `Mark "${t.name}" as favorite`}
                >
                  <Star
                    className={cn("h-4 w-4", t.is_favorite ? "fill-warning text-warning" : "text-text-secondary")}
                    aria-hidden="true"
                  />
                </button>
              </div>
              {t.category && (
                <span className="w-fit rounded-full bg-surface-elevated px-2 py-0.5 text-xs text-text-secondary">
                  {t.category}
                </span>
              )}
              <div className="flex gap-2">
                <Button size="sm" variant="ghost" onClick={() => handleDuplicate(t)} disabled={isPending}>
                  <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                  Duplicate
                </Button>
                <Button size="sm" variant="ghost" onClick={() => handleDelete(t)} disabled={isPending}>
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  Delete
                </Button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function TemplateForm({
  template,
  onCancel,
  onSaved,
}: {
  template: EmailTemplate | null;
  onCancel: () => void;
  onSaved: (t: EmailTemplate) => void;
}) {
  const [name, setName] = useState(template?.name ?? "");
  const [folder, setFolder] = useState(template?.folder ?? "");
  const [subject, setSubject] = useState(template?.subject ?? "");
  const [body, setBody] = useState(template?.body ?? "");
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  function handleSave() {
    setError(null);
    startTransition(async () => {
      const input = { name, folder: folder || null, subject, body };
      const result = template ? await updateEmailTemplate(template.id, input) : await createEmailTemplate(input);
      if (!result.success) {
        setError(result.error);
        return;
      }
      onSaved(result.data);
    });
  }

  return (
    <div className="flex flex-col gap-3 rounded-[8px] border border-accent-primary/30 bg-surface p-4">
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="tpl-name">Name</Label>
          <Input id="tpl-name" value={name} onChange={(e) => setName(e.target.value)} required />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="tpl-folder">Folder (optional)</Label>
          <Input id="tpl-folder" value={folder} onChange={(e) => setFolder(e.target.value)} />
        </div>
      </div>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="tpl-subject">Subject</Label>
        <Input id="tpl-subject" value={subject} onChange={(e) => setSubject(e.target.value)} required />
      </div>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="tpl-body">
          Body — use {"{{contact_name}}"}, {"{{company_name}}"}, {"{{relationship_score}}"},{" "}
          {"{{last_interaction}}"}, {"{{owner_name}}"}
        </Label>
        <textarea
          id="tpl-body"
          value={body}
          onChange={(e) => setBody(e.target.value)}
          rows={8}
          className="rounded-[8px] border border-border bg-surface px-3 py-2 font-mono text-sm text-text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-primary"
        />
      </div>
      <FormError message={error} />
      <div className="flex gap-2">
        <Button size="sm" onClick={handleSave} isLoading={isPending} disabled={!name || !subject || !body}>
          Save
        </Button>
        <Button size="sm" variant="ghost" onClick={onCancel} disabled={isPending}>
          Cancel
        </Button>
      </div>
    </div>
  );
}
