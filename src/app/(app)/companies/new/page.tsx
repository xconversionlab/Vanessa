import type { Metadata } from "next";
import { CompanyForm } from "@/components/companies/company-form";

export const metadata: Metadata = { title: "Add company — Vanessa" };

export default function NewCompanyPage() {
  return (
    <div className="mx-auto max-w-2xl px-4 py-8 md:px-6">
      <h1 className="mb-6 text-xl font-bold text-text-primary">Add a company</h1>
      <CompanyForm />
    </div>
  );
}
