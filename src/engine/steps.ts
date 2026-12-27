import type { Action, Build, Cat } from './types';
import { emptyBuild } from './types';
import { CONNECTORS, partAs, partsOf, TIER_KIT, type Group, type Kit, type ProgressionTier } from '../data/parts';
import { buildBoard, buildCase, RECOMMENDED_DIMMS } from './layout';
import { apply, BOARD_ASSEMBLY, boardSataUsed, drivesNeedingData, gpuSockets, isAio } from './rules';
import { powerBudget } from './validate';

/** A step is complete when `next` has nothing left to do. */
export interface Step { id: string; level: number; next: (b: Build, k: Kit) => Action | null }

const put = (item: string, target: string): Action => ({ t: 'place', item, target });
const act = (id: string): Action => ({ t: 'act', id });

/** The kit part when it suits what is already installed, otherwise the first compatible alternative. */
export function recommend(b: Build, k: Kit, cat: Cat): string {
  const M = b.board ? partAs('board', b.board.id) : null;
  const C = b.caseId ? partAs('case', b.caseId) : null;
  const cpu = b.cpu ? partAs('cpu', b.cpu) : null;
  const fits = (id: string): boolean => {
    switch (cat) {
      case 'board': return !C || C.supports.includes(partAs('board', id).ff);
      case 'case': return !M || partAs('case', id).supports.includes(M.ff);
      case 'cpu': return !M || partAs('cpu', id).socket === M.socket;
      case 'ram': return !M || partAs('ram', id).type === M.ram;
      case 'cooler': {
        const c = partAs('cooler', id);
        return (!M || c.sockets.includes(M.socket)) && (!C || (c.height <= C.maxCooler && c.rad <= C.maxRad)) && (!cpu || c.rated >= cpu.maxW);
      }
      case 'gpu': {
        const g = partAs('gpu', id);
        const psu = b.psu ? partAs('psu', b.psu.id) : null;
        return (!C || g.len <= C.maxGpu) && (!psu || (psu.pcie8 >= g.pcie8 && psu.pcie16 >= g.pcie16 && psu.watts >= g.minPsu));
      }
      case 'psu': return !b.gpu || partAs('psu', id).watts >= partAs('gpu', b.gpu.id).minPsu;
      case 'fan': return !C || partAs('fan', id).size <= C.maxFan;
      default: return true;
    }
  };
  const own = k[cat as keyof Kit];
  if (own && fits(own)) return own;
  const alternatives = partsOf(cat).map((p) => p.id).filter(fits);
  // A processor without integrated graphics is still fine: every kit includes a graphics card.
  return alternatives[0] ?? own ?? partsOf(cat)[0].id;
}

const plugStep = (id: string, level: number, socket: string, when: (b: Build) => boolean = () => true): Step => ({
  id, level, next: (b) => (when(b) && !b.plugs[socket] ? put(CONNECTORS[socket].accepts, socket) : null),
});
const firstBay = (b: Build, f: (k: string) => boolean) => Object.keys(b.bays).find(f);

export const STEPS: Step[] = [
  { id: 'case', level: 1, next: (b, k) => (b.caseId ? null : put(recommend(b, k, 'case'), 'desk')) },
  { id: 'board', level: 1, next: (b, k) => (b.board ? null : put(recommend(b, k, 'board'), 'bench')) },
  { id: 'esd', level: 1, next: (b) => (b.esd ? null : act('esd')) },
  { id: 'standoffs', level: 1, next: (b) => (b.standoffs && (!b.board || b.standoffs === partAs('board', b.board.id).ff) ? null : put('standoffs', `so:${b.board ? partAs('board', b.board.id).ff : 'ATX'}`)) },

  { id: 'identSocket', level: 2, next: (b) => (b.ident.includes('socket') ? null : act('ident:socket:socket')) },
  { id: 'socketOpen', level: 2, next: (b) => (b.socketOpen || b.cpu ? null : act('socket:open')) },
  { id: 'cpu', level: 2, next: (b, k) => (b.cpu ? null : put(recommend(b, k, 'cpu'), 'cpu')) },
  { id: 'socketClose', level: 2, next: (b) => (b.cpu && !b.socketOpen ? null : act('socket:close')) },

  { id: 'identDimm', level: 3, next: (b) => (b.ident.includes('dimm') ? null : act('ident:dimm:dimm')) },
  { id: 'dimmOpen', level: 3, next: (b) => { const s = RECOMMENDED_DIMMS.find((d) => !b.dimmOpen[d] && !b.ram[d]); return s ? act(`dimm:open:${s}`) : null; } },
  { id: 'ram', level: 3, next: (b, k) => {
    const loose = Object.keys(b.ram).find((d) => b.dimmOpen[d]);
    if (loose) return act(`dimm:latch:${loose}`);
    const s = RECOMMENDED_DIMMS.find((d) => !b.ram[d]);
    // Match the module that is already installed so the pair stays identical.
    return s ? put(Object.values(b.ram)[0] ?? recommend(b, k, 'ram'), `ram:${s}`) : null;
  } },

  { id: 'm2', level: 4, next: (b, k) => (Object.keys(b.m2).length ? null : put(k.m2, 'm2:M2_1')) },
  { id: 'm2screw', level: 4, next: (b) => { const s = Object.keys(b.m2).find((x) => !b.m2[x].screwed); return s ? put('screw-m2', `sc:${s}`) : null; } },
  { id: 'drive', level: 4, next: (b, k) => (Object.keys(b.bays).length ? null : put(k.sata, 'bay1')) },
  { id: 'driveScrew', level: 4, next: (b) => { const s = firstBay(b, (x) => !b.bays[x].screwed); return s ? put('screw-m3', `sc:${s}`) : null; } },
  { id: 'sataData', level: 4, next: (b) => { const s = firstBay(b, (x) => !b.plugs[`${x}:data`]); return s ? put('cb-satadata', `${s}:data`) : null; } },
  { id: 'sataPower', level: 4, next: (b) => { const s = firstBay(b, (x) => !b.plugs[`${x}:power`]); return s ? put('cb-satapwr', `${s}:power`) : null; } },

  { id: 'tray', level: 5, next: (b) => (b.board?.loc === 'case' ? null : put(BOARD_ASSEMBLY, 'tray')) },
  { id: 'boardScrew', level: 5, next: (b) => (b.board?.screwed ? null : put('screw-632', 'sc:board')) },
  { id: 'sataBoard', level: 5, next: (b) => (drivesNeedingData(b).length > boardSataUsed(b).length ? put('cb-satadata', b.plugs.SATA1 ? 'SATA2' : 'SATA1') : null) },

  { id: 'paste', level: 6, next: (b) => (b.paste ? null : b.cooler ? { t: 'remove', key: 'cooler' } : put('paste', 'paste')) },
  { id: 'cooler', level: 6, next: (b, k) => (b.cooler ? null : put(recommend(b, k, 'cooler'), 'cooler')) },
  { id: 'coolerTight', level: 6, next: (b) => (b.cooler?.tight ? null : act('cooler:tighten')) },
  { id: 'cpuFan', level: 6, next: (b) => (b.plugs.CPU_FAN ? null : b.plugs.SYS_FAN === 'cb-cpufan' ? { t: 'remove', key: 'plug:SYS_FAN' } : put('cb-cpufan', 'CPU_FAN')) },
  plugStep('pump', 6, 'AIO_PUMP', isAio),

  { id: 'psu', level: 7, next: (b, k) => (b.psu ? null : put(recommend(b, k, 'psu'), 'psu')) },
  { id: 'psuScrew', level: 7, next: (b) => (b.psu?.screwed ? null : put('screw-632', 'sc:psu')) },
  plugStep('atx24', 7, 'ATX24'),
  plugStep('eps', 7, 'EPS'),
  plugStep('psuSata', 7, 'PSU_SATA', (b) => Object.keys(b.bays).some((k) => b.plugs[`${k}:power`])),

  { id: 'covers', level: 8, next: (b) => (b.gpu || b.covers.includes('PCIE1') ? null : act('covers:PCIE1')) },
  { id: 'gpu', level: 8, next: (b, k) => (b.gpu ? null : put(recommend(b, k, 'gpu'), 'pcie:PCIE1')) },
  { id: 'gpuScrew', level: 8, next: (b) => (b.gpu?.screwed ? null : put('screw-632', 'sc:gpu')) },
  { id: 'gpuPower', level: 8, next: (b) => { const s = b.gpu ? gpuSockets(b.gpu.id).find((x) => !b.plugs[x]) : undefined; return s ? put(CONNECTORS[s].accepts, s) : null; } },

  { id: 'caseFan', level: 9, next: (b, k) => {
    const C = buildCase(b);
    if (!C) return null;
    const s = ['front1', 'rear'].find((f) => !b.fans[f]);
    return s ? put(recommend(b, k, 'fan'), `fan:${s}`) : null;
  } },
  plugStep('sysFan', 9, 'SYS_FAN'),
  plugStep('pwrSw', 9, 'PWR_SW'),
  plugStep('led', 9, 'PWR_LED'),
  plugStep('usb3', 9, 'USB3'),
  plugStep('usb2', 9, 'USB2'),
  plugStep('audio', 9, 'HD_AUDIO'),
  { id: 'route', level: 9, next: (b) => (b.routed ? null : act('route')) },

  { id: 'inspect', level: 10, next: (b) => (b.inspected ? null : act('inspect')) },
  { id: 'power', level: 10, next: (b) => (b.booted ? null : act('power')) },
];
export const LEVELS = 10;
export const LEVEL_GROUPS: Record<number, Group[]> = {
  1: ['chassis', 'board', 'tools'], 2: ['cpu'], 3: ['ram'], 4: ['storage', 'tools', 'cables'], 5: ['tools', 'cables'],
  6: ['cooling', 'cables'], 7: ['psu', 'tools', 'cables'], 8: ['gpu', 'tools', 'cables'], 9: ['cooling', 'cables'], 10: [],
};
export const stepsUpTo = (level: number) => STEPS.filter((s) => s.level <= level);
export const levelSteps = (level: number) => STEPS.filter((s) => s.level === level);
export const currentStep = (b: Build, k: Kit, level: number) => stepsUpTo(level).find((s) => s.next(b, k) !== null) ?? null;
/** Share of the work done. Steps that an empty bench already satisfies (such as "power the drives") only count once they apply. */
export function progress(b: Build, k: Kit, steps = STEPS.filter((s) => !s.id.startsWith('ident'))): number {
  const empty = emptyBuild();
  const idle = (s: Step) => s.next(b, k) === null && s.next(empty, k) === null;
  const active = steps.filter((s) => !idle(s));
  return active.length ? active.filter((s) => s.next(b, k) === null).length / active.length : 1;
}

/** Assembles a kit with the real rules, up to and including `level`. Throws if a step is impossible. */
export function solve(k: Kit, level: number, start = emptyBuild()): Build {
  let b = start;
  for (const s of stepsUpTo(level)) {
    if (s.id === 'power') break;
    for (let a = s.next(b, k), i = 0; a; a = s.next(b, k), i++) {
      const r = apply(b, a);
      if (!r.ok || i > 8) throw new Error(`Step ${s.id} failed: ${r.code}`);
      b = r.build;
    }
  }
  return b;
}

/** Tiers that are played step by step. Tiers 4 and 5 use the repair, order and examination modes. */
export type GuidedTier = Exclude<ProgressionTier, 4 | 5>;
export const isGuidedTier = (t: ProgressionTier | null): t is GuidedTier => t !== null && t <= 3;

/** Steps that only exist in the tiers: "find it" on the finished computer, and questions with a choice of answers. */
const quiz = (id: string, topic: string): Step => ({ id, level: 0, next: (b) => (b.ident.includes(topic) ? null : act(`ident:${topic}:${topic}`)) });
export const TIER_STEPS: Step[] = [
  quiz('findCase', 'case'), quiz('findBoard', 'board'), quiz('findRam', 'ram'), quiz('findDrive', 'drive'),
  quiz('askKeep', 'keep'), quiz('askSlow', 'slow'), quiz('askBudget', 'budget'), quiz('askChain', 'chain'),
];
const stepById = new Map([...STEPS, ...TIER_STEPS].map((s) => [s.id, s]));

/** Whole missions done by the game. The "identify" questions are left out: they teach nothing when answered for you. */
const done = (...levels: number[]) => STEPS.filter((s) => levels.includes(s.level) && !s.id.startsWith('ident')).map((s) => `+${s.id}`);
/**
 * The order of work in each tier. Only the new layer is in the player's hands.
 * "+" marks work that the game does through the same `apply`, so every tier ends with a computer that really boots.
 */
const PATHS: Record<GuidedTier, string[]> = {
  0: [...done(1, 2, 3, 4, 5, 6, 7, 8), 'findCase', 'findBoard', 'findRam', 'findDrive', 'caseFan', ...done(9), 'power'],
  1: ['case', 'board', 'esd', 'standoffs', 'identSocket', 'socketOpen', 'cpu', 'socketClose', 'dimmOpen', 'ram', 'm2', 'm2screw', 'askKeep', 'askSlow', 'tray', 'boardScrew', ...done(4, 5, 6, 7, 8, 9), 'power'],
  2: [...done(1, 2, 3, 4, 5), 'paste', 'cooler', 'coolerTight', 'cpuFan', '+pump', 'caseFan', 'sysFan', '+covers', '+gpu', '+gpuScrew', 'askBudget', 'psu', 'psuScrew', ...done(7, 8, 9), 'inspect', 'power'],
  3: [...done(1, 2, 3), '+m2', '+m2screw', '+drive', '+driveScrew', '+tray', '+boardScrew', ...done(6), '+psu', '+psuScrew', '+caseFan', '+sysFan', '+led', '+usb3', '+usb2', '+audio',
    'sataData', 'sataBoard', 'sataPower', 'psuSata', 'atx24', 'eps', 'covers', 'gpu', 'gpuScrew', 'gpuPower', 'pwrSw', 'route', 'askChain', 'inspect', 'power'],
};
const bare = (id: string) => id.replace('+', '');
/** Position of the first entry that still has something to do, or the length of the path when all is done. */
const position = (b: Build, k: Kit, tier: GuidedTier) => { const i = PATHS[tier].findIndex((id) => stepById.get(bare(id))!.next(b, k) !== null); return i < 0 ? PATHS[tier].length : i; };

/** The steps the player does. */
export const ownSteps = (tier: GuidedTier) => PATHS[tier].filter((id) => !id.startsWith('+')).map((id) => stepById.get(id)!);
export const tierStep = (b: Build, k: Kit, tier: GuidedTier): Step | null => stepById.get(bare(PATHS[tier][position(b, k, tier)] ?? '')) ?? null;
/** Own steps behind the player. Later ones never count early, even while they have nothing to do yet. */
export const tierDoneSteps = (b: Build, k: Kit, tier: GuidedTier) => new Set(PATHS[tier].slice(0, position(b, k, tier)).filter((id) => !id.startsWith('+')));

/** Does the prepared work that comes next, up to the player's own step. Stops where the rules refuse, for the player to sort out. */
export function settle(b: Build, k: Kit, tier: GuidedTier): { build: Build; did: string[] } {
  const did = new Set<string>();
  for (let i = 0; i < 200; i++) {
    const id = PATHS[tier][position(b, k, tier)];
    if (!id?.startsWith('+')) break;
    const r = apply(b, stepById.get(bare(id))!.next(b, k)!);
    if (!r.ok) break;
    b = r.build;
    did.add(bare(id));
  }
  return { build: b, did: [...did] };
}

const helped = new Map<GuidedTier, string[]>();
/** The steps that are done for the player. Read from one run of the tier, so a step its computer has no use for (a pump on an air cooler) is never claimed. */
export function helpedSteps(tier: GuidedTier): string[] {
  if (!helped.has(tier)) {
    const all = new Set<string>();
    let { build, did } = settle(emptyBuild(), TIER_KIT, tier);
    for (let i = 0; i < 200; i++) {
      did.forEach((id) => all.add(id));
      const a = tierStep(build, TIER_KIT, tier)?.next(build, TIER_KIT);
      const r = a && !(a.t === 'act' && a.id === 'power') ? apply(build, a) : null;
      if (!r?.ok) break;
      ({ build, did } = settle(r.build, TIER_KIT, tier));
    }
    helped.set(tier, [...all].filter((id) => !PATHS[tier].includes(id)));
  }
  return helped.get(tier)!;
}

/** Answers of a question step. Exactly one carries the name of the question itself, like the "identify" markers. */
const CHOICES: Record<string, string[]> = { keep: ['ram', 'drive'], slow: ['drive', 'ram'], budget: ['psu-450', 'psu-650', 'psu-850'], chain: ['drive', 'ram', 'gpu'] };
const RIGHT: Record<string, (b: Build) => string> = {
  keep: () => 'drive', slow: () => 'ram', chain: () => 'ram',
  // The smallest supply that covers the recommended power of this very computer.
  budget: (b) => CHOICES.budget.find((id) => partAs('psu', id).watts >= powerBudget(b).recommended) ?? CHOICES.budget.at(-1)!,
};
export const askOptions = (b: Build, q: string): { act: string; item: string }[] => (CHOICES[q] ?? []).map((item) => ({ act: `ident:${q}:${item === RIGHT[q](b) ? q : item}`, item }));

/** Introduction card that belongs to a step (see TIER_CARDS). */
export const STEP_CARD: Record<string, string> = {
  findCase: 'case', findBoard: 'board', findRam: 'ram', findDrive: 'drive', caseFan: 'fan',
  case: 'case', board: 'board', esd: 'esd', standoffs: 'screws', boardScrew: 'screws', identSocket: 'cpu', cpu: 'cpu', dimmOpen: 'ram', ram: 'ram', m2: 'drive', m2screw: 'screws', askKeep: 'memstore',
  paste: 'paste', cooler: 'cooler', coolerTight: 'cooler', cpuFan: 'cooler', askBudget: 'budget', psu: 'psu',
  sataData: 'cables', sataBoard: 'cables', sataPower: 'cables', atx24: 'cables', eps: 'cables', covers: 'gpu', gpu: 'gpu', pwrSw: 'cables', route: 'route', askChain: 'chain',
};

/** Candidate spots for the "identify" questions. */
export function identMarkers(b: Build, want: string): { act: string; at: string }[] {
  const L = buildBoard(b);
  if (!L) return [];
  if (want === 'socket') return [
    { act: 'ident:socket:socket', at: 'cpu' }, { act: 'ident:socket:dimm', at: `ram:${L.dimms[0].id}` },
    { act: 'ident:socket:pcie', at: 'ident:pcie' }, { act: 'ident:socket:atx', at: 'ATX24' }, { act: 'ident:socket:m2', at: 'm2:M2_1' },
  ];
  if (['case', 'board', 'ram', 'drive'].includes(want)) return [
    ['case', 'ident:case'], ['board', 'ident:board'], ['ram', 'ram:A2'], ['drive', 'bay1'], ['cooler', 'cooler'], ['gpu', 'pcie:PCIE1'], ['psu', 'psu'],
  ].map(([got, at]) => ({ act: `ident:${want}:${got}`, at }));
  if (want !== 'dimm') return []; // questions are answered on a card, not in the scene
  const slots = L.dimms.map((d) => ({ act: `ident:dimm:${RECOMMENDED_DIMMS.includes(d.id) ? 'dimm' : d.id}`, at: `ram:${d.id}` }));
  return [...slots, { act: 'ident:dimm:pcie', at: 'ident:pcie' }, { act: 'ident:dimm:m2', at: 'm2:M2_1' }];
}
