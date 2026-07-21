"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { LogOut, User } from "lucide-react";
import { logoutAction } from "@/actions/auth";
import { cn } from "@/lib/utils/cn";

export function UserMenu({
  userEmail,
  fullName,
}: {
  userEmail: string;
  fullName: string | null;
}) {
  const router = useRouter();
  const [isOpen, setIsOpen] = useState(false);
  const [isPending, startTransition] = useTransition();

  function handleLogout() {
    startTransition(async () => {
      await logoutAction();
      router.push("/login");
      router.refresh();
    });
  }

  const displayName = fullName ?? userEmail;
  const initial = displayName.charAt(0).toUpperCase();

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setIsOpen((v) => !v)}
        className="flex h-9 w-9 items-center justify-center rounded-full bg-accent-primary/20 text-sm font-semibold text-accent-primary"
        aria-haspopup="menu"
        aria-expanded={isOpen}
        aria-label="User menu"
      >
        {initial || <User className="h-4 w-4" aria-hidden="true" />}
      </button>

      {isOpen && (
        <div
          role="menu"
          className={cn(
            "absolute right-0 top-11 z-50 w-56 rounded-[8px] border border-border",
            "bg-surface-elevated p-1 shadow-lg"
          )}
        >
          <div className="px-3 py-2">
            <p className="truncate text-sm font-medium text-text-primary">
              {displayName}
            </p>
            <p className="truncate text-xs text-text-secondary">{userEmail}</p>
          </div>
          <div className="my-1 h-px bg-border" />
          <button
            type="button"
            role="menuitem"
            onClick={handleLogout}
            disabled={isPending}
            className="flex w-full items-center gap-2 rounded-[6px] px-3 py-2 text-left text-sm text-text-secondary hover:bg-surface hover:text-danger"
          >
            <LogOut className="h-4 w-4" aria-hidden="true" />
            {isPending ? "Logging out…" : "Log out"}
          </button>
        </div>
      )}
    </div>
  );
}
