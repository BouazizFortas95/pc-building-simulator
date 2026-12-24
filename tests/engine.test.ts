import { describe, expect, it } from 'vitest';
import { emptyBuild, type Action, type Build } from '../src/engine/types';
import { apply, BOARD_ASSEMBLY, availableActs, installedKeys, removeBlockers, targetsFor } from '../src/engine/rules';
import { currentStep, solve, STEPS } from '../src/engine/steps';
import { errorsOf, powerBudget, validate } from '../src/engine/validate';
import { simulateBoot } from '../src/engine/boot';
import { KITS, kit, PARTS, CONNECTORS, partAs, partsOf, type Kit } from '../src/data/parts';
import { pose } from '../src/engine/layout';
import { ORDERS, orderChecks, scenarioBuild, SCENARIOS, sequenceViolations } from '../src/engine/modes';
import { computeScore, timeFactor } from '../src/engine/score';

const place = (item: string, target: string, rot = 0): Action => ({ t: 'place', item, target, rot });
const act = (id: string): Action => ({ t: 'act', id });
const run = (b: Build, ...as: Action[]) => as.reduce((s, a) => { const r = apply(s, a); if (!r.ok) throw new Error(r.code); return r.build; }, b);
const code = (b: Build, a: Action) => apply(b, a).code;
const atx = kit('atx-intel');

describe('complete assembly', () => {
  it.each(KITS)('$id: empty case to a clean first boot', (k) => {
    const b = solve(k, 10);
    expect(validate(b)).toEqual([]);
    expect(simulateBoot(b)).toMatchObject({ ok: true, fail: null });
    expect(currentStep(b, k, 10)?.id).toBe('power');
  });
  it('every level can start from the result of the previous one', () => {
    for (const k of KITS) for (let l = 1; l <= 10; l++) expect(() => solve(k, l)).not.toThrow();
  });
  it('does not mutate its input and survives a JSON round trip', () => {
    const b = solve(atx, 5); const before = JSON.stringify(b);
    apply(b, place('paste', 'paste'));
    expect(JSON.stringify(b)).toBe(before);
    expect(validate(JSON.parse(before))).toEqual(validate(b));
  });
});

describe('every component', () => {
  // For each catalogue part, some kit must exist in which the part installs and the PC boots.
  const base: Partial<Record<string, Partial<Kit>>> = {};
  const candidates = (cat: string, id: string): Kit[] => KITS.flatMap((k) => partsOf('board').flatMap((m) => partsOf('cpu').flatMap((c) => partsOf('cooler').map((co) => ({ ...k, ram: partsOf('ram').find((r) => partAs('ram', r.id).type === partAs('board', m.id).ram)!.id, psu: 'psu-1200', gpu: 'gpu-3050', board: m.id, cpu: c.id, cooler: co.id, ...base[cat], [cat]: id })))));
  const cats = ['case', 'board', 'cpu', 'ram', 'm2', 'sata', 'gpu', 'psu', 'cooler', 'fan'];
  it.each(PARTS.filter((p) => cats.includes(p.cat) && p.id !== 'm2-sata').map((p) => [p.id, p.cat]))('%s installs and boots', (id, cat) => {
    const ok = candidates(cat, id).some((k) => { try { const b = solve(k, 10); return installedKeys(b).some((x) => x.item === id) && simulateBoot(b).ok; } catch { return false; } });
    expect(ok).toBe(true);
  });
  it('M.2 SATA drive only works in the slot that supports it', () => {
    const b = solve(atx, 3);
    expect(code(b, place('m2-sata', 'm2:M2_1'))).toBe('m2Sata');
    expect(apply(b, place('m2-sata', 'm2:M2_2')).ok).toBe(true);
  });
});

describe('compatibility', () => {
  it('rejects every CPU / board pair with different sockets and accepts matching ones', () => {
    for (const m of partsOf('board')) for (const c of partsOf('cpu')) {
      const b = run(emptyBuild(), place(m.id, 'bench'), act('socket:open'));
      const same = partAs('board', m.id).socket === partAs('cpu', c.id).socket;
      expect(code(b, place(c.id, 'cpu'))).toBe(same ? 'cpuIn' : 'cpuSocket');
    }
  });
  it('rejects DDR4 in DDR5 boards and DDR5 in DDR4 boards', () => {
    for (const m of partsOf('board')) for (const r of partsOf('ram')) {
      const b = run(emptyBuild(), place(m.id, 'bench'), act('dimm:open:A2'));
      const same = partAs('board', m.id).ram === partAs('ram', r.id).type;
      expect(code(b, place(r.id, 'ram:A2'))).toBe(same ? 'ramIn' : 'ramGen');
    }
  });
  it('enforces orientation, levers and clips', () => {
    let b = run(emptyBuild(), place('mb-z790-atx', 'bench'));
    expect(code(b, place('cpu-14600k', 'cpu'))).toBe('socketClosed');
    b = run(b, act('socket:open'));
    expect(code(b, place('cpu-14600k', 'cpu', 90))).toBe('cpuRot');
    expect(code(b, place('ram-d5-16', 'ram:A2'))).toBe('dimmClosed');
    b = run(b, act('dimm:open:A2'));
    expect(code(b, place('ram-d5-16', 'ram:A2', 180))).toBe('ramNotch');
  });
  it('enforces form factor and standoffs', () => {
    const itx = run(emptyBuild(), place('case-itx', 'desk'), place('mb-z790-atx', 'bench'));
    expect(code(itx, place(BOARD_ASSEMBLY, 'tray'))).toBe('boardTooBig');
    const b = run(emptyBuild(), place('case-atx', 'desk'), place('mb-b550m-d4', 'bench'));
    expect(code(b, place(BOARD_ASSEMBLY, 'tray'))).toBe('noStandoffs');
    expect(code(b, place('standoffs', 'so:ATX'))).toBe('standoffMismatch');
    expect(code(run(b, place('standoffs', 'so:mATX')), place(BOARD_ASSEMBLY, 'tray'))).toBe('boardInCase');
  });
  it('checks cooler height, radiator size and GPU length against the case', () => {
    const k = kit('itx-amd');
    const b = run(solve(k, 5), place('paste', 'paste'));
    expect(code(b, place('cool-dual', 'cooler'))).toBe('coolerHeight');
    expect(code(b, place('cool-aio360', 'cooler'))).toBe('radiatorSize');
    expect(code(b, place('cool-stock-intel', 'cooler'))).toBe('coolerSocket');
    const g = run(solve(k, 7), act('covers:PCIE1'));
    expect(code(g, place('gpu-5090', 'pcie:PCIE1'))).toBe('gpuLong');
  });
  it('checks screw types', () => {
    expect(code(solve(atx, 1), place('screw-m3', 'sc:board'))).toBe('wrongPlace');
    const b = run(solve(atx, 4), place(BOARD_ASSEMBLY, 'tray'));
    expect(code(b, place('screw-m3', 'sc:board'))).toBe('wrongScrew');
    expect(code(b, place('screw-632', 'sc:board'))).toBe('screwed');
  });
});

describe('GPU installation', () => {
  const b = solve(atx, 7);
  it('needs covers removed, the x16 slot and the case', () => {
    expect(code(b, place('gpu-4070s', 'pcie:PCIE1'))).toBe('coversOn');
    expect(code(b, place('gpu-4070s', 'pcie:PCIE2'))).toBe('gpuSlotX1');
    expect(code(solve(atx, 4), place('gpu-4070s', 'pcie:PCIE1'))).toBe('gpuNeedsCase');
    expect(code(run(b, act('covers:PCIE1')), place('gpu-4070s', 'pcie:PCIE1'))).toBe('gpuIn');
    expect(apply(run(b, act('covers:PCIE3')), place('gpu-4070s', 'pcie:PCIE3'))).toMatchObject({ ok: true, tone: 'warn', code: 'gpuX4' });
  });
});

describe('cables', () => {
  const full = solve(kit('itx-amd'), 10);
  it('accepts exactly one cable type per connector', () => {
    const bare: Build = { ...full, plugs: { 'bay1:data': 'cb-satadata', 'bay1:power': 'cb-satapwr' } };
    for (const item of partsOf('cable')) for (const s of targetsFor(bare, item.id)) {
      const r = apply(bare, place(item.id, s));
      const fits = CONNECTORS[s].accepts === item.id;
      if (item.id === 'cb-cpufan' && s === 'SYS_FAN') expect(r).toMatchObject({ ok: true, tone: 'warn' });
      else expect(r.ok, `${item.id} -> ${s}: ${r.code}`).toBe(fits);
    }
  });
  it('explains the two classic mix-ups', () => {
    const b: Build = { ...full, plugs: {} };
    expect(code(b, place('cb-pcie8', 'EPS'))).toBe('epsVsPcie');
    expect(code(b, place('cb-eps', 'GPU8_1'))).toBe('epsVsPcie');
    expect(code(b, place('cb-audio', 'USB2'))).toBe('audioUsb');
  });
  it('needs a PSU that has the cable', () => {
    const b = { ...solve(atx, 8), plugs: {}, psu: { id: 'psu-650', screwed: true } };
    expect(code(b, place('cb-pcie16', 'GPU16'))).toBe('psuNoCable');
  });
});

describe('first boot', () => {
  const good = solve(atx, 10);
  const without = (f: (b: Build) => void) => { const b = structuredClone(good); f(b); return simulateBoot(b); };
  it.each([
    ['ATX24', 'dead'], ['PWR_SW', 'dead'], ['EPS', 'cpu'], ['GPU16', 'vga'], ['CPU_FAN', 'fan'],
  ])('missing %s -> %s', (plug, fail) => expect(without((b) => { delete b.plugs[plug]; }).fail).toBe(fail));
  it('reports memory, heat, load and boot-device faults at the right stage', () => {
    expect(without((b) => { b.ram = {}; })).toMatchObject({ fail: 'dram', led: 'DRAM', display: false });
    expect(without((b) => { b.paste = false; }).fail).toBe('thermal');
    expect(without((b) => { b.cooler = null; }).fail).toBe('thermal');
    expect(without((b) => { b.psu!.id = 'psu-450'; b.gpu!.id = 'gpu-5090'; }).fail).toBe('power');
    expect(without((b) => { b.m2 = {}; b.bays = {}; })).toMatchObject({ fail: 'noboot', led: 'BOOT', display: true });
    expect(without((b) => { b.gpu = null; }).ok).toBe(true); // 14600K has integrated graphics
    expect(without((b) => { b.gpu = null; b.cpu = 'cpu-12100f'; }).fail).toBe('vga');
  });
  it('every failure names at least one cause that validation also reports', () => {
    for (const p of Object.keys(good.plugs)) {
      const b = structuredClone(good); delete b.plugs[p];
      const r = simulateBoot(b);
      if (!r.ok) for (const c of r.causes) expect(validate(b).map((i) => i.code)).toContain(c);
    }
  });
  it('an empty build never boots', () => expect(simulateBoot(emptyBuild()).ok).toBe(false));
  it('power budget adds up', () => { const p = powerBudget(good); expect(p.rows.reduce((n, r) => n + r.w, 0)).toBe(p.total); expect(p.capacity).toBeGreaterThan(p.recommended - 1); });
});

describe('removal', () => {
  it.each(KITS)('$id can be completely taken apart again', (k) => {
    let b = solve(k, 10);
    for (let i = 0; i < 200 && installedKeys(b).length; i++) {
      const key = installedKeys(b).map((x) => x.key).find((x) => !removeBlockers(b, x).length);
      expect(key, `stuck with ${installedKeys(b).map((x) => x.key)}`).toBeTruthy();
      b = run(b, { t: 'remove', key: key! });
    }
    expect(installedKeys(b)).toEqual([]);
  });
  it('lifting the cooler ruins the paste', () => {
    const b = run(solve(atx, 10), { t: 'remove', key: 'plug:CPU_FAN' }, { t: 'remove', key: 'cooler' });
    expect(b.paste).toBe(false);
  });
});

describe('modes', () => {
  it.each(SCENARIOS)('scenario $id fails to boot and is repairable with normal actions', (s) => {
    let seed = 7;
    const { build, kitId } = scenarioBuild(s.id, () => ((seed = (seed * 16807) % 2147483647) / 2147483647));
    expect(simulateBoot(build).ok).toBe(false);
    let b = build;
    if (s.id === 'overload') {
      for (const p of ['ATX24', 'EPS', 'GPU8_1', 'GPU8_2', 'PSU_SATA']) b = run(b, { t: 'remove', key: `plug:${p}` });
      b = run(b, { t: 'remove', key: 'psu' });
    }
    if (!b.paste) b = run(b, ...(b.plugs.CPU_FAN ? [{ t: 'remove', key: 'plug:CPU_FAN' } as Action] : []), ...(b.plugs.AIO_PUMP ? [{ t: 'remove', key: 'plug:AIO_PUMP' } as Action] : []));
    b = solve(kit(kitId), 10, b);
    expect(errorsOf(b)).toEqual([]);
    expect(simulateBoot(b).ok).toBe(true);
  });
  it('every order can be fulfilled', () => {
    const answer: Record<string, Partial<Kit>> = {
      office: { board: 'mb-b760m-d4', case: 'case-matx', cpu: 'cpu-14600k' },
      compact: kit('itx-amd'),
      extreme: { ram: 'ram-d5-32', gpu: 'gpu-5090', psu: 'psu-1200', cooler: 'cool-aio360' },
    };
    for (const o of ORDERS) {
      const b = solve({ ...kit(o.id === 'office' ? 'matx-amd' : 'atx-intel'), ...answer[o.id] }, 10);
      expect(orderChecks(o, b).filter((c) => !c.ok)).toEqual([]);
      expect(errorsOf(b)).toEqual([]);
      expect(simulateBoot(b).ok).toBe(true);
    }
  });
  it('scores a clean run 100 and punishes order, mistakes and time', () => {
    const b = { ...solve(atx, 10), booted: true };
    const perfect = { build: b, issues: validate(b), mistakes: 0, compatMistakes: 0, seq: ['esd', 'cpu', 'ram', 'm2', 'tray', 'paste', 'cooler', 'psu', 'gpu'], seconds: 100, parSeconds: 900, booted: true, requirementsMet: 1, hints: 0 };
    expect(computeScore(perfect)).toMatchObject({ total: 100, grade: 'A' });
    expect(computeScore({ ...perfect, mistakes: 4 }).total).toBeLessThan(100);
    expect(computeScore({ ...perfect, booted: false }).total).toBeLessThanOrEqual(50);
    expect(sequenceViolations(['tray', 'cpu'])).toEqual([['esd', 'cpu'], ['cpu', 'tray']]);
    expect(sequenceViolations(['esd', 'cpu', 'ram', 'tray'])).toEqual([]);
    expect(timeFactor(0, 60)).toBe(1); expect(timeFactor(120, 60)).toBe(0);
  });
});

describe('geometry', () => {
  it('every target, action and connector of every state has a 3D position', () => {
    for (const k of KITS) for (let l = 0; l <= 10; l++) {
      const b = solve(k, l);
      for (const p of [...PARTS.map((x) => x.id), BOARD_ASSEMBLY]) for (const t of targetsFor(b, p)) expect(pose(b, t), t).toBeTruthy();
      for (const a of availableActs(b)) expect(pose(b, a), a).toBeTruthy();
    }
    expect(STEPS).toHaveLength(new Set(STEPS.map((s) => s.id)).size);
  });
});
