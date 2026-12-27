import type { Part, Cat, CasePart, BoardPart, CpuPart, RamPart, M2Part, SataPart, GpuPart, PsuPart, CoolerPart, FanPart, CablePart } from '../engine/types';

/**
 * Structured compatibility database.
 * CPU and GPU figures follow the vendors' published specifications (socket, base/maximum power,
 * recommended PSU, power connectors). Boards, cases, coolers and PSUs are representative generic models.
 */
export const PARTS: Part[] = [
  // Cases: clearances in mm
  { id: 'case-atx', cat: 'case', name: 'Meridian 500 ATX', ff: 'ATX', supports: ['ATX', 'mATX', 'ITX'], maxGpu: 380, maxCooler: 175, maxRad: 360, frontFans: 3, maxFan: 140, slots: 7, color: '#2b2e33' },
  { id: 'case-matx', cat: 'case', name: 'Meridian 300 Micro-ATX', ff: 'mATX', supports: ['mATX', 'ITX'], maxGpu: 330, maxCooler: 165, maxRad: 240, frontFans: 2, maxFan: 140, slots: 4, color: '#d9d8d3' },
  { id: 'case-itx', cat: 'case', name: 'Meridian 100 Mini-ITX', ff: 'ITX', supports: ['ITX'], maxGpu: 280, maxCooler: 157, maxRad: 240, frontFans: 2, maxFan: 120, slots: 3, color: '#3b4743' },

  // Motherboards
  { id: 'mb-z790-atx', cat: 'board', name: 'Z790 Apex ATX', ff: 'ATX', socket: 'LGA1700', chipset: 'Z790', ram: 'DDR5', maxRam: 192, color: '#1b1d21' },
  { id: 'mb-b650-atx', cat: 'board', name: 'B650 Forge ATX', ff: 'ATX', socket: 'AM5', chipset: 'B650', ram: 'DDR5', maxRam: 192, color: '#1f2322' },
  { id: 'mb-b760m-d4', cat: 'board', name: 'B760M Core D4 Micro-ATX', ff: 'mATX', socket: 'LGA1700', chipset: 'B760', ram: 'DDR4', maxRam: 128, color: '#1a2027' },
  { id: 'mb-b550m-d4', cat: 'board', name: 'B550M Core Micro-ATX', ff: 'mATX', socket: 'AM4', chipset: 'B550', ram: 'DDR4', maxRam: 128, color: '#20211f' },
  { id: 'mb-b650i-itx', cat: 'board', name: 'B650I Compact Mini-ITX', ff: 'ITX', socket: 'AM5', chipset: 'B650', ram: 'DDR5', maxRam: 96, color: '#1c1e20' },
  { id: 'mb-b860i-itx', cat: 'board', name: 'B860I Compact Mini-ITX', ff: 'ITX', socket: 'LGA1851', chipset: 'B860', ram: 'DDR5', maxRam: 128, color: '#22201f' },

  // Processors
  { id: 'cpu-14600k', cat: 'cpu', name: 'Intel Core i5-14600K', brand: 'Intel', socket: 'LGA1700', cores: '14 (6P + 8E)', boost: 5.3, tdp: 125, maxW: 181, igpu: true, ram: ['DDR4', 'DDR5'] },
  { id: 'cpu-12100f', cat: 'cpu', name: 'Intel Core i3-12100F', brand: 'Intel', socket: 'LGA1700', cores: '4', boost: 4.3, tdp: 58, maxW: 89, igpu: false, ram: ['DDR4', 'DDR5'] },
  { id: 'cpu-265k', cat: 'cpu', name: 'Intel Core Ultra 7 265K', brand: 'Intel', socket: 'LGA1851', cores: '20 (8P + 12E)', boost: 5.5, tdp: 125, maxW: 250, igpu: true, ram: ['DDR5'] },
  { id: 'cpu-5600', cat: 'cpu', name: 'AMD Ryzen 5 5600', brand: 'AMD', socket: 'AM4', cores: '6', boost: 4.4, tdp: 65, maxW: 76, igpu: false, ram: ['DDR4'] },
  { id: 'cpu-7700x', cat: 'cpu', name: 'AMD Ryzen 7 7700X', brand: 'AMD', socket: 'AM5', cores: '8', boost: 5.4, tdp: 105, maxW: 142, igpu: true, ram: ['DDR5'] },
  { id: 'cpu-9800x3d', cat: 'cpu', name: 'AMD Ryzen 7 9800X3D', brand: 'AMD', socket: 'AM5', cores: '8', boost: 5.2, tdp: 120, maxW: 162, igpu: true, ram: ['DDR5'] },

  // Memory (single modules)
  { id: 'ram-d5-16', cat: 'ram', name: 'DDR5-6000 16 GB', type: 'DDR5', size: 16, speed: 6000, color: '#c9cbd0' },
  { id: 'ram-d5-32', cat: 'ram', name: 'DDR5-5600 32 GB', type: 'DDR5', size: 32, speed: 5600, color: '#24262b' },
  { id: 'ram-d4-16', cat: 'ram', name: 'DDR4-3200 16 GB', type: 'DDR4', size: 16, speed: 3200, color: '#8f2f2b' },
  { id: 'ram-d4-8', cat: 'ram', name: 'DDR4-3200 8 GB', type: 'DDR4', size: 8, speed: 3200, color: '#30506f' },

  // Storage
  { id: 'nvme-g4', cat: 'm2', name: 'NVMe SSD 1 TB (PCIe 4.0)', iface: 'NVMe', size: 1000, gen: 4, read: 7300, color: '#101214' },
  { id: 'nvme-g3', cat: 'm2', name: 'NVMe SSD 500 GB (PCIe 3.0)', iface: 'NVMe', size: 500, gen: 3, read: 3500, color: '#12324a' },
  { id: 'm2-sata', cat: 'm2', name: 'M.2 SATA SSD 500 GB', iface: 'SATA', size: 500, gen: 0, read: 550, color: '#1d4a33' },
  { id: 'ssd-sata', cat: 'sata', name: '2.5-inch SATA SSD 1 TB', kind: 'SSD', size: 1000, read: 560, color: '#23262b' },
  { id: 'hdd-25', cat: 'sata', name: '2.5-inch HDD 2 TB', kind: 'HDD', size: 2000, read: 130, color: '#b9bcc0' },

  // Graphics cards: lengths of typical board-partner versions
  { id: 'gpu-3050', cat: 'gpu', name: 'GeForce RTX 3050 6 GB', watts: 70, len: 200, slots: 2, pcie8: 0, pcie16: 0, vram: 6, minPsu: 300, color: '#3a3d42' },
  { id: 'gpu-4060', cat: 'gpu', name: 'GeForce RTX 4060', watts: 115, len: 240, slots: 2, pcie8: 1, pcie16: 0, vram: 8, minPsu: 550, color: '#d5d5d1' },
  { id: 'gpu-7800xt', cat: 'gpu', name: 'Radeon RX 7800 XT', watts: 263, len: 267, slots: 2.5, pcie8: 2, pcie16: 0, vram: 16, minPsu: 700, color: '#25272b' },
  { id: 'gpu-4070s', cat: 'gpu', name: 'GeForce RTX 4070 SUPER', watts: 220, len: 300, slots: 2.5, pcie8: 0, pcie16: 1, vram: 12, minPsu: 650, color: '#2b2e34' },
  { id: 'gpu-5090', cat: 'gpu', name: 'GeForce RTX 5090', watts: 575, len: 340, slots: 3, pcie8: 0, pcie16: 1, vram: 32, minPsu: 1000, color: '#46423b' },

  // Power supplies (sealed units)
  { id: 'psu-450', cat: 'psu', name: '450 W ATX', watts: 450, rating: '80+ Bronze', pcie8: 2, pcie16: 0, color: '#1d1f22' },
  { id: 'psu-650', cat: 'psu', name: '650 W ATX', watts: 650, rating: '80+ Gold', pcie8: 2, pcie16: 0, color: '#1d1f22' },
  { id: 'psu-850', cat: 'psu', name: '850 W ATX 3.1', watts: 850, rating: '80+ Gold', pcie8: 3, pcie16: 1, color: '#1b1c1f' },
  { id: 'psu-1200', cat: 'psu', name: '1200 W ATX 3.1', watts: 1200, rating: '80+ Platinum', pcie8: 4, pcie16: 1, color: '#24221f' },

  // Coolers: height above the CPU in mm, rated heat in watts
  { id: 'cool-tower', cat: 'cooler', name: 'Tower air cooler 155 mm', kind: 'air', sockets: ['LGA1700', 'LGA1851', 'AM4', 'AM5'], height: 155, rad: 0, rated: 220 },
  { id: 'cool-dual', cat: 'cooler', name: 'Dual-tower air cooler 168 mm', kind: 'air', sockets: ['LGA1700', 'LGA1851', 'AM4', 'AM5'], height: 168, rad: 0, rated: 260, dual: true },
  { id: 'cool-stock-intel', cat: 'cooler', name: 'Intel stock-type cooler', kind: 'air', sockets: ['LGA1700', 'LGA1851'], height: 47, rad: 0, rated: 95 },
  { id: 'cool-stock-amd', cat: 'cooler', name: 'AMD stock-type cooler', kind: 'air', sockets: ['AM4', 'AM5'], height: 54, rad: 0, rated: 95 },
  { id: 'cool-aio240', cat: 'cooler', name: 'AIO liquid cooler 240 mm', kind: 'aio', sockets: ['LGA1700', 'LGA1851', 'AM4', 'AM5'], height: 55, rad: 240, rated: 260 },
  { id: 'cool-aio360', cat: 'cooler', name: 'AIO liquid cooler 360 mm', kind: 'aio', sockets: ['LGA1700', 'LGA1851', 'AM4', 'AM5'], height: 55, rad: 360, rated: 350 },
  { id: 'paste', cat: 'paste', name: 'Thermal paste' },

  { id: 'fan-120', cat: 'fan', name: 'Case fan 120 mm PWM', size: 120, rpm: 1800 },
  { id: 'fan-140', cat: 'fan', name: 'Case fan 140 mm PWM', size: 140, rpm: 1500 },

  // Fasteners
  { id: 'standoffs', cat: 'fastener', name: 'Brass standoffs', kind: 'standoffs' },
  { id: 'screw-632', cat: 'fastener', name: '6-32 screws', kind: '6-32' },
  { id: 'screw-m3', cat: 'fastener', name: 'M3 screws', kind: 'M3' },
  { id: 'screw-m2', cat: 'fastener', name: 'M2 screw', kind: 'M2' },

  // Cables
  { id: 'cb-atx24', cat: 'cable', name: '24-pin ATX cable', from: 'psu', pins: '24', color: '#1c1d20' },
  { id: 'cb-eps', cat: 'cable', name: 'CPU EPS cable (4+4-pin)', from: 'psu', pins: '4+4', color: '#1c1d20' },
  { id: 'cb-pcie8', cat: 'cable', name: 'PCIe power cable (6+2-pin)', from: 'psu', pins: '6+2', color: '#1c1d20' },
  { id: 'cb-pcie16', cat: 'cable', name: '12V-2x6 cable (16-pin)', from: 'psu', pins: '12+4', color: '#1c1d20' },
  { id: 'cb-satapwr', cat: 'cable', name: 'SATA power cable', from: 'psu', pins: '15', color: '#1c1d20' },
  { id: 'cb-satadata', cat: 'cable', name: 'SATA data cable', from: 'loose', pins: '7', color: '#b3362b' },
  { id: 'cb-cpufan', cat: 'cable', name: 'CPU cooler fan connector', from: 'cooler', pins: '4', color: '#26282c' },
  { id: 'cb-pump', cat: 'cable', name: 'AIO pump connector', from: 'cooler', pins: '3', color: '#26282c' },
  { id: 'cb-sysfan', cat: 'cable', name: 'Case fan connector', from: 'fan', pins: '4', color: '#26282c' },
  { id: 'cb-pwrsw', cat: 'cable', name: 'Power switch connector', from: 'case', pins: '2', color: '#3b7a4b' },
  { id: 'cb-led', cat: 'cable', name: 'Power LED connector', from: 'case', pins: '2', color: '#c8c4b8' },
  { id: 'cb-usb3', cat: 'cable', name: 'Front USB 3.0 connector', from: 'case', pins: '19', color: '#2b4f9a' },
  { id: 'cb-usb2', cat: 'cable', name: 'Front USB 2.0 connector', from: 'case', pins: '9', color: '#2a2b2e' },
  { id: 'cb-audio', cat: 'cable', name: 'HD Audio connector', from: 'case', pins: '9', color: '#2a2b2e' },
];

const byId = new Map(PARTS.map((p) => [p.id, p]));

interface CatMap { case: CasePart; board: BoardPart; cpu: CpuPart; ram: RamPart; m2: M2Part; sata: SataPart; gpu: GpuPart; psu: PsuPart; cooler: CoolerPart; fan: FanPart; cable: CablePart }

export const part = (id: string): Part => {
  const p = byId.get(id);
  if (!p) throw new Error(`Unknown part: ${id}`);
  return p;
};
export const partAs = <C extends keyof CatMap>(cat: C, id: string): CatMap[C] => {
  const p = part(id);
  if (p.cat !== cat) throw new Error(`${id} is ${p.cat}, expected ${cat}`);
  return p as unknown as CatMap[C];
};
export const partsOf = (cat: Cat) => PARTS.filter((p) => p.cat === cat);

export type Group = 'chassis' | 'board' | 'cpu' | 'ram' | 'storage' | 'cooling' | 'psu' | 'gpu' | 'cables' | 'tools';
export const GROUPS: { id: Group; cats: Cat[] }[] = [
  { id: 'chassis', cats: ['case'] },
  { id: 'board', cats: ['board'] },
  { id: 'cpu', cats: ['cpu'] },
  { id: 'ram', cats: ['ram'] },
  { id: 'storage', cats: ['m2', 'sata'] },
  { id: 'cooling', cats: ['cooler', 'paste', 'fan'] },
  { id: 'psu', cats: ['psu'] },
  { id: 'gpu', cats: ['gpu'] },
  { id: 'cables', cats: ['cable'] },
  { id: 'tools', cats: ['fastener'] },
];
export const groupOf = (cat: Cat): Group => GROUPS.find((g) => g.cats.includes(cat))!.id;

/** What each board / drive / card connector physically accepts. */
export const CONNECTORS: Record<string, { accepts: string }> = {
  ATX24: { accepts: 'cb-atx24' }, EPS: { accepts: 'cb-eps' },
  GPU8_1: { accepts: 'cb-pcie8' }, GPU8_2: { accepts: 'cb-pcie8' }, GPU16: { accepts: 'cb-pcie16' },
  'bay1:power': { accepts: 'cb-satapwr' }, 'bay2:power': { accepts: 'cb-satapwr' }, PSU_SATA: { accepts: 'cb-satapwr' },
  'bay1:data': { accepts: 'cb-satadata' }, 'bay2:data': { accepts: 'cb-satadata' },
  SATA1: { accepts: 'cb-satadata' }, SATA2: { accepts: 'cb-satadata' },
  CPU_FAN: { accepts: 'cb-cpufan' }, AIO_PUMP: { accepts: 'cb-pump' }, SYS_FAN: { accepts: 'cb-sysfan' },
  PWR_SW: { accepts: 'cb-pwrsw' }, PWR_LED: { accepts: 'cb-led' },
  USB3: { accepts: 'cb-usb3' }, USB2: { accepts: 'cb-usb2' }, HD_AUDIO: { accepts: 'cb-audio' },
};

export interface Kit {
  id: string; case: string; board: string; cpu: string; ram: string; m2: string; sata: string;
  cooler: string; psu: string; gpu: string; fan: string;
}
export const KITS: Kit[] = [
  { id: 'atx-intel', case: 'case-atx', board: 'mb-z790-atx', cpu: 'cpu-14600k', ram: 'ram-d5-16', m2: 'nvme-g4', sata: 'ssd-sata', cooler: 'cool-tower', psu: 'psu-850', gpu: 'gpu-4070s', fan: 'fan-120' },
  { id: 'matx-amd', case: 'case-matx', board: 'mb-b550m-d4', cpu: 'cpu-5600', ram: 'ram-d4-16', m2: 'nvme-g3', sata: 'hdd-25', cooler: 'cool-tower', psu: 'psu-650', gpu: 'gpu-4060', fan: 'fan-120' },
  { id: 'itx-amd', case: 'case-itx', board: 'mb-b650i-itx', cpu: 'cpu-9800x3d', ram: 'ram-d5-32', m2: 'nvme-g4', sata: 'ssd-sata', cooler: 'cool-aio240', psu: 'psu-850', gpu: 'gpu-7800xt', fan: 'fan-120' },
];
export const kit = (id: string) => (id === TIER_KIT.id ? TIER_KIT : KITS.find((k) => k.id === id) ?? KITS[0]);

/**
 * Progression ladder. Each tier adds one layer of knowledge, from looking around (0) to the full game (5).
 * Only the additions are written down, so a part can never disappear in a later tier.
 */
export type ProgressionTier = 0 | 1 | 2 | 3 | 4 | 5;
export const TIERS: ProgressionTier[] = [0, 1, 2, 3, 4, 5];
const TIER_PARTS: Record<Exclude<ProgressionTier, 5>, string[]> = {
  0: ['case-atx', 'mb-z790-atx', 'ram-d5-16', 'ssd-sata', 'fan-120'],
  1: ['cpu-14600k', 'nvme-g4', 'standoffs', 'screw-632', 'screw-m2'],
  2: ['cool-tower', 'cool-stock-intel', 'paste', 'fan-140', 'psu-450', 'psu-650', 'psu-850', 'cb-cpufan', 'cb-sysfan'],
  3: ['gpu-3050', 'gpu-4060', 'screw-m3', 'cb-atx24', 'cb-eps', 'cb-pcie8', 'cb-satadata', 'cb-satapwr', 'cb-pwrsw'],
  // Everything the broken computers of this tier are made of, so that whatever is taken out can be put back.
  4: ['case-matx', 'mb-b550m-d4', 'cpu-5600', 'ram-d4-16', 'nvme-g3', 'hdd-25', 'gpu-4070s', 'cb-pcie16', 'cb-led', 'cb-usb3', 'cb-usb2', 'cb-audio'],
};
/** The catalogue of a tier: everything from the tiers below plus its own additions. Tier 5 is the whole catalogue. */
export function partsForTier(tier: ProgressionTier): Part[] {
  if (tier === 5) return PARTS;
  const ids = new Set(TIERS.filter((t) => t <= tier).flatMap((t) => TIER_PARTS[t as Exclude<ProgressionTier, 5>]));
  return PARTS.filter((p) => ids.has(p.id));
}
/** Parts that appear for the first time in this tier. */
export const newParts = (tier: ProgressionTier): Part[] => {
  const before = new Set(tier === 0 ? [] : partsForTier((tier - 1) as ProgressionTier));
  return partsForTier(tier).filter((p) => !before.has(p));
};
/** One affordable computer that grows through tiers 0 to 3. The 450 W supply is too tight for it on purpose. */
export const TIER_KIT: Kit = { id: 'path', case: 'case-atx', board: 'mb-z790-atx', cpu: 'cpu-14600k', ram: 'ram-d5-16', m2: 'nvme-g4', sata: 'ssd-sata', cooler: 'cool-tower', psu: 'psu-650', gpu: 'gpu-4060', fan: 'fan-120' };

/** Short introduction cards (function, place, common mistake), listed in the tier where the idea is new. */
export const TIER_CARDS: Record<ProgressionTier, string[]> = {
  0: ['case', 'board', 'ram', 'drive', 'fan'],
  1: ['esd', 'cpu', 'screws', 'memstore'],
  2: ['paste', 'cooler', 'budget', 'psu'],
  3: ['cables', 'gpu', 'route', 'chain'],
  4: ['symptom'],
  5: ['order', 'faults', 'grade'],
};
/** The card that introduces a part. */
export const CARD_OF: Record<Cat, string> = {
  case: 'case', board: 'board', cpu: 'cpu', ram: 'ram', m2: 'drive', sata: 'drive', gpu: 'gpu', psu: 'psu',
  cooler: 'cooler', paste: 'paste', fan: 'fan', fastener: 'screws', cable: 'cables',
};
