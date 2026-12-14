export const RESCUE_STAGES = ["engaged", "qualified", "proposal_sent", "negotiating"] as const;
export const RESCUE_THRESHOLD_DAYS = 14;

export interface RescueItem {
  companyId: string;
  name: string;
  stage: string;
  days: number;
}

export function elapsedDays(iso: string, now: number): number {
  return Math.max(0, Math.floor((now - new Date(iso).getTime()) / 86_400_000));
}

export function stageAgeDays(stage: string, changedAt: string | null, now: number): number | null {
  if (!(RESCUE_STAGES as readonly string[]).includes(stage) || !changedAt || !Number.isFinite(Date.parse(changedAt))) return null;
  const age = elapsedDays(changedAt, now);
  return age >= RESCUE_THRESHOLD_DAYS ? age : null;
}
