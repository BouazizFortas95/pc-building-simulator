import type { Build, FF } from './types';
import { partAs, PARTS } from '../data/parts';

/**
 * Physical layout, 1 unit = 10 cm.
 * Board frame: origin at the rear-top corner of the PCB surface, +x to the front, -y down, +z away from the PCB.
 * Case frame: origin at the rear-bottom corner of the motherboard tray, +x to the front, +y up, +z to the glass.
 */
export type V3 = [number, number, number];
export type V2 = [number, number];
export type PcieType = 'x16' | 'x1' | 'x4';

export interface BoardLayout {
  w: number; h: number; socket: V2; dimmY: number;
  dimms: { id: string; x: number }[];
  m2: { id: string; x: number; y: number; sata: boolean }[];
  pcie: { id: string; y: number; idx: number; type: PcieType }[];
  headers: Record<string, V2>;
  holes: V2[];
}

const PITCH = 0.203;
const slotY = (i: number) => -1.6 - PITCH * i;

const big = (ff: 'ATX' | 'mATX'): BoardLayout => {
  const h = ff === 'ATX' ? 3.05 : 2.44;
  const by = -h + 0.07;
  return {
    w: 2.44, h, socket: [1.05, -0.86], dimmY: -0.8,
    dimms: [{ id: 'A1', x: 1.74 }, { id: 'A2', x: 1.84 }, { id: 'B1', x: 1.94 }, { id: 'B2', x: 2.04 }],
    m2: [
      { id: 'M2_1', x: 1.08, y: -1.52, sata: false },
      { id: 'M2_2', x: 1.05, y: ff === 'ATX' ? -2.64 : -2.02, sata: true },
    ],
    pcie: [
      { id: 'PCIE1', y: slotY(1), idx: 1, type: 'x16' },
      { id: 'PCIE2', y: slotY(3), idx: 3, type: 'x1' },
      ...(ff === 'ATX' ? [{ id: 'PCIE3', y: slotY(4), idx: 4, type: 'x4' as const }] : []),
    ],
    headers: {
      ATX24: [2.35, -0.92], EPS: [0.78, -0.09], CPU_FAN: [1.2, -0.07], AIO_PUMP: [1.38, -0.07],
      USB3: [2.34, -1.44], SATA1: [2.34, -1.86], SATA2: [2.34, -2.04],
      HD_AUDIO: [0.3, by], USB2: [0.8, by], SYS_FAN: [1.2, by], PWR_LED: [1.92, by], PWR_SW: [2.12, by],
    },
    holes: ff === 'ATX'
      ? [[0.42, -0.08], [1.62, -0.08], [2.36, -0.08], [0.07, -1.6], [1.62, -1.6], [2.36, -1.64], [0.07, -2.97], [1.62, -2.97], [2.36, -2.97]]
      : [[0.42, -0.08], [1.62, -0.08], [2.36, -0.08], [0.07, -1.6], [1.62, -1.6], [2.36, -1.64], [0.07, -2.36], [1.62, -2.36]],
  };
};
const ITX: BoardLayout = {
  w: 1.7, h: 1.7, socket: [0.84, -0.7], dimmY: -0.75,
  dimms: [{ id: 'A2', x: 1.38 }, { id: 'B2', x: 1.49 }],
  m2: [{ id: 'M2_1', x: 0.86, y: -1.34, sata: false }],
  pcie: [{ id: 'PCIE1', y: slotY(0), idx: 0, type: 'x16' }],
  headers: {
    ATX24: [1.62, -0.84], EPS: [0.66, -0.08], AIO_PUMP: [0.96, -0.06], CPU_FAN: [1.12, -0.06], SYS_FAN: [1.28, -0.06],
    USB3: [1.62, -0.34], SATA1: [1.62, -1.24], SATA2: [1.62, -1.4],
    HD_AUDIO: [0.24, -1.56], USB2: [0.24, -1.4], PWR_LED: [1.42, -1.5], PWR_SW: [1.3, -1.5],
  },
  holes: [[0.42, -0.08], [1.62, -0.08], [0.07, -1.63], [1.62, -1.63]],
};
const LAYOUTS: Record<FF, BoardLayout> = { ATX: big('ATX'), mATX: big('mATX'), ITX };
export const boardLayout = (ff: FF) => LAYOUTS[ff];

export interface CaseLayout { w: number; h: number; d: number; board: V3; psu: V3; shroud: number; bays: Record<string, V3>; fans: Record<string, { p: V3; axis: 'x' }>; button: V3 }
const mkCase = (w: number, h: number, d: number, fronts: number, shroud: number): CaseLayout => {
  const fans: CaseLayout['fans'] = {};
  for (let i = 0; i < fronts; i++) fans[`front${i + 1}`] = { p: [w - 0.17, shroud + 0.12 + 0.62 + i * 1.22, d / 2], axis: 'x' };
  fans.rear = { p: [0.16, h - 0.6 - 0.68, d - 0.72], axis: 'x' };
  return {
    w, h, d, board: [0.1, h - 0.6, 0.085], psu: [0.06, 0.05, (d - 1.5) / 2 + 0.05], shroud,
    bays: { bay1: [w - 0.95, shroud + 0.015, d - 0.6], bay2: [w - 2.12, shroud + 0.015, d - 0.6] },
    fans, button: [w - 0.4, h + 0.03, d - 0.45],
  };
};
const CASES: Record<FF, CaseLayout> = {
  ATX: mkCase(4.5, 4.8, 2.1, 3, 0.98),
  mATX: mkCase(4.0, 4.15, 2.0, 2, 0.98),
  ITX: mkCase(3.45, 3.95, 1.88, 2, 0.98),
};
export const caseLayout = (ff: FF) => CASES[ff];
export const buildCase = (b: Build) => (b.caseId ? caseLayout(partAs('case', b.caseId).ff) : null);
export const buildBoard = (b: Build) => (b.board ? boardLayout(partAs('board', b.board.id).ff) : null);

/** Slots recommended for a two-module kit: second and fourth slot, or both slots on ITX. */
export const RECOMMENDED_DIMMS = ['A2', 'B2'];

export type Frame = 'case' | 'board' | 'world';
export interface Pose { frame: Frame; p: V3; r: V3; /** direction the part travels when inserted */ from: V3; size: V3 }

export const MAT: V3 = [-2.35, 0.05, 0.5];
const HALF = Math.PI / 2;

/** Pose of any drop target or hotspot. The scene uses it for models, markers and ghosts alike. */
export function pose(b: Build, id: string): Pose | null {
  const C = buildCase(b);
  const L = buildBoard(b);
  const P = (frame: Frame, p: V3, from: V3, size: V3, r: V3 = [0, 0, 0]): Pose => ({ frame, p, r, from, size });
  if (id === 'desk') return P('world', [1.9, 0.1, 0], [0, 1, 0], [3.6, 0.3, 2.2]);
  if (id === 'bench') return P('world', [MAT[0] - 1.22, MAT[1] + 0.04, MAT[2] - 1.5], [0, 1, 0], [2.44, 3.05, 0.1], [-HALF, 0, 0]);
  if (id === 'esd') return P('world', [MAT[0] - 1.45, MAT[1] + 0.08, MAT[2] + 1.45], [0, 1, 0], [0.3, 0.3, 0.3]);
  const [kind, arg, sub] = id.split(':');

  if (C) {
    const B = C.board;
    if (id === 'tray') return P('case', B, [0, 0, 1], L ? [L.w, L.h, 0.1] : [2.44, 3.05, 0.1]);
    if (kind === 'so') {
      const at: Record<string, V2> = { ITX: [0.85, -0.85], mATX: [2.0, -1.5], ATX: [1.2, -2.72] };
      const [x, y] = at[arg];
      return P('case', [B[0] + x, B[1] + y, 0.03], [0, 0, 1], [0.4, 0.4, 0.1]);
    }
    if (id === 'psu' || id === 'sc:psu') {
      const [x, y, z] = C.psu;
      return id === 'psu' ? P('case', [x, y, z], [1, 0, 1], [1.6, 0.86, 1.5]) : P('case', [x + 0.1, y + 0.72, z + 1.4], [-1, 0, 0.4], [0.2, 0.2, 0.2]);
    }
    if (kind === 'PSU_SATA') return P('case', [C.psu[0] + 1.62, C.psu[1] + 0.3, C.psu[2] + 1.2], [1, 0, 0], [0.1, 0.2, 0.3]);
    if (/^bay\d$/.test(kind) || kind === 'sc') {
      const bay = kind === 'sc' ? arg : kind;
      const o = C.bays[bay];
      if (o) {
        const what = kind === 'sc' ? 'screw' : arg;
        if (!what) return P('case', o, [0, 1, 0.6], [1, 0.12, 0.7]);
        if (what === 'screw') return P('case', [o[0] + 0.4, o[1] + 0.08, o[2] + 0.34], [0, 0, 1], [0.1, 0.1, 0.1]);
        return P('case', [o[0] - 0.52, o[1] + 0.05, o[2] + (what === 'data' ? 0.2 : -0.1)], [-1, 0, 0], [0.12, 0.08, 0.24]);
      }
    }
    if (kind === 'fan') {
      const f = C.fans[arg];
      return f ? P('case', f.p, arg === 'rear' ? [1, 0, 0.5] : [-1, 0, 0.5], [0.26, 1.2, 1.2]) : null;
    }
    if (id === 'ident:case') return P('case', [C.w * 0.5, C.h, C.d / 2], [0, 1, 0], [0.3, 0.05, 0.3]);
    if (id === 'power') return P('case', C.button, [0, 1, 0], [0.2, 0.05, 0.2]);
    if (id === 'route') return P('case', [C.board[0] + (L?.w ?? 2.44) + 0.25, C.h * 0.46, 0.2], [0, 0, 1], [0.3, 0.3, 0.1]);
    if (kind === 'covers' && L) {
      const s = L.pcie.find((q) => q.id === arg)!;
      return P('case', [0.02, B[1] + s.y - 0.1, 0.75], [-1, 0, 0], [0.05, 0.4, 1.1]);
    }
  }

  if (!L || !b.board) return null;
  const at = (p: V2, z: number, size: V3, from: V3 = [0, 0, 1]): Pose => P('board', [p[0], p[1], z], from, size);
  if (id === 'cpu' || id === 'paste') return at(L.socket, id === 'cpu' ? 0.06 : 0.1, [0.42, 0.42, 0.05]);
  if (id === 'cooler') return at(L.socket, 0.1, [0.7, 0.7, 0.5]);
  if (id === 'cooler:tighten') return at([L.socket[0] - 0.36, L.socket[1] - 0.36], 0.2, [0.1, 0.1, 0.1]);
  if (kind === 'socket') return at([L.socket[0] + 0.3, L.socket[1] - 0.24], 0.12, [0.1, 0.3, 0.1]);
  if (kind === 'ram' || kind === 'dimm') {
    const slot = kind === 'dimm' ? sub : arg;
    const d = L.dimms.find((q) => q.id === slot);
    if (!d) return null;
    return kind === 'ram' ? at([d.x, L.dimmY], 0.08, [0.09, 1.36, 0.4]) : at([d.x, L.dimmY + 0.7], 0.16, [0.08, 0.1, 0.15]);
  }
  if (kind === 'm2' || id.startsWith('sc:M2')) {
    const s = L.m2.find((q) => q.id === arg);
    if (!s) return null;
    return kind === 'm2' ? at([s.x, s.y], 0.05, [0.8, 0.22, 0.05], [0.4, 0, 0.7]) : at([s.x + 0.42, s.y], 0.07, [0.08, 0.08, 0.08]);
  }
  if (kind === 'pcie') {
    const s = L.pcie.find((q) => q.id === arg);
    return s ? P('board', [0, s.y, 0.1], [0, 0, 1], [2.4, 0.12, 1.2]) : null;
  }
  if (id === 'ident:board') return at([L.w * 0.8, -L.h * 0.95], 0.05, [0.3, 0.3, 0.1]);
  if (id === 'ident:pcie') return at([1, L.pcie[0].y], 0.1, [0.9, 0.1, 0.1]);
  if (id === 'sc:board') return at(L.holes[L.holes.length - 2], 0.05, [0.12, 0.12, 0.08]);
  if (id === 'board:pickup') return at([L.w - 0.3, L.pcie[0].y - 0.02], 0.3, [0.2, 0.2, 0.1]);
  if (id === 'sc:gpu' && b.gpu) {
    const s = L.pcie.find((q) => q.id === b.gpu!.slot)!;
    return P('board', [-0.05, s.y - 0.06, 1.32], [0, 0, 1], [0.1, 0.1, 0.1]);
  }
  if (kind.startsWith('GPU') && b.gpu) {
    const g = partAs('gpu', b.gpu.id);
    const s = L.pcie.find((q) => q.id === b.gpu!.slot)!;
    const x = g.len / 100 - 0.5 - (kind === 'GPU8_2' ? 0.26 : 0);
    return P('board', [x, s.y - 0.03, 1.36], [0, 0, 1], [0.22, 0.14, 0.12]);
  }
  const h = L.headers[kind];
  return h ? at(h, 0.1, kind === 'ATX24' ? [0.12, 0.54, 0.14] : kind === 'EPS' ? [0.22, 0.12, 0.14] : [0.14, 0.12, 0.12]) : null;
}

/** True when a mounted graphics card physically covers this M.2 slot. */
export function m2Covered(b: Build, slot: string): boolean {
  const L = buildBoard(b);
  if (!L || !b.gpu) return false;
  const m = L.m2.find((q) => q.id === slot);
  const s = L.pcie.find((q) => q.id === b.gpu!.slot);
  if (!m || !s) return false;
  return m.y < s.y && m.y > s.y - PITCH * partAs('gpu', b.gpu.id).slots;
}

export const ALL_PART_IDS = PARTS.map((p) => p.id);
