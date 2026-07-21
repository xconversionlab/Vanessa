"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { signUpAction } from "@/actions/auth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { FormError } from "@/components/ui/form-error";

export function SignupForm() {
  const [error, setError] = useState<string | null>(null);
  const [confirmationSent, setConfirmationSent] = useState(false);
  const [isPending, startTransition] = useTransition();

  function handleSubmit(formData: FormData) {
    setError(null);
    const input = {
      fullName: formData.get("fullName"),
      email: formData.get("email"),
      password: formData.get("password"),
    };

    startTransition(async () => {
      const result = await signUpAction(input);
      if (!result.success) {
        setError(result.error);
        return;
      }
      setConfirmationSent(result.data.needsEmailConfirmation);
    });
  }

  if (confirmationSent) {
    return (
      <div className="flex flex-col items-center gap-3 text-center">
        <p className="text-text-primary">
          Check your inbox to confirm your email, then log in.
        </p>
        <Link href="/login" className="text-accent-primary hover:underline">
          Back to login
        </Link>
      </div>
    );
  }

  return (
    <form action={handleSubmit} className="flex flex-col gap-4" noValidate>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="fullName">Full name</Label>
        <Input
          id="fullName"
          name="fullName"
          type="text"
          autoComplete="name"
          required
          placeholder="Your name"
        />
      </div>

      <div className="flex flex-col gap-1.5">
        <Label htmlFor="email">Email</Label>
        <Input
          id="email"
          name="email"
          type="email"
          autoComplete="email"
          required
          placeholder="you@company.com"
        />
      </div>

      <div className="flex flex-col gap-1.5">
        <Label htmlFor="password">Password</Label>
        <Input
          id="password"
          name="password"
          type="password"
          autoComplete="new-password"
          required
          minLength={8}
          placeholder="At least 8 characters"
        />
      </div>

      <FormError message={error} />

      <Button type="submit" isLoading={isPending} className="mt-2 w-full">
        Create account
      </Button>

      <p className="text-center text-sm text-text-secondary">
        Already have an account?{" "}
        <Link href="/login" className="text-accent-primary hover:underline">
          Log in
        </Link>
      </p>
    </form>
  );
}
