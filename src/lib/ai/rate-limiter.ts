import "server-only";

/**
 * In-memory per-user rate limiter (Module 6). Enforces the max-10-
 * concurrent-AI-calls cap from Master Spec Section 9.5.
 *
 * This is a process-local map, not distributed — in Phase 1's single-
 * user, single-Vercel-function deployment, process-local is correct and
 * sufficient. Phase 3's multi-user scale would need a Redis-backed or
 * Supabase-backed counter instead, but this is explicitly documented as
 * the Phase 1 implementation, not a hidden limitation. The interface
 * (acquire/release) stays the same regardless of backing store.
 */

const MAX_CONCURRENT = 10;
const activeByUser = new Map<string, number>();

export function canAcquire(userId: string): boolean {
  return (activeByUser.get(userId) ?? 0) < MAX_CONCURRENT;
}

export function acquire(userId: string): boolean {
  const current = activeByUser.get(userId) ?? 0;
  if (current >= MAX_CONCURRENT) return false;
  activeByUser.set(userId, current + 1);
  return true;
}

export function release(userId: string): void {
  const current = activeByUser.get(userId) ?? 0;
  if (current <= 1) {
    activeByUser.delete(userId);
  } else {
    activeByUser.set(userId, current - 1);
  }
}

export function getActiveCount(userId: string): number {
  return activeByUser.get(userId) ?? 0;
}
