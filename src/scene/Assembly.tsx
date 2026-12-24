import { useMemo, useRef, type ReactNode } from 'react';
import { useFrame, type ThreeEvent } from '@react-three/fiber';
import * as THREE from 'three';
import type { Build } from '../engine/types';
import { partAs } from '../data/parts';
import { boardLayout, buildBoard, buildCase, pose, type V3 } from '../engine/layout';
import { gpuSockets, isAio } from '../engine/rules';
import { useGame } from '../store/game';
import { boardWorld, caseOrigin } from './frames';
import { BoardModel } from './BoardModel';
import { CaseModel } from './CaseModel';
import { CoolerModel, CpuModel, FanModel, GpuModel, M2Model, Plug, PsuModel, RamModel, Radiator, SataModel } from './PartModels';
import { G, mat, Phillips } from './kitlib';

/** Slides a part in from its insertion direction, and out again for the exploded view. Clicking it opens its card. */
function Mount({ k, item, p, r, from, out, children }: { k: string; item: string; p: V3; r?: V3; from: V3; out: V3; children: ReactNode }) {
  const ref = useRef<THREE.Group>(null);
  const t = useRef({ in: 1, ex: 0 });
  useFrame((_, dt) => {
    const d = Math.min(dt, 0.05);
    t.current.in = THREE.MathUtils.damp(t.current.in, 0, 7, d);
    t.current.ex = THREE.MathUtils.damp(t.current.ex, useGame.getState().exploded ? 1 : 0, 4, d);
    const a = t.current.in * 0.8, e = t.current.ex;
    ref.current?.position.set(p[0] + from[0] * a + out[0] * e, p[1] + from[1] * a + out[1] * e, p[2] + from[2] * a + out[2] * e);
  });
  const click = (e: ThreeEvent<MouseEvent>) => {
    if (e.delta > 6) return;
    const s = useGame.getState();
    if (s.held || s.status !== 'play') return;
    e.stopPropagation();
    s.set({ info: { item, key: k }, card: null, report: false });
  };
  return <group ref={ref} position={[p[0] + from[0] * 0.8, p[1] + from[1] * 0.8, p[2] + from[2] * 0.8]} rotation={r} onClick={click}
    onPointerOver={(e) => { e.stopPropagation(); document.body.style.cursor = 'pointer'; }} onPointerOut={() => { document.body.style.cursor = ''; }}>{children}</group>;
}

/** Animated group that flies the board from the bench into the case. */
function BoardGroup({ build, children }: { build: Build; children: ReactNode }) {
  const ref = useRef<THREE.Group>(null);
  const goal = useMemo(() => { const w = boardWorld(build); return { p: new THREE.Vector3(...w.p), q: new THREE.Quaternion().setFromEuler(w.r) }; }, [build]);
  const first = useRef(true);
  useFrame((_, dt) => {
    const g = ref.current; if (!g) return;
    const d = Math.min(dt, 0.05), ex = useGame.getState().exploded && build.board?.loc === 'case' ? 1.5 : 0;
    const to = goal.p.clone(); to.z += ex;
    if (first.current) { g.position.copy(to); g.quaternion.copy(goal.q); first.current = false; return; }
    const far = g.position.distanceTo(to);
    // Approach from the open side: stay in front of the tray until nearly aligned.
    if (build.board?.loc === 'case' && !ex) to.z += Math.min(1.6, Math.hypot(g.position.x - goal.p.x, g.position.y - goal.p.y) * 1.2);
    g.position.lerp(to, 1 - Math.exp(-(far > 0.5 ? 5 : 7) * d));
    g.quaternion.slerp(goal.q, 1 - Math.exp(-5 * d));
  });
  return <group ref={ref}>{children}</group>;
}

export function Assembly({ build: b, powered }: { build: Build; powered: boolean }) {
  const glass = useGame((s) => s.glass);
  const led = useGame((s) => s.boot?.led ?? null);
  const C = buildCase(b), L = buildBoard(b);
  const P = (id: string) => pose(b, id)!;
  const co = caseOrigin(b);
  const cpuFan = powered && !!(b.plugs.CPU_FAN || b.plugs.SYS_FAN === 'cb-cpufan');
  const caseFan = powered && b.plugs.SYS_FAN === 'cb-sysfan';
  const aio = isAio(b);
  const rad = aio ? partAs('cooler', b.cooler!.id).rad : 0;
  const radX = C ? (C.w - 0.35) / 2 : 0;
  return <>
    {C && b.caseId && <group position={co}>
      <Mount k="case" item={b.caseId} p={[0, 0, 0]} from={[0, 1.4, 0]} out={[0, 0, 0]}>
        <CaseModel id={b.caseId} glass={glass} covers={b.covers.map(() => 0)} coverIdx={b.covers.map((c) => L?.pcie.find((s) => s.id === c)?.idx ?? 0)} standoffs={b.standoffs} powered={powered && !!b.plugs.PWR_LED} />
      </Mount>
      {b.psu && <Mount k="psu" item={b.psu.id} p={P('psu').p} from={P('psu').from} out={[-2.4, 0, 0]}><PsuModel id={b.psu.id} screwed={b.psu.screwed} /></Mount>}
      {Object.entries(b.bays).map(([k, v]) => <Mount key={k} k={k} item={v.id} p={P(k).p} from={P(k).from} out={[0, 0.2, 1.7]}><SataModel id={v.id} />
        {v.screwed && [[-0.38, 1], [0.38, 1]].map(([x]) => <Phillips key={x} p={[x, 0.03, 0.352]} a={0.022} />)}</Mount>)}
      {Object.entries(b.fans).map(([k, id]) => {
        const f = P(`fan:${k}`), s = partAs('fan', id).size / 100;
        return <Mount key={k} k={`fan:${k}`} item={id} p={f.p} from={f.from} out={[k === 'rear' ? -1.3 : 1.3, 0, 0]}><G r={[0, k === 'rear' ? Math.PI / 2 : Math.PI / 2, 0]}><FanModel s={s} spin={caseFan} ring /></G></Mount>;
      })}
      {aio && b.board?.loc === 'case' && <Mount k="cooler" item={b.cooler!.id} p={[radX, C.h - 0.01, C.d / 2]} from={[0, 0, 1]} out={[0, 1.5, 0]}><Radiator mm={rad} spin={cpuFan} /></Mount>}
      {b.board?.loc === 'case' && <Cables b={b} />}
    </group>}

    {b.board && L && <BoardGroup build={b}>
      <Mount k="board" item={b.board.id} p={[0, 0, 0]} from={[0, 0, b.board.loc === 'bench' ? 0.8 : 0]} out={[0, 0, 0]}>
        <BoardModel id={b.board.id} socketOpen={b.socketOpen} cpuIn={!!b.cpu} dimmOpen={b.dimmOpen} led={led} powered={powered} />
        {b.board.screwed && L.holes.map(([x, y]) => <Phillips key={`${x}${y}`} p={[x, y, 0.012]} a={0.036} />)}
      </Mount>
      {b.cpu && <Mount k="cpu" item={b.cpu} p={[L.socket[0], L.socket[1], 0.036]} from={[0, 0, 0.8]} out={[0, 0, 0.75]}><CpuModel id={b.cpu} paste={b.paste && !b.cooler} /></Mount>}
      {Object.entries(b.ram).map(([s, id]) => { const q = P(`ram:${s}`); return <Mount key={s} k={`ram:${s}`} item={id} p={[q.p[0], q.p[1], b.dimmOpen[s] ? 0.1 : 0.04]} r={b.dimmOpen[s] ? [0.03, 0, 0] : [0, 0, 0]} from={[0, 0, 0.8]} out={[0, 0, 0.9]}><RamModel id={id} powered={powered && !b.dimmOpen[s]} /></Mount>; })}
      {Object.entries(b.m2).map(([s, v]) => { const q = P(`m2:${s}`); return <Mount key={s} k={`m2:${s}`} item={v.id} p={q.p} from={q.from} out={[0, 0, 0.55]}><Tilt down={v.screwed}><M2Model id={v.id} />{v.screwed && <Phillips p={[0.4, 0, 0.01]} a={0.028} />}</Tilt></Mount>; })}
      {b.cooler && <Mount k="cooler" item={b.cooler.id} p={[L.socket[0], L.socket[1], 0.095]} from={[0, 0, 1]} out={[0, 0, 1.6]}><CoolerModel id={b.cooler.id} spin={cpuFan || (aio && powered && !!b.plugs.AIO_PUMP)} tight={b.cooler.tight} /></Mount>}
      {b.gpu && <Mount k="gpu" item={b.gpu.id} p={P(`pcie:${b.gpu.slot}`).p} from={[0, 0, 1]} out={[0, -0.2, 2.3]}><GpuModel id={b.gpu.id} spin={powered && gpuSockets(b.gpu.id).every((s) => b.plugs[s])} />
        {b.gpu.screwed && [-0.03, -0.22].map((y) => <Phillips key={y} p={[-0.05, y + 0.0, 1.285]} a={0.032} />)}</Mount>}
      {b.board.loc === 'bench' && b.plugs.CPU_FAN && <BenchFanCable b={b} />}
    </BoardGroup>}
  </>;
}

/** An M.2 drive springs up at an angle until its screw holds it down. */
function Tilt({ down, children }: { down: boolean; children: ReactNode }) {
  const ref = useRef<THREE.Group>(null);
  useFrame((_, dt) => { if (ref.current) ref.current.rotation.y = THREE.MathUtils.damp(ref.current.rotation.y, down ? 0 : -0.3, 8, dt); });
  return <group position={[-0.4, 0, 0]}><group ref={ref}><group position={[0.4, 0, 0]}>{children}</group></group></group>;
}

/* ---------- cables ---------- */
const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

/** A bundle of parallel strands swept along one curve. */
function Strands({ pts, nx, ny, d, r, colors, axis }: { pts: THREE.Vector3[]; nx: number; ny: number; d: number; r: number; colors: string[]; axis: [THREE.Vector3, THREE.Vector3] }) {
  const list = useMemo(() => {
    const out: { g: THREE.TubeGeometry; c: string }[] = [];
    for (let i = 0; i < nx * ny; i++) {
      const ox = ((i % nx) - (nx - 1) / 2) * d, oy = (Math.floor(i / nx) - (ny - 1) / 2) * d;
      const q = pts.map((p, k) => p.clone().addScaledVector(axis[0], ox).addScaledVector(axis[1], oy).add(k && k < pts.length - 1 ? v(Math.sin(i * 2.3) * 0.012, Math.cos(i * 1.7) * 0.012, 0) : v(0, 0, 0)));
      out.push({ g: new THREE.TubeGeometry(new THREE.CatmullRomCurve3(q, false, 'centripetal'), 56, r, 7), c: colors[i % colors.length] });
    }
    return out;
  }, [pts, nx, ny, d, r, colors, axis]);
  return <>{list.map((s, i) => <mesh key={i} geometry={s.g} material={mat(s.c, { rough: 0.75 })} castShadow />)}</>;
}
const X = v(1, 0, 0), Y = v(0, 1, 0), Z = v(0, 0, 1);
const SLEEVE = ['#24262a', '#2d3035', '#1c1d20'];

function BenchFanCable({ b }: { b: Build }) {
  const L = boardLayout(partAs('board', b.board!.id).ff);
  const [hx, hy] = L.headers.CPU_FAN;
  const pts = useMemo(() => [v(hx, hy, 0.16), v(hx, hy + 0.02, 0.36), v(L.socket[0] + 0.42, L.socket[1] + 0.64, 0.6)], [hx, hy, L]);
  return <><Strands pts={pts} nx={3} ny={1} d={0.016} r={0.008} colors={['#17181b']} axis={[X, Y]} /><G p={[hx, hy, 0.06]}><Plug id="cb-cpufan" /></G></>;
}

function Cables({ b }: { b: Build }) {
  const hidden = useGame((s) => s.exploded);
  const C = buildCase(b)!, L = buildBoard(b)!;
  const [bx, by, bz] = C.board;
  const right = bx + L.w + 0.26, psu = v(C.psu[0] + 1.6, 0.47, C.psu[2] + 0.5);
  const routed = b.routed;
  const at = (s: string) => { const q = pose(b, s)!; return q.frame === 'board' ? v(bx + q.p[0], by + q.p[1], bz + q.p[2]) : v(...q.p); };

  /** Paths differ visibly: tidy cables run behind the tray and exit at a grommet, loose ones hang through the case. */
  const path = (s: string): THREE.Vector3[] => {
    const e = at(s);
    const behind = (gx: number, gy: number) => [psu, v(psu.x + 0.4, 0.55, 0.5), v(psu.x + 0.55, 0.8, -0.1), v(gx, gy, -0.12), v(gx, gy, 0.16)];
    const mess = (k: number) => [psu, v(psu.x + 0.7, 0.62, 1.0 + k), v(right + 0.25 + k, 1.25, 1.25 + k), v(right + 0.3, (e.y + 1.4) / 2, 1.1 + k)];
    if (s === 'ATX24') return routed ? [...behind(right, e.y), v(e.x + 0.12, e.y, 0.42), v(e.x, e.y, e.z + 0.14)] : [...mess(0), v(right, e.y - 0.1, 0.9), v(e.x, e.y, e.z + 0.14)];
    if (s === 'EPS') return routed ? [...behind(e.x, by + 0.2), v(e.x, by + 0.14, 0.32), v(e.x, e.y, e.z + 0.14)] : [...mess(0.12), v(right - 0.2, by - 0.1, 1.2), v(e.x + 0.8, by + 0.05, 0.9), v(e.x, e.y, e.z + 0.14)];
    if (s.startsWith('GPU')) return routed ? [...behind(right, e.y + 0.3), v(right, e.y + 0.18, 0.9), v(e.x + 0.12, e.y + 0.06, e.z + 0.42), v(e.x, e.y, e.z + 0.14)] : [...mess(0.2), v(right + 0.1, e.y - 0.3, e.z + 0.35), v(e.x, e.y, e.z + 0.14)];
    if (s === 'USB3') return routed ? [v(C.w - 0.1, C.h - 0.4, -0.12), v(right + 0.3, C.h - 0.7, -0.13), v(right, e.y, -0.1), v(right, e.y, 0.18), v(e.x, e.y, e.z + 0.12)] : [v(C.w - 0.06, C.h - 0.3, 0.9), v(right + 0.35, C.h - 1.4, 0.8), v(right + 0.1, e.y, 0.6), v(e.x, e.y, e.z + 0.12)];
    // Thin front-panel wires: along the bottom edge of the board
    const start = v(C.w - 0.06, C.h - 0.5, routed ? -0.12 : 1.0);
    const low = Math.max(C.shroud + 0.1, by - L.h - 0.02);
    if (b.plugs[s] === 'cb-cpufan' || s === 'AIO_PUMP') { const f = isAio(b) && s === 'CPU_FAN' ? v(e.x + 0.6, C.h - 0.5, 0.7) : v(bx + L.socket[0] + (isAio(b) ? 0.2 : 0.42), by + L.socket[1] + (isAio(b) ? 0.3 : 0.62), isAio(b) ? 0.5 : 0.75); return [f, v((f.x + e.x) / 2, (f.y + e.y) / 2 + 0.05, 0.55), v(e.x, e.y, e.z + 0.1)]; }
    return routed ? [start, v(right + 0.2, C.h * 0.5, -0.13), v(e.x + 0.1, low, -0.12), v(e.x, low, 0.1), v(e.x, e.y - 0.02, e.z + 0.18), v(e.x, e.y, e.z + 0.1)]
      : [start, v(right + 0.4, C.h * 0.5, 0.9), v(right, low + 0.35, 0.8), v((right + e.x) / 2, low + 0.2, 0.5), v(e.x, e.y, e.z + 0.1)];
  };
  const dep = JSON.stringify([b.plugs, b.routed, b.caseId, b.board, b.gpu, b.cooler?.id, b.bays]);
  const items = useMemo(() => Object.keys(b.plugs).filter((s) => !s.includes(':') && s !== 'PSU_SATA' && !/^SATA/.test(s)).map((s) => ({ s, id: b.plugs[s], pts: path(s), e: at(s) })), [dep]); // eslint-disable-line react-hooks/exhaustive-deps

  const bays = useMemo(() => {
    const ports = ['SATA1', 'SATA2'].filter((s) => b.plugs[s]);
    let n = 0;
    return Object.keys(b.bays).map((k) => {
      const D = b.plugs[`${k}:data`] ? at(`${k}:data`) : null, W = b.plugs[`${k}:power`] ? at(`${k}:power`) : null;
      const port = D && ports[n] ? at(ports[n++]) : null;
      return {
        k, D, W, port,
        data: D && (port ? [v(D.x - 0.12, D.y, D.z), v(D.x - 0.3, D.y + 0.12, D.z - 0.2), v(right, port.y - 0.4, routed ? 0.25 : 0.7), v(port.x + 0.1, port.y, port.z + 0.28), v(port.x, port.y, port.z + 0.1)] : [v(D.x - 0.12, D.y, D.z), v(D.x - 0.35, D.y + 0.1, D.z), v(D.x - 0.4, D.y + 0.03, D.z + 0.4), v(D.x - 0.1, D.y + 0.02, D.z + 0.52)]),
        power: W && (b.plugs.PSU_SATA ? [v(W.x - 0.12, W.y, W.z), v(W.x - 0.32, W.y - 0.02, W.z), v(W.x - 0.36, 0.8, W.z), v(C.psu[0] + 1.95, 0.36, C.psu[2] + 1.2), v(C.psu[0] + 1.72, 0.35, C.psu[2] + 1.2)] : [v(W.x - 0.12, W.y, W.z), v(W.x - 0.4, W.y + 0.08, W.z), v(W.x - 0.5, W.y + 0.03, W.z - 0.3), v(W.x - 0.2, W.y + 0.02, W.z - 0.42)]),
      };
    });
  }, [dep]); // eslint-disable-line react-hooks/exhaustive-deps
  const chain = useMemo(() => Object.keys(b.fans).length && b.plugs.SYS_FAN === 'cb-sysfan', [b]);
  const tubes = useMemo(() => {
    if (!isAio(b)) return [];
    const rad = partAs('cooler', b.cooler!.id).rad / 100, p = v(bx + L.socket[0] + 0.42, by + L.socket[1], bz + 0.36), ex = (C.w - 0.35) / 2 + rad / 2 + 0.08;
    return [-0.09, 0.09].map((o) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3([v(p.x, p.y + o, p.z), v(p.x + 0.35, p.y + o, p.z + 0.25), v(Math.min(ex + 0.05, C.w - 0.4), p.y + 0.25 + o, C.d * 0.62 + o), v(ex, C.h - 0.62, C.d / 2 + 0.2 + o * 1.6), v(ex, C.h - 0.24, C.d / 2 + 0.2 + o * 1.6)]), 48, 0.055, 12));
  }, [dep]); // eslint-disable-line react-hooks/exhaustive-deps

  if (hidden) return null;
  return <group>
    {tubes.map((g, i) => <mesh key={i} geometry={g} material={mat('#101113', { rough: 0.7 })} castShadow />)}
    {items.map(({ s, id, pts, e }) => {
      const fat = { 'cb-atx24': [2, 6, 0.052, 0.022], 'cb-eps': [4, 2, 0.04, 0.02], 'cb-pcie8': [4, 2, 0.04, 0.02], 'cb-pcie16': [6, 2, 0.03, 0.015], 'cb-usb3': [1, 2, 0.055, 0.03] }[id] ?? (id === 'cb-usb2' || id === 'cb-audio' ? [1, 1, 0.03, 0.024] : [id === 'cb-pwrsw' || id === 'cb-led' ? 2 : 3, 1, 0.018, 0.0085]);
      const colors = id === 'cb-pwrsw' ? ['#3b7a4b', '#d8d6cf'] : id === 'cb-led' ? ['#b3362b', '#d8d6cf'] : id === 'cb-usb3' ? ['#22304f'] : SLEEVE;
      return <group key={s}><Strands pts={pts} nx={fat[0]} ny={fat[1]} d={fat[2]} r={fat[3]} colors={colors} axis={id === 'cb-usb3' || id === 'cb-atx24' ? [X, Y] : [X, Y]} /><G p={[e.x, e.y, e.z - 0.03]}><Plug id={id} /></G></group>;
    })}
    {bays.map((q) => <group key={q.k}>
      {q.D && <G p={[q.D.x, q.D.y, q.D.z]}><Plug id="cb-satadata" /></G>}
      {q.data && <Strands pts={q.data} nx={2} ny={1} d={0.035} r={0.018} colors={['#b3362b']} axis={[Z, Y]} />}
      {q.port && <G p={[q.port.x, q.port.y, q.port.z - 0.02]}><R90><Plug id="cb-satadata" /></R90></G>}
      {q.W && <G p={[q.W.x, q.W.y, q.W.z]}><Plug id="cb-satapwr" /></G>}
      {q.power && <Strands pts={q.power} nx={5} ny={1} d={0.034} r={0.013} colors={SLEEVE} axis={[Z, Y]} />}
    </group>)}
    {b.plugs.PSU_SATA && <G p={[C.psu[0] + 1.61, C.psu[1] + 0.3, C.psu[2] + 1.2]} r={[0, Math.PI, 0]}><Plug id="cb-satapwr" /></G>}
    {chain && <FanChain b={b} />}
  </group>;
}
const R90 = ({ children }: { children: ReactNode }) => <group rotation={[0, Math.PI / 2, 0]}>{children}</group>;

/** Case fans are daisy-chained and share one header. */
function FanChain({ b }: { b: Build }) {
  const C = buildCase(b)!;
  const keys = Object.keys(b.fans).join();
  const g = useMemo(() => {
    // Down the edge of each fan, then behind the tray to the next one
    const fans = keys.split(',').map((k) => C.fans[k].p);
    const pts = fans.flatMap(([x, y], i) => { const s = x < 1 ? 1 : -1, top = v(x + s * 0.13, y - 0.5, 0.5), wall = v(x + s * 0.16, y - 0.56, 0.05), hid = v(x + s * 0.2, y - 0.58, -0.12); return i ? [hid, wall, top] : [top, wall, hid]; });
    return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, false, 'centripetal'), 40, 0.014, 6);
  }, [keys, C]);
  return <mesh geometry={g} material={mat('#17181b', { rough: 0.7 })} />;
}
