import type { Action, Build, Cat } from './types';
import { emptyBuild } from './types';
import { CONNECTORS, partAs, partsOf, type Group, type Kit } from '../data/parts';
import { buildBoard, buildCase, RECOMMENDED_DIMMS } from './layout';
import { apply, BOARD_ASSEMBLY, boardSataUsed, drivesNeedingData, gpuSockets, isAio } from './rules';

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

/** Candidate spots for the "identify" questions. */
export function identMarkers(b: Build, want: string): { act: string; at: string }[] {
  const L = buildBoard(b);
  if (!L) return [];
  if (want === 'socket') return [
    { act: 'ident:socket:socket', at: 'cpu' }, { act: 'ident:socket:dimm', at: `ram:${L.dimms[0].id}` },
    { act: 'ident:socket:pcie', at: 'ident:pcie' }, { act: 'ident:socket:atx', at: 'ATX24' }, { act: 'ident:socket:m2', at: 'm2:M2_1' },
  ];
  const slots = L.dimms.map((d) => ({ act: `ident:dimm:${RECOMMENDED_DIMMS.includes(d.id) ? 'dimm' : d.id}`, at: `ram:${d.id}` }));
  return [...slots, { act: 'ident:dimm:pcie', at: 'ident:pcie' }, { act: 'ident:dimm:m2', at: 'm2:M2_1' }];
}
