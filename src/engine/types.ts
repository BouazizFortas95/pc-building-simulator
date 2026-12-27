import type { ProgressionTier } from '../data/parts';

export type Socket = 'LGA1700' | 'LGA1851' | 'AM4' | 'AM5';
export type FF = 'ATX' | 'mATX' | 'ITX';
export type RamType = 'DDR4' | 'DDR5';
export type M2Iface = 'NVMe' | 'SATA';

interface Base { id: string; name: string; color?: string }

export interface CasePart extends Base { cat: 'case'; ff: FF; supports: FF[]; maxGpu: number; maxCooler: number; maxRad: number; frontFans: number; maxFan: number; slots: number }
export interface BoardPart extends Base { cat: 'board'; ff: FF; socket: Socket; chipset: string; ram: RamType; maxRam: number }
export interface CpuPart extends Base { cat: 'cpu'; brand: 'Intel' | 'AMD'; socket: Socket; cores: string; boost: number; tdp: number; maxW: number; igpu: boolean; ram: RamType[] }
export interface RamPart extends Base { cat: 'ram'; type: RamType; size: number; speed: number }
export interface M2Part extends Base { cat: 'm2'; iface: M2Iface; size: number; gen: number; read: number }
export interface SataPart extends Base { cat: 'sata'; kind: 'SSD' | 'HDD'; size: number; read: number }
export interface GpuPart extends Base { cat: 'gpu'; watts: number; len: number; slots: number; pcie8: number; pcie16: number; vram: number; minPsu: number }
export interface PsuPart extends Base { cat: 'psu'; watts: number; rating: string; pcie8: number; pcie16: number }
export interface CoolerPart extends Base { cat: 'cooler'; kind: 'air' | 'aio'; sockets: Socket[]; height: number; rad: number; rated: number; dual?: boolean }
export interface FanPart extends Base { cat: 'fan'; size: number; rpm: number }
export interface FastenerPart extends Base { cat: 'fastener'; kind: 'standoffs' | '6-32' | 'M3' | 'M2' }
export interface PastePart extends Base { cat: 'paste' }
export interface CablePart extends Base { cat: 'cable'; from: 'psu' | 'case' | 'cooler' | 'fan' | 'loose'; pins: string }

export type Part =
  | CasePart | BoardPart | CpuPart | RamPart | M2Part | SataPart | GpuPart | PsuPart
  | CoolerPart | FanPart | FastenerPart | PastePart | CablePart;
export type Cat = Part['cat'];

/** Everything about the physical state of the build. Plain JSON, so it can be saved as-is. */
export interface Build {
  esd: boolean;
  caseId: string | null;
  standoffs: FF | null;
  board: { id: string; loc: 'bench' | 'case'; screwed: boolean } | null;
  socketOpen: boolean;
  cpu: string | null;
  paste: boolean;
  dimmOpen: Record<string, boolean>;
  ram: Record<string, string>;
  m2: Record<string, { id: string; screwed: boolean }>;
  bays: Record<string, { id: string; screwed: boolean }>;
  cooler: { id: string; tight: boolean } | null;
  psu: { id: string; screwed: boolean } | null;
  covers: string[];
  gpu: { id: string; slot: string; screwed: boolean } | null;
  fans: Record<string, string>;
  /** connector id -> cable item id */
  plugs: Record<string, string>;
  routed: boolean;
  ident: string[];
  inspected: boolean;
  booted: boolean;
}

export type Tone = 'good' | 'partial' | 'warn' | 'bad';
export type Params = Record<string, string | number>;
export interface Result { ok: boolean; tone: Tone; code: string; p: Params; build: Build }

export type Action =
  | { t: 'place'; item: string; target: string; rot?: number }
  | { t: 'act'; id: string }
  | { t: 'remove'; key: string };

/** 'error' = mandatory installation rule, 'warning' = best practice. */
export interface Issue { code: string; sev: 'error' | 'warning'; p: Params }

/** How strict a session is. The original modes have no tier. */
export interface SessionRules {
  tier: ProgressionTier | null;
  /** the shelf only shows the parts of the tier */
  strictCatalog: boolean;
  /** alerts count as mistakes; when false they only explain */
  scoringEnabled: boolean;
  /** a failed boot names its cause and the boot chain is shown */
  showHints: boolean;
}

export const emptyBuild = (): Build => ({
  esd: false, caseId: null, standoffs: null, board: null, socketOpen: false, cpu: null, paste: false,
  dimmOpen: {}, ram: {}, m2: {}, bays: {}, cooler: null, psu: null, covers: [], gpu: null, fans: {},
  plugs: {}, routed: false, ident: [], inspected: false, booted: false,
});
