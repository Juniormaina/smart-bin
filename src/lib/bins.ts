import type { Bin, BinStatus, WasteReport } from '../types';

export const NEEDS_COLLECTION_AT = 70;
export const OVERFLOWING_AT = 90;

/** Bin status follows the fill level, so the two can never disagree. */
export function statusForFill(fillLevel: number): BinStatus {
  if (fillLevel >= OVERFLOWING_AT) return 'Overflowing';
  if (fillLevel >= NEEDS_COLLECTION_AT) return 'Needs Collection';
  return 'Normal';
}

export function clampFill(n: number): number {
  if (!Number.isFinite(n)) return 0;
  return Math.min(100, Math.max(0, Math.round(n)));
}

/** Next id like B005 or R002: one more than the highest number already used with that prefix. */
export function nextId(prefix: string, existing: string[]): string {
  let max = 0;
  for (const id of existing) {
    if (!id.startsWith(prefix)) continue;
    const n = Number(id.slice(prefix.length));
    if (Number.isInteger(n) && n > max) max = n;
  }
  return `${prefix}${String(max + 1).padStart(3, '0')}`;
}

/**
 * Advance every bin by a random amount, as a sensor would. Returns the updated bins and a
 * high-priority report for each bin that has just started overflowing.
 */
export function simulateSensorReadings(
  bins: Bin[],
  reports: WasteReport[],
  now: Date = new Date(),
  random: () => number = Math.random,
): { bins: Bin[]; newReports: WasteReport[] } {
  const newReports: WasteReport[] = [];
  const ids = reports.map((r) => r.id);
  const updated = bins.map((bin) => {
    const fillLevel = clampFill(bin.fillLevel + Math.round(random() * 15));
    const status = statusForFill(fillLevel);
    if (status === 'Overflowing' && bin.status !== 'Overflowing') {
      const id = nextId('R', [...ids, ...newReports.map((r) => r.id)]);
      newReports.push({
        id,
        binId: bin.id,
        title: 'Bin overflowing',
        description: `Sensor reading: ${bin.name} is ${fillLevel}% full.`,
        category: 'Overflowing',
        priority: 'High',
        createdAt: now.toISOString(),
        status: 'Open',
      });
    }
    return { ...bin, fillLevel, status, lastUpdated: now.toISOString() };
  });
  return { bins: updated, newReports };
}
