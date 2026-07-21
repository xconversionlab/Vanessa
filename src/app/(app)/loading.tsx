import { Loader2 } from "lucide-react";

/**
 * Shared loading boundary for every authenticated route (Next.js App
 * Router convention). Final-phase hardening: no page previously had
 * one, so every server-side data fetch showed a blank page instead of
 * a perceived-performance signal — a real gap on slower connections
 * (Chromebook optimization is an explicit project requirement).
 */
export default function AppLoading() {
  return (
    <div className="flex h-full min-h-[50vh] items-center justify-center">
      <Loader2 className="h-6 w-6 animate-spin text-accent-primary" aria-hidden="true" />
    </div>
  );
}
