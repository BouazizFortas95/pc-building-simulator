import type { Action, Build, Result, SessionRules } from './types';
import { kit, partAs, type Kit, type ProgressionTier } from '../data/parts';
import { solve, STEP_CARD } from './steps';
import { errorsOf } from './validate';

export type Mode = 'guided' | 'free' | 'challenge' | 'trouble' | 'exam';

/** Customer orders used by Challenge and Examination modes. */
export interface Order { id: string; minutes: number; ff?: 'ATX' | 'mATX' | 'ITX'; brand?: 'Intel' | 'AMD'; minRam?: number; minVram?: number; ssd?: boolean; ram?: 'DDR4' | 'DDR5'; aio?: boolean }
export const ORDERS: Order[] = [
  { id: 'office', minutes: 15, ff: 'mATX', brand: 'Intel', ram: 'DDR4', minRam: 16, ssd: true },
  { id: 'compact', minutes: 13, ff: 'ITX', brand: 'AMD', minRam: 32, minVram: 8, ssd: true },
  { id: 'extreme', minutes: 12, ff: 'ATX', minRam: 64, minVram: 32, aio: true, ssd: true },
];
export const order = (id: string) => ORDERS.find((o) => o.id === id)!;

export type Req = 'ff' | 'brand' | 'ram' | 'minRam' | 'minVram' | 'ssd' | 'aio';
export function orderChecks(o: Order, b: Build): { k: Req; v: string; ok: boolean }[] {
  const out: { k: Req; v: string; ok: boolean }[] = [];
  const ram = Object.values(b.ram).reduce((n, id) => n + partAs('ram', id).size, 0);
  if (o.ff) out.push({ k: 'ff', v: o.ff, ok: !!b.board && partAs('board', b.board.id).ff === o.ff });
  if (o.brand) out.push({ k: 'brand', v: o.brand, ok: !!b.cpu && partAs('cpu', b.cpu).brand === o.brand });
  if (o.ram) out.push({ k: 'ram', v: o.ram, ok: !!b.board && partAs('board', b.board.id).ram === o.ram });
  if (o.minRam) out.push({ k: 'minRam', v: `${o.minRam} GB`, ok: ram >= o.minRam });
  if (o.minVram) out.push({ k: 'minVram', v: `${o.minVram} GB`, ok: !!b.gpu && partAs('gpu', b.gpu.id).vram >= o.minVram });
  if (o.ssd) out.push({ k: 'ssd', v: '', ok: Object.keys(b.m2).length > 0 || Object.values(b.bays).some((x) => partAs('sata', x.id).kind === 'SSD') });
  if (o.aio) out.push({ k: 'aio', v: '', ok: !!b.cooler && partAs('cooler', b.cooler.id).kind === 'aio' });
  return out;
}

/** Faults change a finished, working computer. Each one is a state a real builder can leave behind. */
const FAULTS: Record<string, (b: Build) => void> = {
  eps: (b) => { delete b.plugs.EPS; },
  atx24: (b) => { delete b.plugs.ATX24; },
  pwrsw: (b) => { delete b.plugs.PWR_SW; },
  ramLatch: (b) => { for (const s in b.ram) b.dimmOpen[s] = true; },
  paste: (b) => { b.paste = false; },
  cpufan: (b) => { delete b.plugs.CPU_FAN; },
  gpuPower: (b) => { for (const s of ['GPU8_1', 'GPU8_2', 'GPU16']) delete b.plugs[s]; },
  noboot: (b) => { b.m2 = {}; delete b.plugs.SATA1; },
  weakPsu: (b) => { b.psu = { id: 'psu-450', screwed: true }; },
};
export interface Scenario { id: string; kit: string; faults: string[]; swap?: Partial<Kit> }
export const SCENARIOS: Scenario[] = [
  { id: 'silent', kit: 'matx-amd', faults: ['pwrsw'] },
  { id: 'spinning', kit: 'atx-intel', faults: ['eps'] },
  { id: 'memory', kit: 'atx-intel', faults: ['ramLatch'] },
  { id: 'black', kit: 'matx-amd', faults: ['gpuPower'] },
  { id: 'hot', kit: 'atx-intel', faults: ['paste'] },
  { id: 'nodisk', kit: 'matx-amd', faults: ['noboot'] },
  { id: 'overload', kit: 'atx-intel', faults: ['weakPsu'], swap: { gpu: 'gpu-7800xt' } },
  { id: 'random', kit: 'atx-intel', faults: [] },
];
export function scenarioBuild(id: string, rnd: () => number = Math.random): { build: Build; kitId: string } {
  const s = SCENARIOS.find((x) => x.id === id)!;
  let faults = s.faults;
  let kitId = s.kit;
  if (id === 'random') {
    const pool = Object.keys(FAULTS).filter((f) => f !== 'weakPsu');
    faults = [];
    while (faults.length < 3) faults.push(pool.splice(Math.floor(rnd() * pool.length), 1)[0]);
    kitId = ['atx-intel', 'matx-amd', 'itx-amd'][Math.floor(rnd() * 3)];
  }
  const build = solve({ ...kit(kitId), ...s.swap }, 10);
  faults.forEach((f) => FAULTS[f](build));
  if (!errorsOf(build).length) throw new Error(`Scenario ${id} has no fault`);
  return { build, kitId };
}

/** The original modes. Their behaviour does not depend on the tiers. */
const MODE_RULES: Record<Mode, Omit<SessionRules, 'tier'>> = {
  guided: { strictCatalog: false, scoringEnabled: true, showHints: true },
  free: { strictCatalog: false, scoringEnabled: true, showHints: true },
  challenge: { strictCatalog: false, scoringEnabled: true, showHints: true },
  trouble: { strictCatalog: false, scoringEnabled: true, showHints: false },
  exam: { strictCatalog: false, scoringEnabled: true, showHints: false },
};
/** Tiers 0 to 3 only explain. Tier 4 counts mistakes but still helps. Tier 5 is the full game, unchanged. */
export function rulesFor(mode: Mode, tier: ProgressionTier | null): SessionRules {
  const base = { ...MODE_RULES[mode], tier };
  if (tier === null || tier === 5) return base;
  return { ...base, strictCatalog: true, showHints: true, scoringEnabled: tier === 4 };
}
/** What can be started in each tier. */
export const TIER_PLAY: Record<ProgressionTier, { mode: Mode; ref: string }[]> = {
  0: [{ mode: 'guided', ref: '' }], 1: [{ mode: 'guided', ref: '' }], 2: [{ mode: 'guided', ref: '' }], 3: [{ mode: 'guided', ref: '' }],
  4: ['silent', 'memory', 'hot'].map((ref) => ({ mode: 'trouble' as const, ref })),
  5: [...ORDERS.map((o) => ({ mode: 'challenge' as const, ref: o.id })), { mode: 'trouble', ref: 'random' }, ...ORDERS.map((o) => ({ mode: 'exam' as const, ref: o.id }))],
};
/** Introduction cards that belong to what is on the bench now, in reading order. `step` is the current guided step. */
export const introCards = (tier: ProgressionTier | null, mode: Mode, step: string | null): string[] => {
  if (tier === null) return [];
  if (tier <= 3) return step && STEP_CARD[step] ? [STEP_CARD[step]] : [];
  return tier === 4 ? ['symptom'] : mode === 'trouble' ? ['faults'] : mode === 'exam' ? ['order', 'grade'] : ['order'];
};
/** Mistakes that one answer of the rules adds. Refusals about the order of removal never counted. */
export const mistakeCost = (r: Pick<Result, 'ok' | 'code'>, rules: Pick<SessionRules, 'scoringEnabled'>) =>
  (!r.ok && rules.scoringEnabled && !['removeBlocked', 'notNow'].includes(r.code) ? 1 : 0);
/** Countdown in seconds, 0 for none. */
export const timeLimit = (mode: Mode, ref: string, rules: Pick<SessionRules, 'scoringEnabled'>) => (mode === 'challenge' && rules.scoringEnabled ? order(ref).minutes * 60 : 0);

/** Tier 4 is finished when its three computers run again, tier 5 with a passed examination. `best` holds the saved results. */
export const PASS = 60;
export const tierPassed = (tier: ProgressionTier, best: Record<string, number>) =>
  tier === 4 ? TIER_PLAY[4].every((p) => best[`trouble:${p.ref}`]) : tier === 5 && ORDERS.some((o) => (best[`exam:${o.id}`] ?? 0) >= PASS);
/** Reached by finishing the tier below. Only a recommendation: every tier can be started directly. */
export const tierReached = (tier: ProgressionTier, finished: number[]) => tier === 0 || finished.includes(tier) || finished.includes(tier - 1);

/** Best-practice order: the first milestone should come before the second. */
export const ORDER_RULES: [string, string][] = [
  ['esd', 'cpu'], ['cpu', 'tray'], ['ram', 'tray'], ['m2', 'tray'], ['paste', 'cooler'], ['tray', 'gpu'], ['psu', 'gpu'], ['cooler', 'gpu'],
];
export function milestone(a: Action): string | null {
  if (a.t === 'act') return a.id === 'esd' ? 'esd' : null;
  if (a.t !== 'place') return null;
  const m: Record<string, string> = { cpu: 'cpu', paste: 'paste', cooler: 'cooler', tray: 'tray', psu: 'psu' };
  return m[a.target] ?? (a.target.startsWith('ram:') ? 'ram' : a.target.startsWith('m2:') ? 'm2' : a.target.startsWith('pcie:') ? 'gpu' : null);
}
/** A part that was never used is not a violation; skipping the anti-static step is. */
export const sequenceViolations = (seq: string[]) =>
  ORDER_RULES.filter(([first, then]) => seq.includes(then) && (seq.includes(first) ? seq.indexOf(first) > seq.indexOf(then) : first === 'esd'));
