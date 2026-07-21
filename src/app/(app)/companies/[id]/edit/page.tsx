import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getCompany } from "@/actions/companies";
import { CompanyForm } from "@/components/companies/company-form";

export const metadata: Metadata = { title: "Edit company — Vanessa" };

export default async function EditCompanyPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const result = await getCompany(id);

  if (!result.success) {
    if (result.code === "NOT_FOUND") notFound();
    return (
      <div className="mx-auto max-w-2xl px-4 py-8 md:px-6">
        <div className="rounded-[8px] border border-danger/30 bg-danger/5 p-6 text-sm text-danger">
          {result.error}
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-2xl px-4 py-8 md:px-6">
      <h1 className="mb-6 text-xl font-bold text-text-primary">
        Edit {result.data.name}
      </h1>
      <CompanyForm company={result.data} />
    </div>
  );
}
