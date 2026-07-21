"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { createCompany, updateCompany } from "@/actions/companies";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { FormError } from "@/components/ui/form-error";
import { COMPANY_TYPE_LABELS } from "@/types/company";
import type { Company } from "@/types/company";

/**
 * One form, two modes. Editing passes `company`; creating omits it.
 * Both paths go through the same field set and the same Zod schema
 * server-side (companyCreateSchema / companyUpdateSchema), so validation
 * never drifts between "add" and "edit".
 */
export function CompanyForm({ company }: { company?: Company }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const isEdit = Boolean(company);

  function handleSubmit(formData: FormData) {
    setError(null);

    const input = {
      name: formData.get("name"),
      company_type: formData.get("company_type"),
      dot_number: formData.get("dot_number"),
      fleet_size: formData.get("fleet_size"),
      phone: formData.get("phone"),
      email: formData.get("email"),
      website: formData.get("website"),
      address_line1: formData.get("address_line1"),
      city: formData.get("city"),
      state: formData.get("state"),
      zip: formData.get("zip"),
      owner_name: formData.get("owner_name"),
      has_internal_recruiter: formData.get("has_internal_recruiter") === "true"
        ? true
        : formData.get("has_internal_recruiter") === "false"
          ? false
          : null,
      currently_hiring: formData.get("currently_hiring") === "true"
        ? true
        : formData.get("currently_hiring") === "false"
          ? false
          : null,
      notes: formData.get("notes"),
    };

    startTransition(async () => {
      const result = isEdit
        ? await updateCompany(company!.id, input)
        : await createCompany(input);

      if (!result.success) {
        setError(result.error);
        return;
      }

      router.push(`/companies/${result.data.id}`);
      router.refresh();
    });
  }

  return (
    <form action={handleSubmit} className="flex flex-col gap-6" noValidate>
      <section className="flex flex-col gap-4">
        <h2 className="text-sm font-semibold text-text-primary">Company facts</h2>

        <div className="flex flex-col gap-1.5">
          <Label htmlFor="name">Company name</Label>
          <Input
            id="name"
            name="name"
            required
            defaultValue={company?.name ?? ""}
            placeholder="Acme DSP Logistics"
          />
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="company_type">Type</Label>
            <select
              id="company_type"
              name="company_type"
              defaultValue={company?.company_type ?? "other"}
              className="h-10 rounded-[8px] border border-border bg-surface px-3 text-sm text-text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-primary"
            >
              {Object.entries(COMPANY_TYPE_LABELS).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          </div>

          <div className="flex flex-col gap-1.5">
            <Label htmlFor="dot_number">DOT number</Label>
            <Input
              id="dot_number"
              name="dot_number"
              defaultValue={company?.dot_number ?? ""}
              placeholder="1234567"
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <Label htmlFor="fleet_size">Fleet size</Label>
            <Input
              id="fleet_size"
              name="fleet_size"
              type="number"
              min={0}
              defaultValue={company?.fleet_size ?? ""}
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <Label htmlFor="owner_name">Owner name</Label>
            <Input
              id="owner_name"
              name="owner_name"
              defaultValue={company?.owner_name ?? ""}
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <Label htmlFor="phone">Phone</Label>
            <Input id="phone" name="phone" defaultValue={company?.phone ?? ""} />
          </div>

          <div className="flex flex-col gap-1.5">
            <Label htmlFor="email">Email</Label>
            <Input
              id="email"
              name="email"
              type="email"
              defaultValue={company?.email ?? ""}
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <Label htmlFor="website">Website</Label>
            <Input
              id="website"
              name="website"
              defaultValue={company?.website ?? ""}
              placeholder="https://"
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <Label htmlFor="city">City</Label>
            <Input id="city" name="city" defaultValue={company?.city ?? ""} />
          </div>

          <div className="flex flex-col gap-1.5">
            <Label htmlFor="state">State</Label>
            <Input id="state" name="state" defaultValue={company?.state ?? ""} />
          </div>

          <div className="flex flex-col gap-1.5">
            <Label htmlFor="zip">ZIP</Label>
            <Input id="zip" name="zip" defaultValue={company?.zip ?? ""} />
          </div>
        </div>

        <div className="flex flex-col gap-1.5">
          <Label htmlFor="address_line1">Address</Label>
          <Input
            id="address_line1"
            name="address_line1"
            defaultValue={company?.address_line1 ?? ""}
          />
        </div>
      </section>

      <section className="flex flex-col gap-4 border-t border-border pt-6">
        <h2 className="text-sm font-semibold text-text-primary">
          Recruitment status
        </h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="has_internal_recruiter">Has internal recruiter</Label>
            <select
              id="has_internal_recruiter"
              name="has_internal_recruiter"
              defaultValue={
                company?.has_internal_recruiter === null ||
                company?.has_internal_recruiter === undefined
                  ? ""
                  : String(company.has_internal_recruiter)
              }
              className="h-10 rounded-[8px] border border-border bg-surface px-3 text-sm text-text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-primary"
            >
              <option value="">Unknown</option>
              <option value="true">Yes</option>
              <option value="false">No</option>
            </select>
          </div>

          <div className="flex flex-col gap-1.5">
            <Label htmlFor="currently_hiring">Currently hiring</Label>
            <select
              id="currently_hiring"
              name="currently_hiring"
              defaultValue={
                company?.currently_hiring === null ||
                company?.currently_hiring === undefined
                  ? ""
                  : String(company.currently_hiring)
              }
              className="h-10 rounded-[8px] border border-border bg-surface px-3 text-sm text-text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-primary"
            >
              <option value="">Unknown</option>
              <option value="true">Yes</option>
              <option value="false">No</option>
            </select>
          </div>
        </div>
      </section>

      <section className="flex flex-col gap-1.5 border-t border-border pt-6">
        <Label htmlFor="notes">Notes</Label>
        <textarea
          id="notes"
          name="notes"
          rows={4}
          defaultValue={company?.notes ?? ""}
          className="rounded-[8px] border border-border bg-surface px-3 py-2 text-sm text-text-primary placeholder:text-text-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-primary"
          placeholder="Anything worth remembering that doesn't fit elsewhere…"
        />
      </section>

      <FormError message={error} />

      <div className="flex gap-3">
        <Button type="submit" isLoading={isPending}>
          {isEdit ? "Save changes" : "Add company"}
        </Button>
        <Button
          type="button"
          variant="secondary"
          onClick={() => router.back()}
          disabled={isPending}
        >
          Cancel
        </Button>
      </div>
    </form>
  );
}
