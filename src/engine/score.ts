import type { Build, Issue } from './types';
import { sequenceViolations } from './modes';

export type ScoreKey = 'install' | 'compat' | 'cables' | 'sequence' | 'errors' | 'time';
export interface ScoreInput {
  build: Build; issues: Issue[]; mistakes: number; compatMistakes: number; seq: string[];
  seconds: number; parSeconds: number; booted: boolean; requirementsMet: number; hints: number;
}
export interface Score { rows: { k: ScoreKey; got: number; max: number }[]; total: number; grade: string }

export const WEIGHTS: Record<ScoreKey, number> = { install: 25, compat: 20, cables: 20, sequence: 15, errors: 10, time: 10 };

const CABLE_ISSUES = ['v.cpuFan', 'v.pump', 'v.sataData', 'v.sataPower', 'v.sataBoard', 'v.sataPsu', 'v.atx24', 'v.eps', 'v.gpuPower', 'v.pwrSw', 'v.led', 'v.usb3', 'v.usb2', 'v.audio', 'v.sysFan', 'v.unrouted', 'cpuFanOnSys'];
/** Mistakes that come from choosing parts that do not belong together. */
export const COMPAT_CODES = ['cpuSocket', 'ramGen', 'boardTooBig', 'coolerSocket', 'coolerHeight', 'radiatorSize', 'gpuLong', 'm2Sata', 'psuNoCable', 'fanSize', 'standoffMismatch'];

const clamp = (n: number) => Math.max(0, Math.min(1, n));

/** Share of the time points earned, from 0 to 1. Default: full at par time, then a straight line to 0 at twice par. */
// TODO(human): shape how speed is rewarded. The default below works; replace its body with your own curve.
export const timeFactor = (seconds: number, par: number) => clamp(2 - seconds / par);

export function computeScore(i: ScoreInput): Score {
  const cost = (list: Issue[]) => list.reduce((n, x) => n + (x.sev === 'error' ? 0.25 : 0.08), 0);
  const cableIssues = i.issues.filter((x) => CABLE_ISSUES.includes(x.code));
  const otherIssues = i.issues.filter((x) => !CABLE_ISSUES.includes(x.code));
  // Nothing is earned for simply not touching anything: an unbooted build scales down.
  const done = i.booted ? 1 : 0.5;
  const f: Record<ScoreKey, number> = {
    install: clamp(1 - cost(otherIssues)) * done,
    compat: clamp(i.requirementsMet - i.compatMistakes * 0.15) * done,
    cables: clamp(1 - cost(cableIssues)) * done,
    sequence: clamp(1 - sequenceViolations(i.seq).length * 0.2) * done,
    errors: clamp(1 - i.mistakes * 0.1 - i.hints * 0.1) * done,
    time: i.booted ? timeFactor(i.seconds, i.parSeconds) : 0,
  };
  const rows = (Object.keys(WEIGHTS) as ScoreKey[]).map((k) => ({ k, max: WEIGHTS[k], got: Math.round(WEIGHTS[k] * f[k]) }));
  const total = rows.reduce((n, r) => n + r.got, 0);
  return { rows, total, grade: total >= 90 ? 'A' : total >= 80 ? 'B' : total >= 70 ? 'C' : total >= 60 ? 'D' : 'F' };
}
