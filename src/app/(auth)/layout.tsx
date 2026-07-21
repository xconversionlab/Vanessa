export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="w-full max-w-sm">
        <div className="mb-8 flex flex-col items-center gap-2">
          <span className="text-2xl font-bold tracking-tight text-text-primary">
            Vanessa
          </span>
          <span className="text-sm text-text-secondary">
            Your second brain for sales.
          </span>
        </div>
        <div className="rounded-[8px] border border-border bg-surface p-6">
          {children}
        </div>
      </div>
    </div>
  );
}
