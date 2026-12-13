import { describe, expect, it } from 'vitest';
import { clampFill, nextId, simulateSensorReadings, statusForFill } from '../src/lib/bins';
import { toCsv } from '../src/lib/csv';
import { makeBackup, parseBackup } from '../src/lib/backup';
import { initialBins, initialCollections, initialReports } from '../src/data/mockData';

describe('bin status', () => {
  it('follows the fill level thresholds', () => {
    expect(statusForFill(0)).toBe('Normal');
    expect(statusForFill(69)).toBe('Normal');
    expect(statusForFill(70)).toBe('Needs Collection');
    expect(statusForFill(89)).toBe('Needs Collection');
    expect(statusForFill(90)).toBe('Overflowing');
    expect(statusForFill(100)).toBe('Overflowing');
  });

  it('clamps and rounds fill levels', () => {
    expect(clampFill(-5)).toBe(0);
    expect(clampFill(140)).toBe(100);
    expect(clampFill(41.6)).toBe(42);
    expect(clampFill(NaN)).toBe(0);
  });
});

describe('nextId', () => {
  it('uses one more than the highest number, ignoring other prefixes', () => {
    expect(nextId('B', ['B001', 'B004', 'R009'])).toBe('B005');
    expect(nextId('R', [])).toBe('R001');
  });

  it('does not reuse an id after a gap or deletion', () => {
    expect(nextId('C', ['C001', 'C003'])).toBe('C004');
  });
});

describe('simulateSensorReadings', () => {
  it('raises fill levels, keeps status in step, and reports new overflows once', () => {
    const bins = [
      { ...initialBins[0], fillLevel: 80, status: 'Needs Collection' as const },
      { ...initialBins[1], fillLevel: 95, status: 'Overflowing' as const },
      { ...initialBins[2], fillLevel: 10, status: 'Normal' as const },
    ];
    const result = simulateSensorReadings(bins, initialReports, new Date('2026-11-30T09:00:00Z'), () => 1);
    expect(result.bins.map((b) => b.fillLevel)).toEqual([95, 100, 25]);
    expect(result.bins.map((b) => b.status)).toEqual(['Overflowing', 'Overflowing', 'Normal']);
    // Only the first bin newly crossed the line. The second was already overflowing.
    expect(result.newReports).toHaveLength(1);
    expect(result.newReports[0]).toMatchObject({ binId: bins[0].id, priority: 'High', status: 'Open', id: 'R002' });
  });

  it('never goes above 100', () => {
    const result = simulateSensorReadings([{ ...initialBins[0], fillLevel: 99 }], [], new Date(), () => 1);
    expect(result.bins[0].fillLevel).toBe(100);
  });
});

describe('toCsv', () => {
  it('quotes commas, quotes and newlines', () => {
    expect(toCsv([['a,b', 'say "hi"', 'x\ny']])).toBe('"a,b","say ""hi""","x\ny"');
  });

  it('neutralises formula-looking text but leaves numbers alone', () => {
    expect(toCsv([['=SUM(A1)', '-5', 3, undefined]])).toBe("'=SUM(A1),-5,3,");
  });
});

describe('backup', () => {
  const data = { bins: initialBins, reports: initialReports, collections: initialCollections, batches: [], settings: { demoMode: false } };

  it('round-trips', () => {
    expect(parseBackup(makeBackup(data))).toEqual(data);
  });

  it('rejects other JSON, bad JSON and damaged lists', () => {
    expect(() => parseBackup('nope')).toThrow(/not valid JSON/);
    expect(() => parseBackup('{"hello":1}')).toThrow(/not a Smart Bin backup/);
    const damaged = JSON.parse(makeBackup(data));
    damaged.bins = [{ name: 'no id' }];
    expect(() => parseBackup(JSON.stringify(damaged))).toThrow(/bins/);
  });

  it('rejects duplicate bin ids and newer versions', () => {
    const dup = JSON.parse(makeBackup(data));
    dup.bins = [initialBins[0], initialBins[0]];
    expect(() => parseBackup(JSON.stringify(dup))).toThrow(/duplicate/);
    const newer = JSON.parse(makeBackup(data));
    newer.version = 2;
    expect(() => parseBackup(JSON.stringify(newer))).toThrow(/newer version/);
  });

  it('falls back to demo mode when settings are missing', () => {
    const noSettings = JSON.parse(makeBackup(data));
    delete noSettings.settings;
    expect(parseBackup(JSON.stringify(noSettings)).settings).toEqual({ demoMode: true });
  });
});
