import type { Action, Build, FF, Params, Result, Tone } from './types';
import { CONNECTORS, part, partAs, PARTS } from '../data/parts';
import { buildBoard, buildCase, m2Covered, RECOMMENDED_DIMMS } from './layout';
import { powerBudget } from './validate';

/** Pseudo item: the motherboard that is already on the bench, with whatever is installed on it. */
export const BOARD_ASSEMBLY = 'board-assembly';
export const PSU_CABLES = ['cb-atx24', 'cb-eps', 'cb-pcie8', 'cb-pcie16', 'cb-satapwr'];
const CASE_CABLES = ['cb-pwrsw', 'cb-led', 'cb-usb3', 'cb-usb2', 'cb-audio'];
const FASTENER_FOR: Record<string, string> = { board: 'screw-632', psu: 'screw-632', gpu: 'screw-632', bay: 'screw-m3', m2: 'screw-m2' };

const clone = (b: Build): Build => structuredClone(b);
const res = (build: Build, tone: Tone, code: string, p: Params = {}): Result => ({ ok: tone !== 'bad', tone, code, p, build });

export const boardFF = (b: Build): FF | null => (b.board ? partAs('board', b.board.id).ff : null);
export const gpuSockets = (gpuId: string): string[] => {
  const g = partAs('gpu', gpuId);
  return [...(g.pcie8 >= 1 ? ['GPU8_1'] : []), ...(g.pcie8 >= 2 ? ['GPU8_2'] : []), ...(g.pcie16 ? ['GPU16'] : [])];
};
export const isAio = (b: Build) => !!b.cooler && partAs('cooler', b.cooler.id).kind === 'aio';
export const drivesNeedingData = (b: Build) => Object.keys(b.bays).filter((k) => b.plugs[`${k}:data`]);
export const boardSataUsed = (b: Build) => ['SATA1', 'SATA2'].filter((k) => b.plugs[k]);

/** Which drop targets make sense to show for the held item. Wrong-but-plausible targets are included on purpose. */
export function targetsFor(b: Build, item: string): string[] {
  const C = buildCase(b);
  const L = buildBoard(b);
  if (item === BOARD_ASSEMBLY) return C ? ['tray'] : [];
  const p = part(item);
  switch (p.cat) {
    case 'case': return b.caseId ? [] : ['desk'];
    case 'board': return b.board ? [] : ['bench', ...(C ? ['tray'] : [])];
    case 'cpu': return L && !b.cpu ? ['cpu'] : [];
    case 'paste': return b.cpu ? ['paste'] : [];
    case 'cooler': return L && !b.cooler ? ['cooler'] : [];
    case 'ram': return L ? L.dimms.filter((d) => !b.ram[d.id]).map((d) => `ram:${d.id}`) : [];
    case 'm2': return L ? L.m2.filter((s) => !b.m2[s.id]).map((s) => `m2:${s.id}`) : [];
    case 'sata': return C ? Object.keys(C.bays).filter((k) => !b.bays[k]) : [];
    case 'psu': return C && !b.psu ? ['psu'] : [];
    case 'gpu': return L && !b.gpu ? L.pcie.map((s) => `pcie:${s.id}`) : [];
    case 'fan': return C ? Object.keys(C.fans).filter((k) => !b.fans[k]).map((k) => `fan:${k}`) : [];
    case 'fastener': {
      if (p.kind === 'standoffs') return C ? partAs('case', b.caseId!).supports.map((f) => `so:${f}`) : [];
      const out: string[] = [];
      if (b.board?.loc === 'case' && !b.board.screwed) out.push('sc:board');
      if (b.psu && !b.psu.screwed) out.push('sc:psu');
      if (b.gpu && !b.gpu.screwed) out.push('sc:gpu');
      for (const k in b.bays) if (!b.bays[k].screwed) out.push(`sc:${k}`);
      for (const k in b.m2) if (!b.m2[k].screwed) out.push(`sc:${k}`);
      return out;
    }
    case 'cable': {
      const power: string[] = [];
      if (L) power.push('ATX24', 'EPS');
      if (b.gpu) power.push(...gpuSockets(b.gpu.id));
      for (const k in b.bays) power.push(`${k}:power`);
      if (b.psu) power.push('PSU_SATA');
      const data: string[] = [];
      if (L) data.push('SATA1', 'SATA2', 'CPU_FAN', 'AIO_PUMP', 'SYS_FAN', 'PWR_SW', 'PWR_LED', 'USB3', 'USB2', 'HD_AUDIO');
      for (const k in b.bays) data.push(`${k}:data`);
      return (PSU_CABLES.includes(item) ? power : data).filter((s) => !b.plugs[s]);
    }
  }
}

function toTray(b: Build, boardId: string, rot: number): Result {
  const bp = partAs('board', boardId);
  if (!b.caseId) return res(b, 'bad', 'needCase');
  const cp = partAs('case', b.caseId);
  if (!cp.supports.includes(bp.ff)) return res(b, 'bad', 'boardTooBig', { board: bp.name, bff: bp.ff, case: cp.name, cff: cp.supports.join(' / ') });
  if (!b.standoffs) return res(b, 'bad', 'noStandoffs');
  if (b.standoffs !== bp.ff) return res(b, 'bad', 'standoffMismatch', { have: b.standoffs, need: bp.ff });
  if (rot) return res(b, 'bad', 'boardRot');
  if (b.cooler && b.board?.loc === 'bench') {
    const c = partAs('cooler', b.cooler.id);
    if (c.height > cp.maxCooler) return res(b, 'bad', 'coolerHeight', { cooler: c.name, h: c.height, case: cp.name, max: cp.maxCooler });
  }
  const n = clone(b);
  n.board = { id: boardId, loc: 'case', screwed: false };
  return res(n, 'partial', 'boardInCase');
}

function place(b: Build, item: string, target: string, rot: number): Result {
  if (item === BOARD_ASSEMBLY) {
    if (!b.board || b.board.loc === 'case') return res(b, 'bad', 'occupied');
    return target === 'tray' ? toTray(b, b.board.id, rot) : res(b, 'bad', 'wrongPlace', { part: 'board' });
  }
  const p = part(item);
  if (!targetsFor(b, item).includes(target)) return res(b, 'bad', 'wrongPlace', { part: p.cat });
  const n = clone(b);
  const C = b.caseId ? partAs('case', b.caseId) : null;
  const M = b.board ? partAs('board', b.board.id) : null;
  const L = buildBoard(b);

  switch (p.cat) {
    case 'case':
      n.caseId = item;
      return res(n, 'good', 'caseSet', { name: p.name });

    case 'board':
      if (target === 'tray') return toTray(b, item, rot);
      n.board = { id: item, loc: 'bench', screwed: false };
      return res(n, 'good', 'boardOnBench', { name: p.name });

    case 'fastener': {
      if (p.kind === 'standoffs') {
        const ff = target.slice(3) as FF;
        if (b.board?.loc === 'case') return res(b, 'bad', 'standoffBehindBoard');
        const need = boardFF(b);
        if (need && need !== ff) return res(b, 'bad', 'standoffMismatch', { have: ff, need });
        n.standoffs = ff;
        return res(n, 'good', 'standoffs', { ff });
      }
      const at = target.slice(3);
      const cls = at.startsWith('bay') ? 'bay' : at.startsWith('M2') ? 'm2' : at;
      const need = FASTENER_FOR[cls];
      if (item !== need) return res(b, 'bad', 'wrongScrew', { used: p.name, need: part(need).name });
      if (cls === 'board') n.board!.screwed = true;
      else if (cls === 'psu') n.psu!.screwed = true;
      else if (cls === 'gpu') n.gpu!.screwed = true;
      else if (cls === 'bay') n.bays[at].screwed = true;
      else n.m2[at].screwed = true;
      return res(n, 'good', 'screwed');
    }

    case 'cpu':
      if (p.socket !== M!.socket) return res(b, 'bad', 'cpuSocket', { cpu: p.name, cs: p.socket, board: M!.name, bs: M!.socket });
      if (!b.socketOpen) return res(b, 'bad', 'socketClosed');
      if (rot) return res(b, 'bad', 'cpuRot');
      n.cpu = item;
      return res(n, 'partial', 'cpuIn', { name: p.name });

    case 'paste':
      if (b.cooler) return res(b, 'bad', 'pasteUnderCooler');
      if (b.socketOpen) return res(b, 'bad', 'pasteBeforeClose');
      if (b.paste) return res(b, 'bad', 'pasteTwice');
      n.paste = true;
      return res(n, 'good', 'pasteOn');

    case 'ram': {
      const slot = target.slice(4);
      if (p.type !== M!.ram) return res(b, 'bad', 'ramGen', { ram: p.name, rt: p.type, board: M!.name, bt: M!.ram });
      if (!b.dimmOpen[slot]) return res(b, 'bad', 'dimmClosed', { slot });
      if (rot) return res(b, 'bad', 'ramNotch');
      n.ram[slot] = item;
      n.dimmOpen[slot] = false;
      if (!RECOMMENDED_DIMMS.includes(slot) && !RECOMMENDED_DIMMS.every((s) => b.ram[s])) return res(n, 'warn', 'ramSlot', { slots: usedSlots(n) });
      return res(n, 'good', 'ramIn', { slot });
    }

    case 'm2': {
      const slot = target.slice(3);
      if (m2Covered(b, slot)) return res(b, 'bad', 'm2UnderGpu', { slot });
      if (p.iface === 'SATA' && !L!.m2.find((s) => s.id === slot)!.sata) return res(b, 'bad', 'm2Sata', { slot });
      if (rot) return res(b, 'bad', 'm2Key');
      n.m2[slot] = { id: item, screwed: false };
      return res(n, 'partial', 'm2In', { slot });
    }

    case 'sata':
      if (rot) return res(b, 'bad', 'driveRot');
      n.bays[target] = { id: item, screwed: false };
      return res(n, 'partial', 'driveIn');

    case 'cooler': {
      if (!b.cpu) return res(b, 'bad', 'coolerNoCpu');
      if (b.socketOpen) return res(b, 'bad', 'coolerSocketOpen');
      if (!p.sockets.includes(M!.socket)) return res(b, 'bad', 'coolerSocket', { cooler: p.name, list: p.sockets.join(', '), bs: M!.socket });
      if (p.kind === 'aio') {
        if (b.board!.loc !== 'case' || !C) return res(b, 'bad', 'aioNeedsCase');
        if (p.rad > C.maxRad) return res(b, 'bad', 'radiatorSize', { rad: p.rad, case: C.name, max: C.maxRad });
      } else if (C && b.board!.loc === 'case' && p.height > C.maxCooler) {
        return res(b, 'bad', 'coolerHeight', { cooler: p.name, h: p.height, case: C.name, max: C.maxCooler });
      }
      n.cooler = { id: item, tight: false };
      if (!b.paste) return res(n, 'warn', 'noPaste');
      const cpu = partAs('cpu', b.cpu);
      if (p.rated < cpu.maxW) return res(n, 'warn', 'coolerWeak', { cooler: p.name, rated: p.rated, cpu: cpu.name, w: cpu.maxW });
      return res(n, 'partial', 'coolerOn');
    }

    case 'psu':
      if (rot) return res(b, 'bad', 'psuRot');
      n.psu = { id: item, screwed: false };
      return res(n, 'partial', 'psuIn');

    case 'gpu': {
      const slot = L!.pcie.find((s) => `pcie:${s.id}` === target)!;
      if (b.board!.loc !== 'case' || !C) return res(b, 'bad', 'gpuNeedsCase');
      if (slot.type === 'x1') return res(b, 'bad', 'gpuSlotX1');
      if (!b.covers.includes(slot.id)) return res(b, 'bad', 'coversOn');
      if (p.len > C.maxGpu) return res(b, 'bad', 'gpuLong', { gpu: p.name, len: p.len, case: C.name, max: C.maxGpu });
      if (rot) return res(b, 'bad', 'gpuRot');
      n.gpu = { id: item, slot: slot.id, screwed: false };
      return slot.type === 'x4' ? res(n, 'warn', 'gpuX4') : res(n, 'partial', 'gpuIn');
    }

    case 'fan':
      if (p.size > C!.maxFan) return res(b, 'bad', 'fanSize', { size: p.size, case: C!.name, max: C!.maxFan });
      if (rot) return res(b, 'bad', 'fanRot');
      n.fans[target.slice(4)] = item;
      return res(n, 'good', 'fanIn');

    case 'cable':
      return plug(b, item, target);
  }
}

function plug(b: Build, item: string, socket: string): Result {
  const n = clone(b);
  const cable = part(item);
  const right = CONNECTORS[socket].accepts;
  const inCase = b.board?.loc === 'case';
  if (PSU_CABLES.includes(item) && !b.psu && !socket.endsWith(':power')) return res(b, 'bad', 'needPsu', { cable: cable.name });

  if (item !== right) {
    const pair = [item, right].sort().join('+');
    if (pair === 'cb-eps+cb-pcie8') return res(b, 'bad', 'epsVsPcie', { cable: cable.name });
    if (pair === 'cb-audio+cb-usb2') return res(b, 'bad', 'audioUsb', { cable: cable.name, socket });
    // Fan headers share the same plug: the fan spins, but the board monitors the wrong header.
    if (item === 'cb-cpufan' && socket === 'SYS_FAN' && b.cooler) {
      n.plugs[socket] = item;
      return res(n, 'warn', 'cpuFanOnSys');
    }
    if (item === 'cb-sysfan' && socket === 'CPU_FAN') return res(b, 'bad', 'sysOnCpuFan');
    return res(b, 'bad', 'wrongConnector', { cable: cable.name, socket, right: part(right).name });
  }

  if (item === 'cb-cpufan' || item === 'cb-pump') {
    if (!b.cooler || (item === 'cb-pump' && !isAio(b))) return res(b, 'bad', item === 'cb-pump' ? 'needAio' : 'needCooler');
    if (Object.values(b.plugs).includes(item)) return res(b, 'bad', 'cableUsed', { cable: cable.name });
  }
  if (item === 'cb-sysfan' && !Object.keys(b.fans).length) return res(b, 'bad', 'needFan');
  if (CASE_CABLES.includes(item) && !b.caseId) return res(b, 'bad', 'needCase');
  const onBoard = !socket.includes(':') && socket !== 'PSU_SATA';
  if (onBoard && !inCase && item !== 'cb-cpufan') return res(b, 'bad', 'boardNotInCase', { cable: cable.name });
  if (/^SATA\d/.test(socket) && drivesNeedingData(b).length <= boardSataUsed(b).length) return res(b, 'bad', 'sataDriveFirst');
  if (socket === 'PSU_SATA' && !Object.keys(b.bays).some((k) => b.plugs[`${k}:power`])) return res(b, 'bad', 'sataPowerFirst');
  if (b.psu) {
    const psu = partAs('psu', b.psu.id);
    const used8 = ['GPU8_1', 'GPU8_2'].filter((s) => b.plugs[s]).length;
    if ((item === 'cb-pcie16' && !psu.pcie16) || (item === 'cb-pcie8' && used8 >= psu.pcie8)) return res(b, 'bad', 'psuNoCable', { psu: psu.name, cable: cable.name });
  }
  n.plugs[socket] = item;
  n.routed = false;
  const halfDone = /:(data|power)$/.test(socket);
  return halfDone ? res(n, 'partial', 'plugHalf') : res(n, 'good', 'plugged', { cable: cable.name, socket });
}

const usedSlots = (b: Build) => Object.keys(b.ram).sort().join(' + ');

/** Click-type operations (levers, clips, covers...) that are possible right now. */
export function availableActs(b: Build): string[] {
  const out: string[] = [];
  const L = buildBoard(b);
  if (!b.esd) out.push('esd');
  if (L && !b.cooler) out.push(b.socketOpen ? 'socket:close' : 'socket:open');
  if (L) for (const d of L.dimms) {
    if (!b.ram[d.id]) out.push(b.dimmOpen[d.id] ? `dimm:close:${d.id}` : `dimm:open:${d.id}`);
    else if (b.dimmOpen[d.id]) out.push(`dimm:latch:${d.id}`);
  }
  if (b.board?.loc === 'bench' && b.caseId) out.push('board:pickup');
  if (b.board?.loc === 'case' && !b.gpu && L) for (const s of L.pcie) if (s.type !== 'x1' && !b.covers.includes(s.id)) out.push(`covers:${s.id}`);
  if (b.cooler && !b.cooler.tight) out.push('cooler:tighten');
  if (b.board?.loc === 'case' && !b.routed && b.plugs.ATX24) out.push('route');
  return out;
}

/** What the player pointed at or chose, with the numbers of this very build, for the explanation. */
function answer(b: Build, got: string): Params {
  const { total, recommended } = powerBudget(b);
  const hit = installedKeys(b).find((x) => (got === 'drive' ? ['bay1', 'm2'] : [got]).includes(x.key.split(':')[0]));
  const item = hit?.item ?? got;
  return { item, part: PARTS.find((p) => p.id === item)?.cat ?? got, w: total, rec: recommended };
}

function act(b: Build, id: string): Result {
  const n = clone(b);
  if (id === 'inspect') { n.inspected = true; return res(n, 'good', 'inspected'); }
  if (id.startsWith('ident:')) {
    const [, want, got] = id.split(':');
    if (want !== got) return res(b, 'bad', `ident.${want}`, answer(b, got));
    n.ident = [...new Set([...b.ident, want])];
    return res(n, 'good', `identOk.${want}`);
  }
  if (id === 'socket:open' && b.cooler) return res(b, 'bad', 'socketUnderCooler');
  if (!availableActs(b).includes(id)) return res(b, 'bad', 'notNow');
  const [k, op, arg] = id.split(':');
  if (k === 'esd') { n.esd = true; return res(n, 'good', 'esd'); }
  if (k === 'socket') { n.socketOpen = op === 'open'; return res(n, 'good', op === 'open' ? 'socketOpened' : b.cpu ? 'socketClosedOk' : 'socketClosedEmpty'); }
  if (k === 'dimm') { n.dimmOpen[arg] = op === 'open'; return res(n, 'good', op === 'open' ? 'dimmOpened' : op === 'latch' ? 'dimmLatched' : 'dimmShut', { slot: arg }); }
  if (k === 'covers') { n.covers = [...b.covers, op]; return res(n, 'good', 'coversOff'); }
  if (k === 'cooler') { n.cooler!.tight = true; return res(n, 'good', 'coolerTight'); }
  if (k === 'route') { n.routed = true; return res(n, 'good', 'routed'); }
  return res(b, 'bad', 'notNow');
}

/** Things that must be taken off before `key` can be removed. Empty array = free to remove. */
export function removeBlockers(b: Build, key: string): string[] {
  const plugs = (ids: string[]) => ids.filter((s) => b.plugs[s]).map((s) => `plug:${s}`);
  const withCable = (ids: string[]) => Object.keys(b.plugs).filter((s) => ids.includes(b.plugs[s])).map((s) => `plug:${s}`);
  switch (key.split(':')[0]) {
    case 'case': return [...(b.board?.loc === 'case' ? ['board'] : []), ...(b.psu ? ['psu'] : []), ...Object.keys(b.bays), ...Object.keys(b.fans).map((f) => `fan:${f}`)];
    case 'standoffs': return b.board?.loc === 'case' ? ['board'] : [];
    case 'board':
      if (b.board?.loc === 'case') return [...(b.gpu ? ['gpu'] : []), ...(isAio(b) ? ['cooler'] : []), ...Object.keys(b.plugs).filter((s) => !s.includes(':') && s !== 'PSU_SATA' && !s.startsWith('GPU') && b.plugs[s] !== 'cb-cpufan').map((s) => `plug:${s}`)];
      return [...(b.cooler ? ['cooler'] : []), ...(b.cpu ? ['cpu'] : []), ...Object.keys(b.ram).map((s) => `ram:${s}`), ...Object.keys(b.m2).map((s) => `m2:${s}`)];
    case 'cpu': return b.cooler ? ['cooler'] : [];
    case 'm2': return m2Covered(b, key.slice(3)) ? ['gpu'] : [];
    case 'cooler': return withCable(['cb-cpufan', 'cb-pump']);
    case 'gpu': return plugs(['GPU8_1', 'GPU8_2', 'GPU16']);
    case 'psu': return plugs(['ATX24', 'EPS', 'GPU8_1', 'GPU8_2', 'GPU16', 'PSU_SATA']);
    case 'bay1': case 'bay2': return plugs([`${key}:data`, `${key}:power`]);
    case 'fan': return Object.keys(b.fans).length === 1 ? withCable(['cb-sysfan']) : [];
    case 'plug': {
      const s = key.slice(5);
      if (s.endsWith(':data')) return boardSataUsed(b).length >= drivesNeedingData(b).length ? plugs([boardSataUsed(b).at(-1)!]) : [];
      if (s.endsWith(':power') && b.plugs.PSU_SATA && Object.keys(b.bays).filter((k) => b.plugs[`${k}:power`]).length === 1) return ['plug:PSU_SATA'];
      return [];
    }
    default: return [];
  }
}

export function installedKeys(b: Build): { key: string; item: string }[] {
  const out: { key: string; item: string }[] = [];
  if (b.caseId) out.push({ key: 'case', item: b.caseId });
  if (b.standoffs) out.push({ key: 'standoffs', item: 'standoffs' });
  if (b.board) out.push({ key: 'board', item: b.board.id });
  if (b.cpu) out.push({ key: 'cpu', item: b.cpu });
  for (const s in b.ram) out.push({ key: `ram:${s}`, item: b.ram[s] });
  for (const s in b.m2) out.push({ key: `m2:${s}`, item: b.m2[s].id });
  for (const s in b.bays) out.push({ key: s, item: b.bays[s].id });
  if (b.cooler) out.push({ key: 'cooler', item: b.cooler.id });
  if (b.psu) out.push({ key: 'psu', item: b.psu.id });
  if (b.gpu) out.push({ key: 'gpu', item: b.gpu.id });
  for (const s in b.fans) out.push({ key: `fan:${s}`, item: b.fans[s] });
  for (const s in b.plugs) out.push({ key: `plug:${s}`, item: b.plugs[s] });
  return out;
}

function remove(b: Build, key: string): Result {
  const blockers = removeBlockers(b, key);
  if (blockers.length) return res(b, 'bad', 'removeBlocked', { first: blockers.join(',') });
  const n = clone(b);
  const arg = key.slice(key.indexOf(':') + 1);
  const had = installedKeys(b).find((k) => k.key === key);
  if (!had) return res(b, 'bad', 'notNow');
  switch (key.split(':')[0]) {
    case 'case': n.caseId = null; n.standoffs = null; n.covers = []; break;
    case 'standoffs': n.standoffs = null; break;
    case 'board':
      if (n.board!.loc === 'case') { n.board = { ...n.board!, loc: 'bench', screwed: false }; n.covers = []; } else { n.board = null; n.socketOpen = false; n.dimmOpen = {}; }
      break;
    case 'cpu': n.cpu = null; n.paste = false; n.socketOpen = true; break;
    case 'ram': delete n.ram[arg]; n.dimmOpen[arg] = true; break;
    case 'm2': delete n.m2[arg]; break;
    case 'bay1': case 'bay2': delete n.bays[key]; break;
    // Lifting a cooler ruins the paste layer: it must be cleaned and re-applied.
    case 'cooler': n.cooler = null; n.paste = false; break;
    case 'psu': n.psu = null; break;
    case 'gpu': n.gpu = null; break;
    case 'fan': delete n.fans[arg]; break;
    case 'plug': delete n.plugs[arg]; n.routed = false; break;
  }
  n.booted = false;
  return res(n, 'good', key === 'cooler' && b.paste ? 'removedCooler' : 'removed', { item: had.item });
}

/** The single entry point that changes a build. Never mutates its input. */
export function apply(b: Build, a: Action): Result {
  if (a.t === 'place') return place(b, a.item, a.target, ((a.rot ?? 0) % 360 + 360) % 360);
  if (a.t === 'act') return act(b, a.id);
  return remove(b, a.key);
}

export const allItems = PARTS.map((p) => p.id);
