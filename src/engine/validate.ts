import type { Build, Issue, Params } from './types';
import { partAs } from '../data/parts';
import { buildBoard, RECOMMENDED_DIMMS } from './layout';
import { boardSataUsed, drivesNeedingData, gpuSockets, isAio } from './rules';

export interface Budget { total: number; recommended: number; capacity: number; rows: { k: string; w: number }[] }
/** Estimated peak draw. Recommended capacity leaves 30 % headroom for transients and efficiency. */
export function powerBudget(b: Build): Budget {
  const rows = [
    { k: 'cpu', w: b.cpu ? partAs('cpu', b.cpu).maxW : 0 },
    { k: 'gpu', w: b.gpu ? partAs('gpu', b.gpu.id).watts : 0 },
    { k: 'board', w: b.board ? 50 : 0 },
    { k: 'ram', w: Object.keys(b.ram).length * 5 },
    { k: 'storage', w: (Object.keys(b.m2).length + Object.keys(b.bays).length) * 8 },
    { k: 'cooling', w: Object.keys(b.fans).length * 3 + (b.cooler ? (isAio(b) ? 15 : 3) : 0) },
  ];
  const total = rows.reduce((s, r) => s + r.w, 0);
  return { total, recommended: Math.ceil((total * 1.3) / 50) * 50, capacity: b.psu ? partAs('psu', b.psu.id).watts : 0, rows };
}

export const readyDrives = (b: Build) => {
  const sataOk = !!b.plugs.PSU_SATA;
  const wired = Object.keys(b.bays).filter((k) => b.plugs[`${k}:data`] && b.plugs[`${k}:power`] && sataOk).slice(0, boardSataUsed(b).length);
  return [...Object.keys(b.m2).map((k) => b.m2[k].id), ...wired.map((k) => b.bays[k].id)];
};
export const dualChannel = (b: Build) => {
  const ch = new Set(Object.keys(b.ram).map((s) => s[0]));
  return ch.size === 2;
};

export function validate(b: Build): Issue[] {
  const out: Issue[] = [];
  const err = (code: string, p: Params = {}) => out.push({ code, sev: 'error', p });
  const warn = (code: string, p: Params = {}) => out.push({ code, sev: 'warning', p });

  if (!b.caseId) err('v.noCase');
  if (!b.board) { err('v.noBoard'); return out; }
  const L = buildBoard(b)!;
  const M = partAs('board', b.board.id);
  if (b.board.loc === 'bench') err('v.boardBench');
  else if (!b.board.screwed) err('v.boardLoose');
  if (b.board.loc === 'case' && b.standoffs !== M.ff) err('standoffMismatch', { have: b.standoffs ?? '-', need: M.ff });

  // CPU and cooling
  if (!b.cpu) err('v.noCpu');
  else {
    const cpu = partAs('cpu', b.cpu);
    if (cpu.socket !== M.socket) err('cpuSocket', { cpu: cpu.name, cs: cpu.socket, board: M.name, bs: M.socket });
    if (b.socketOpen) err('v.socketOpen');
    if (!b.cooler) err('v.noCooler');
    else {
      const c = partAs('cooler', b.cooler.id);
      if (!c.sockets.includes(M.socket)) err('coolerSocket', { cooler: c.name, list: c.sockets.join(', '), bs: M.socket });
      if (!b.paste) err('noPaste');
      if (!b.cooler.tight) err('v.coolerLoose');
      if (!b.plugs.CPU_FAN) {
        if (b.plugs.SYS_FAN === 'cb-cpufan') err('cpuFanOnSys');
        else err('v.cpuFan');
      }
      if (c.kind === 'aio' && !b.plugs.AIO_PUMP) err('v.pump');
      if (c.rated < cpu.maxW) warn('coolerWeak', { cooler: c.name, rated: c.rated, cpu: cpu.name, w: cpu.maxW });
    }
  }

  // Memory
  const sticks = Object.keys(b.ram);
  if (!sticks.length) err('v.noRam');
  for (const s of sticks) {
    const r = partAs('ram', b.ram[s]);
    if (r.type !== M.ram) err('ramGen', { ram: r.name, rt: r.type, board: M.name, bt: M.ram });
    if (b.dimmOpen[s]) err('v.ramLatch', { slot: s });
  }
  if (sticks.length === 1) warn('v.ramSingle');
  if (sticks.length && sticks.length <= 2 && sticks.some((s) => !RECOMMENDED_DIMMS.includes(s))) warn('ramSlot', { slots: sticks.sort().join(' + ') });
  if (new Set(Object.values(b.ram)).size > 1) warn('v.ramMixed');

  // Storage
  if (!Object.keys(b.m2).length && !Object.keys(b.bays).length) err('v.noStorage');
  for (const k in b.m2) {
    if (!b.m2[k].screwed) err('v.m2Loose', { slot: k });
    if (partAs('m2', b.m2[k].id).iface === 'SATA' && !L.m2.find((s) => s.id === k)?.sata) err('m2Sata', { slot: k });
  }
  for (const k in b.bays) {
    if (!b.plugs[`${k}:data`]) err('v.sataData');
    if (!b.plugs[`${k}:power`]) err('v.sataPower');
    if (!b.bays[k].screwed) warn('v.driveLoose');
  }
  if (drivesNeedingData(b).length > boardSataUsed(b).length) err('v.sataBoard');
  if (Object.keys(b.bays).some((k) => b.plugs[`${k}:power`]) && !b.plugs.PSU_SATA) err('v.sataPsu');

  // Power
  if (!b.psu) err('v.noPsu');
  else {
    const psu = partAs('psu', b.psu.id);
    const bud = powerBudget(b);
    if (!b.psu.screwed) err('v.psuLoose');
    if (bud.total > psu.watts) err('v.psuWeak', { psu: psu.name, w: bud.total, rec: bud.recommended });
    else if (bud.recommended > psu.watts) warn('v.psuTight', { psu: psu.name, w: bud.total, rec: bud.recommended });
    if (!b.plugs.ATX24) err('v.atx24');
    if (!b.plugs.EPS) err('v.eps');
  }

  // Graphics
  if (b.gpu) {
    const g = partAs('gpu', b.gpu.id);
    const missing = gpuSockets(b.gpu.id).filter((s) => !b.plugs[s]);
    if (missing.length) err('v.gpuPower', { gpu: g.name, n: missing.length });
    if (!b.gpu.screwed) err('v.gpuLoose');
    if (L.pcie.find((s) => s.id === b.gpu!.slot)?.type === 'x4') warn('gpuX4');
    if (b.caseId && g.len > partAs('case', b.caseId).maxGpu) err('gpuLong', { gpu: g.name, len: g.len, case: partAs('case', b.caseId).name, max: partAs('case', b.caseId).maxGpu });
  } else if (b.cpu && !partAs('cpu', b.cpu).igpu) err('v.noDisplay', { cpu: partAs('cpu', b.cpu).name });

  // Case connections
  if (!b.plugs.PWR_SW) err('v.pwrSw');
  if (!b.plugs.PWR_LED) warn('v.led');
  if (!b.plugs.USB3) warn('v.usb3');
  if (!b.plugs.USB2) warn('v.usb2');
  if (!b.plugs.HD_AUDIO) warn('v.audio');
  if (!Object.keys(b.fans).length) warn('v.noCaseFan');
  else if (b.plugs.SYS_FAN !== 'cb-sysfan') warn('v.sysFan');
  if (!b.routed) warn('v.unrouted');
  if (!b.esd) warn('v.noEsd');
  return out;
}

export const errorsOf = (b: Build) => validate(b).filter((i) => i.sev === 'error');
