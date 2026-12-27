import type { Build } from './types';
import { partAs } from '../data/parts';
import { powerBudget, readyDrives, dualChannel } from './validate';
import { gpuSockets, isAio } from './rules';

export type Led = 'CPU' | 'DRAM' | 'VGA' | 'BOOT';
export type BootFail = 'dead' | 'cpu' | 'dram' | 'vga' | 'fan' | 'pump' | 'thermal' | 'power' | 'noboot';
export interface BootLine { k: string; v: string; ok: boolean }
export interface BootResult {
  ok: boolean; fail: BootFail | null; led: Led | null;
  /** issue codes (see i18n `why`) that caused the failure */
  causes: string[];
  /** true once the image reaches the monitor */
  display: boolean; lines: BootLine[]; cpuTemp: number;
}

/** The stages of `simulateBoot`, in order, with the failures that stop each one. */
export const BOOT_CHAIN: { id: string; fails: BootFail[] }[] = [
  { id: 'power', fails: ['dead'] }, { id: 'cpu', fails: ['cpu'] }, { id: 'memory', fails: ['dram'] }, { id: 'graphics', fails: ['vga'] },
  { id: 'cooling', fails: ['thermal', 'fan', 'pump'] }, { id: 'load', fails: ['power'] }, { id: 'drive', fails: ['noboot'] },
];

/**
 * Walks the real power-on order: standby power -> CPU -> memory -> graphics -> cooling checks -> load -> boot device.
 * The first stage that cannot pass stops the sequence, exactly like the debug LEDs on a motherboard.
 */
export function simulateBoot(b: Build): BootResult {
  const lines: BootLine[] = [];
  const stop = (fail: BootFail, led: Led | null, causes: string[], display = false, cpuTemp = 35): BootResult => ({ ok: false, fail, led, causes, display, lines, cpuTemp });

  const dead: string[] = [];
  if (!b.board) dead.push('v.noBoard');
  if (!b.psu) dead.push('v.noPsu');
  if (b.board && b.psu && !b.plugs.ATX24) dead.push('v.atx24');
  if (b.board && !b.plugs.PWR_SW) dead.push('v.pwrSw');
  if (dead.length) return stop('dead', null, dead);

  const cpuBad = [...(!b.cpu ? ['v.noCpu'] : []), ...(b.socketOpen ? ['v.socketOpen'] : []), ...(!b.plugs.EPS ? ['v.eps'] : [])];
  if (cpuBad.length) return stop('cpu', 'CPU', cpuBad);
  const cpu = partAs('cpu', b.cpu!);
  lines.push({ k: 'CPU', v: `${cpu.name} @ ${cpu.boost.toFixed(1)} GHz`, ok: true });

  const seated = Object.keys(b.ram).filter((s) => !b.dimmOpen[s]);
  if (!seated.length || seated.length < Object.keys(b.ram).length) return stop('dram', 'DRAM', [seated.length || Object.keys(b.ram).length ? 'v.ramLatch' : 'v.noRam']);
  const total = seated.reduce((n, s) => n + partAs('ram', b.ram[s]).size, 0);
  const speed = Math.min(...seated.map((s) => partAs('ram', b.ram[s]).speed));
  lines.push({ k: 'DRAM', v: `${total} GB ${partAs('ram', b.ram[seated[0]]).type}-${speed} ${dualChannel(b) ? 'Dual-Channel' : 'Single-Channel'}`, ok: true });

  if (b.gpu && gpuSockets(b.gpu.id).some((s) => !b.plugs[s])) return stop('vga', 'VGA', ['v.gpuPower']);
  if (!b.gpu && !cpu.igpu) return stop('vga', 'VGA', ['v.noDisplay']);
  lines.push({ k: 'VGA', v: b.gpu ? `${partAs('gpu', b.gpu.id).name} (PCIe ${b.gpu.slot === 'PCIE3' ? 'x4' : 'x16'})` : `${cpu.name} integrated graphics`, ok: true });

  if (!b.cooler || !b.paste || !b.cooler.tight) {
    lines.push({ k: 'TEMP', v: 'CPU 105 °C', ok: false });
    return stop('thermal', 'CPU', [!b.cooler ? 'v.noCooler' : !b.paste ? 'noPaste' : 'v.coolerLoose'], true, 105);
  }
  if (!b.plugs.CPU_FAN) {
    lines.push({ k: 'CPU_FAN', v: '0 RPM', ok: false });
    return stop('fan', null, [b.plugs.SYS_FAN === 'cb-cpufan' ? 'cpuFanOnSys' : 'v.cpuFan'], true, 78);
  }
  if (isAio(b) && !b.plugs.AIO_PUMP) {
    lines.push({ k: 'AIO_PUMP', v: '0 RPM', ok: false });
    return stop('pump', null, ['v.pump'], true, 96);
  }
  const bud = powerBudget(b);
  if (bud.total > bud.capacity) {
    lines.push({ k: 'POWER', v: `${bud.total} W / ${bud.capacity} W`, ok: false });
    return stop('power', null, ['v.psuWeak'], true, 60);
  }
  const cooler = partAs('cooler', b.cooler.id);
  // Simple steady-state estimate: ambient + rise proportional to heat / cooler rating.
  const cpuTemp = Math.min(95, Math.round(26 + 16 * (cpu.tdp / cooler.rated) + (Object.keys(b.fans).length ? 0 : 6)));
  lines.push({ k: 'TEMP', v: `CPU ${cpuTemp} °C`, ok: true });

  const drives = readyDrives(b);
  if (!drives.length) {
    lines.push({ k: 'BOOT', v: 'No bootable device', ok: false });
    const c = !Object.keys(b.m2).length && !Object.keys(b.bays).length ? ['v.noStorage'] : [];
    if (Object.keys(b.bays).length) {
      if (Object.keys(b.bays).some((k) => !b.plugs[`${k}:data`])) c.push('v.sataData');
      else if (!b.plugs.SATA1 && !b.plugs.SATA2) c.push('v.sataBoard');
      if (Object.keys(b.bays).some((k) => !b.plugs[`${k}:power`])) c.push('v.sataPower');
      else if (!b.plugs.PSU_SATA) c.push('v.sataPsu');
    }
    return stop('noboot', 'BOOT', c, true, cpuTemp);
  }
  for (const d of drives) lines.push({ k: 'BOOT', v: d.startsWith('nvme') || d.startsWith('m2') ? partAs('m2', d).name : partAs('sata', d).name, ok: true });
  return { ok: true, fail: null, led: null, causes: [], display: true, lines, cpuTemp };
}
