import { useEffect, useMemo, useRef, type ReactNode } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { CameraControls, Environment, Lightformer, PerformanceMonitor } from '@react-three/drei';
import * as THREE from 'three';
import { apply, BOARD_ASSEMBLY } from '../engine/rules';
import { MAT, pose } from '../engine/layout';
import { useGame } from '../store/game';
import { partAs, part } from '../data/parts';
import { caseLayout, boardLayout } from '../engine/layout';
import { Assembly } from './Assembly';
import { PartModel } from './PartModels';
import { BoardModel } from './BoardModel';
import { markerPoint, worldPose, DESK_CASE_X } from './frames';
import { stage } from './stage';
import { B, C, FONT, G, M, mat, R, seeded, tex } from './kitlib';

const TONE = { good: '#3ecf72', partial: '#f0b429', warn: '#f0b429', bad: '#ef4b3f', idle: '#3d9bff' };

/* ---------- room ---------- */
const deskTex = () => tex('desk', 1024, 1024, (c, w, h) => {
  c.fillStyle = '#5b4534'; c.fillRect(0, 0, w, h);
  const rnd = seeded(42);
  for (let p = 0; p < 6; p++) {
    const y0 = (p * h) / 6; c.fillStyle = `rgba(${rnd() > 0.5 ? '30,18,10' : '130,96,68'},${0.08 + rnd() * 0.12})`; c.fillRect(0, y0, w, h / 6);
    for (let i = 0; i < 70; i++) { c.strokeStyle = `rgba(${rnd() > 0.6 ? '150,112,80' : '34,22,14'},${0.08 + rnd() * 0.16})`; c.lineWidth = 0.6 + rnd() * 1.8; const y = y0 + rnd() * (h / 6), a = rnd() * 8, f = 0.004 + rnd() * 0.006; c.beginPath(); for (let x = 0; x <= w; x += 24) c.lineTo(x, y + Math.sin(x * f + i) * a); c.stroke(); }
    c.fillStyle = 'rgba(12,8,5,.7)'; c.fillRect(0, y0, w, 2.5);
  }
}, [3, 2]);
const matTex = () => tex('esdmat', 1024, 960, (c, w, h) => {
  c.fillStyle = '#28525a'; c.fillRect(0, 0, w, h);
  c.strokeStyle = 'rgba(210,232,232,.13)'; c.lineWidth = 1.5;
  for (let x = 32; x < w; x += 48) { c.beginPath(); c.moveTo(x, 32); c.lineTo(x, h - 32); c.stroke(); }
  for (let y = 32; y < h; y += 48) { c.beginPath(); c.moveTo(32, y); c.lineTo(w - 32, y); c.stroke(); }
  c.strokeStyle = 'rgba(225,240,240,.5)'; c.lineWidth = 3; c.strokeRect(26, 26, w - 52, h - 52);
  c.fillStyle = 'rgba(230,242,242,.75)'; c.font = `600 30px ${FONT}`; c.fillText('ESD SAFE WORK SURFACE', 330, h - 46);
});

function Room() {
  const w = 3.5, d = 3.4;
  return <group>
    <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, 0]} receiveShadow material={mat('#ffffff', { map: deskTex(), rough: 0.62 })}><planeGeometry args={[26, 16]} /></mesh>
    <mesh position={[0, 5, -6]} receiveShadow material={mat('#3a3f47', { rough: 0.95 })}><planeGeometry args={[40, 16]} /></mesh>
    <mesh position={[MAT[0], MAT[1] / 2 + 0.005, MAT[2]]} receiveShadow castShadow material={[mat('#1c3a40'), mat('#1c3a40'), mat('#ffffff', { map: matTex(), rough: 0.85 }), mat('#1c3a40'), mat('#1c3a40'), mat('#1c3a40')]}><boxGeometry args={[w, 0.05, d]} /></mesh>
    {/* Magnetic screw tray and screwdriver */}
    <G p={[-4.75, 0.03, -0.6]}><C a={0.42} h={0.07} r={[0, 0, 0]} m={M.steel} seg={40} /><C a={0.38} h={0.02} p={[0, 0.032, 0]} r={[0, 0, 0]} m={M.darkSteel} seg={40} />
      {[[0.1, 0.1], [-0.16, 0.02], [0.02, -0.18], [0.2, -0.08], [-0.08, 0.2]].map(([x, z]) => <C key={x} a={0.03} h={0.06} p={[x, 0.07, z]} r={[1.2, x * 9, 0]} m={M.brass} seg={6} />)}</G>
    <G p={[-4.7, 0.09, 1.1]} r={[0, 0.35, 0]}><C a={0.085} h={0.9} p={[0, 0, 0.4]} m={mat('#8f2f2b', { rough: 0.4 })} /><C a={0.028} h={1.1} p={[0, 0, -0.55]} m={M.steel} /><R s={[0.17, 0.17, 0.1]} p={[0, 0, 0.88]} m={M.plastic} q={0.03} /></G>
  </group>;
}
/** Wrist strap: tapped to discharge static electricity. */
function Strap({ on }: { on: boolean }) {
  const coil = useMemo(() => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(Array.from({ length: 90 }, (_, i) => new THREE.Vector3(i * 0.006, 0.035 + Math.sin(i * 0.95) * 0.028, Math.cos(i * 0.95) * 0.028))), 260, 0.007, 5), []);
  return <G p={[MAT[0] - 1.45, MAT[1] + 0.03, MAT[2] + 1.45]}>
    <mesh rotation={[Math.PI / 2, 0, 0]} position={[0, 0.06, 0]} material={mat(on ? '#2f7d4f' : '#2f5fa8', { rough: 0.8 })} castShadow><torusGeometry args={[0.17, 0.045, 10, 36]} /></mesh>
    <C a={0.04} h={0.03} p={[0.17, 0.1, 0]} r={[0, 0, 0]} m={M.steel} />
    <mesh geometry={coil} position={[0.2, 0, 0]} material={M.plastic} castShadow />
    <B s={[0.12, 0.06, 0.06]} p={[0.78, 0.03, 0]} m={M.steel} />
  </G>;
}

function Lights({ high }: { high: boolean }) {
  return <>
    <hemisphereLight args={['#dfe8f5', '#5a4b3d', 0.95]} />
    <directionalLight position={[-3, 6.6, 9.5]} intensity={2.5} color="#fff3e2" castShadow={high} shadow-mapSize={[2048, 2048]} shadow-bias={-0.0004} shadow-normalBias={0.02}>
      <orthographicCamera attach="shadow-camera" args={[-6.5, 6.5, 6, -4, 1, 22]} />
    </directionalLight>
    {/* Work lamp aimed into the open side of the case */}
    <pointLight position={[DESK_CASE_X - 0.2, 2.9, 3.6]} intensity={17} distance={7} decay={1.8} color="#fff6ea" />
    <spotLight position={[4.5, 5.5, 6]} angle={0.5} penumbra={0.8} intensity={55} color="#cfe0ff" />
    <Environment resolution={128} frames={1}>
      <color attach="background" args={['#23262b']} />
      <Lightformer form="rect" intensity={3.2} position={[0, 6, 2]} rotation={[Math.PI / 2, 0, 0]} scale={[9, 3, 1]} color="#fff6ea" />
      <Lightformer form="rect" intensity={2.4} position={[-7, 2, 2]} rotation={[0, Math.PI / 2, 0]} scale={[5, 3, 1]} color="#dbe7ff" />
      <Lightformer form="rect" intensity={1.8} position={[7, 3, 3]} rotation={[0, -Math.PI / 2, 0]} scale={[5, 2, 1]} />
      <Lightformer form="rect" intensity={1.2} position={[0, 2, 8]} rotation={[0, Math.PI, 0]} scale={[8, 2, 1]} />
    </Environment>
  </>;
}

/* ---------- camera ---------- */
function Rig() {
  const ref = useRef<CameraControls>(null);
  const view = useGame((s) => s.view);
  const held = useGame((s) => s.dragging);
  const size = useThree((s) => s.size);
  useEffect(() => {
    const c = ref.current; if (!c) return;
    const b = useGame.getState().session?.build;
    if (!b) return;
    const portrait = Math.max(1, 1.45 / (size.width / size.height)), k = Math.min(portrait, 2.1);
    const cs = b.caseId ? caseLayout(partAs('case', b.caseId).ff) : null;
    const cy = cs ? cs.h / 2 + 0.1 : 1.6;
    const go = (p: THREE.Vector3, t: THREE.Vector3, scale = k) => { const q = p.clone().sub(t).multiplyScalar(scale).add(t); void c.setLookAt(q.x, Math.max(q.y, 0.4), q.z, t.x, t.y, t.z, view.id > 1); };
    const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
    const X = DESK_CASE_X;
    const open = b.caseId;
    if (view.v === 'over') return go(open ? V(-0.6, 5, 9.2) : V(-0.6, 4.8, 8.6), V(-0.2, 1.1, 0));
    if (view.v === 'in') return go(V(X - 0.8, cy + 0.6, 7.3), V(X, cy, 0));
    if (view.v === 'front') return go(V(X + 7.4, cy + 0.9, 2.2), V(X, cy, 0));
    if (view.v === 'rear') return go(V(X - 7.2, cy + 0.8, 2.4), V(X, cy, 0));
    if (view.v === 'bench') return go(V(MAT[0], 5.2, 4.1), V(MAT[0], 0, 0.45));
    // Close-up of one target, seen from the side it is worked on
    const id = view.v, w = worldPose(b, id), m = markerPoint(b, id);
    if (!w || !m) return;
    if (id === 'desk') return go(V(0.2, 4.4, 9.4), V(0.5, 1.3, 0));
    if (id === 'tray' || id === 'psu') return go(V(X - 1.2, cy + 1.3, 8), V(X, cy, 0));
    if (id === 'bench') return go(V(MAT[0] + 0.6, 5.6, 5.2), V(MAT[0] + 0.2, 0, 0.3));
    if (id.startsWith('so:')) return go(V(X - 0.6, cy + 0.6, 6.6), V(X, cy, 0));
    if (id.startsWith('fan:')) return go(V(X + (id === 'fan:rear' ? 2.6 : -2.6), cy + 0.5, 6.6), V(X, cy, 0));
    if (id.startsWith('covers') || id === 'sc:psu') return go(m.clone().add(V(-3.2, 0.9, 2.6)), m);
    if (w.frame === 'board' && b.board?.loc === 'bench') return go(m.clone().add(V(0.25, 2.7, 1.7)), m, Math.min(k, 1.5));
    if (id.startsWith('ram') || id.startsWith('dimm')) return go(m.clone().add(V(0.9, 0.7, 3)), m, Math.min(k, 1.5));
    return go(m.clone().add(V(id.startsWith('bay') || id.startsWith('sc:bay') ? -1.1 : 0.5, 0.7, 3.4)), m, Math.min(k, 1.5));
  }, [view, size.width, size.height]);
  return <CameraControls ref={ref} makeDefault enabled={!held} minDistance={1.1} maxDistance={18} maxPolarAngle={Math.PI / 2 - 0.02} smoothTime={0.45} draggingSmoothTime={0.09}
    boundaryEnclosesCamera={false} dollySpeed={0.8} />;
}

/* ---------- the part in your hand ---------- */
function HeldItem({ item, rot }: { item: string; rot: number }) {
  if (item === BOARD_ASSEMBLY) return <HeldBoard />;
  const p = part(item);
  // Rotation happens around the insertion axis, through the centre of the part.
  const pivot: [number, number, number] = p.cat === 'psu' ? [0.8, 0.43, 0.75] : p.cat === 'gpu' ? [partAs('gpu', item).len / 200, 0, 0] : p.cat === 'board' ? [boardLayout(partAs('board', item).ff).w / 2, -boardLayout(partAs('board', item).ff).h / 2, 0] : [0, 0, 0];
  const a = (rot * Math.PI) / 180;
  const r: [number, number, number] = p.cat === 'psu' || p.cat === 'sata' || p.cat === 'case' ? [0, a, 0] : p.cat === 'fan' ? [a / 2, 0, 0] : [0, 0, a];
  const inner: ReactNode = p.cat === 'fan' ? <G r={[0, Math.PI / 2, 0]}><PartModel id={item} /></G>
    : p.cat === 'case' ? <G p={[-caseLayout(p.ff).w / 2, 0, -caseLayout(p.ff).d / 2]}><PartModel id={item} /></G> : <PartModel id={item} />;
  return <group position={pivot}><Turn r={r}><group position={[-pivot[0], -pivot[1], -pivot[2]]}>{inner}</group></Turn></group>;
}
function HeldBoard() {
  const b = useGame((s) => s.session?.build);
  return b?.board ? <BoardModel id={b.board.id} cpuIn={!!b.cpu} dimmOpen={b.dimmOpen} /> : null;
}
function Turn({ r, children }: { r: [number, number, number]; children: ReactNode }) {
  const ref = useRef<THREE.Group>(null);
  const q = useMemo(() => new THREE.Quaternion().setFromEuler(new THREE.Euler(...r)), [r]);
  useFrame((_, dt) => ref.current?.quaternion.slerp(q, 1 - Math.exp(-14 * dt)));
  return <group ref={ref} rotation={r}>{children}</group>;
}

function Ghost() {
  const held = useGame((s) => s.held);
  const hover = useGame((s) => s.hover);
  const session = useGame((s) => s.session);
  const mode = session?.mode;
  const ref = useRef<THREE.Group>(null);
  const box = useRef<THREE.Mesh>(null);
  const { camera, gl } = useThree();
  const ray = useMemo(() => new THREE.Raycaster(), []);
  const init = useRef(true);
  const key = held?.item;
  useEffect(() => { init.current = true; }, [key]);
  const base = useMemo(() => {
    if (!held || !session) return null;
    const c = held.item === BOARD_ASSEMBLY ? 'board' : part(held.item).cat;
    const guess: Record<string, string> = { case: 'desk', board: session.build.board ? 'tray' : 'bench', cpu: 'cpu', ram: 'ram:A2', m2: 'm2:M2_1', sata: 'bay1', cooler: 'cooler', psu: 'psu', gpu: 'pcie:PCIE1', fan: 'fan:front1', paste: 'paste', cable: 'ATX24' };
    return worldPose(session.build, guess[c] ?? '') ;
  }, [held, session]);
  const tone = useMemo(() => {
    if (!held || !hover || !session) return null;
    // Examination and challenge do not reveal the result before the part is released.
    if (mode === 'exam' || mode === 'challenge') return TONE.idle;
    const r = apply(session.build, { t: 'place', item: held.item, target: hover, rot: held.rot });
    return r.ok ? (r.tone === 'warn' ? TONE.warn : TONE.good) : TONE.bad;
  }, [held, hover, session, mode]);
  useFrame((_, dt) => {
    const g = ref.current; if (!g || !held || !session) return;
    const rect = gl.domElement.getBoundingClientRect();
    const t = hover ? worldPose(session.build, hover) : null;
    const cat = held.item === BOARD_ASSEMBLY ? 'board' : part(held.item).cat;
    const goal = new THREE.Vector3(), q = new THREE.Quaternion();
    if (t) {
      const lift = cat === 'fastener' || cat === 'paste' ? 0.25 : 0.22;
      goal.copy(t.pos).addScaledVector(t.from, lift);
      q.copy(t.quat);
      if (cat === 'cable' && Math.abs(t.from.x) > 0.8) q.multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(0, t.from.x < 0 ? -Math.PI / 2 : Math.PI / 2, 0)));
    } else {
      // Follow the pointer on a plane through the middle of the work area, facing the camera.
      const inside = stage.active && stage.x > rect.left && stage.x < rect.right && stage.y > rect.top && stage.y < rect.bottom;
      const nx = inside ? ((stage.x - rect.left) / rect.width) * 2 - 1 : 0, ny = inside ? -((stage.y - rect.top) / rect.height) * 2 + 1 : -0.5;
      ray.setFromCamera(new THREE.Vector2(nx, ny), camera);
      const focus = base ? base.pos.distanceTo(camera.position) : 6;
      // Large parts are held further away so they never fill the view.
      const reach = { case: 13, board: 7.5, gpu: 6.5, psu: 6.5, cooler: 5, fan: 5 }[cat as string] ?? Math.max(1.7, focus * 0.78);
      ray.ray.at(reach, goal);
      q.copy(base?.quat ?? new THREE.Quaternion());
      const big = { case: [0, -2.4, 0], board: [-1.2, 1.4, 0], psu: [-0.8, -0.4, -0.7], gpu: [-1.4, 0, 0] }[cat as string];
      if (big) goal.add(new THREE.Vector3(big[0], big[1], big[2]).applyQuaternion(q));
      goal.y = Math.max(goal.y, cat === 'case' ? 0.15 : 0.35);
    }
    if (init.current) { g.position.copy(goal); g.quaternion.copy(q); init.current = false; }
    g.position.lerp(goal, 1 - Math.exp(-16 * dt)); g.quaternion.slerp(q, 1 - Math.exp(-12 * dt));
    if (box.current) {
      box.current.visible = !!t;
      if (t) {
        const o = new THREE.Vector3();
        if (hover === 'tray' || hover === 'bench') o.set(t.size[0] / 2, -t.size[1] / 2, 0); else if (hover === 'psu') o.set(t.size[0] / 2, t.size[1] / 2, t.size[2] / 2);
        else if (hover!.startsWith('pcie')) o.set(t.size[0] / 2, 0, t.size[2] / 2); else if (hover!.startsWith('ram')) o.set(0, 0, 0.15);
        box.current.position.copy(o.applyQuaternion(t.quat).add(t.pos)); box.current.quaternion.copy(t.quat); box.current.scale.set(...t.size).multiplyScalar(1.06);
      }
    }
  });
  const boxMat = useMemo(() => new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.3, depthWrite: false }), []);
  boxMat.color.set(tone ?? TONE.idle);
  if (!held) return null;
  return <>
    <group ref={ref}><HeldItem key={held.item} item={held.item} rot={held.rot} /></group>
    <mesh ref={box} material={boxMat} renderOrder={5}><boxGeometry /></mesh>
  </>;
}

/** Expanding pulse where something was just installed or refused. */
function Flash() {
  const flash = useGame((s) => s.flash);
  const ref = useRef<THREE.Mesh>(null), t = useRef(1);
  const m = useMemo(() => new THREE.MeshBasicMaterial({ transparent: true, depthTest: false, side: THREE.DoubleSide }), []);
  const { camera } = useThree();
  useEffect(() => {
    const b = useGame.getState().session?.build;
    if (!flash || !b || !ref.current) return;
    const p = markerPoint(b, flash.target.replace(/^plug:/, '')) ?? null;
    if (!p) return;
    ref.current.position.copy(p); m.color.set(TONE[flash.tone]); t.current = 0;
  }, [flash, m]);
  useFrame((_, dt) => {
    const o = ref.current; if (!o) return;
    t.current = Math.min(1, t.current + dt * 1.7);
    o.visible = t.current < 1; o.scale.setScalar(0.15 + t.current * 0.75); m.opacity = (1 - t.current) * 0.9; o.quaternion.copy(camera.quaternion);
  });
  return <mesh ref={ref} material={m} visible={false} renderOrder={10}><ringGeometry args={[0.8, 1, 48]} /></mesh>;
}

/** Moves the HTML markers to the screen position of their 3D points, once per frame and without React. */
function Projector() {
  const { camera, gl } = useThree();
  const cache = useRef<{ b: unknown; pts: Map<string, THREE.Vector3 | null> }>({ b: null, pts: new Map() });
  useFrame(() => {
    const b = useGame.getState().session?.build; if (!b) return;
    if (cache.current.b !== b) cache.current = { b, pts: new Map() };
    const rect = gl.domElement.getBoundingClientRect(), t = new THREE.Vector3();
    for (const m of stage.markers.values()) {
      if (!cache.current.pts.has(m.at)) cache.current.pts.set(m.at, pose(b, m.at) ? markerPoint(b, m.at) : null);
      const p = cache.current.pts.get(m.at);
      if (!p) { m.visible = false; m.el.style.visibility = 'hidden'; continue; }
      t.copy(p).project(camera);
      m.x = rect.left + ((t.x + 1) / 2) * rect.width; m.y = rect.top + ((1 - t.y) / 2) * rect.height;
      m.visible = t.z < 1 && m.x > rect.left - 10 && m.x < rect.right + 10 && m.y > rect.top - 10 && m.y < rect.bottom + 10;
      m.el.style.visibility = m.visible ? 'visible' : 'hidden';
      m.el.style.transform = `translate3d(${(m.x - rect.left).toFixed(1)}px,${(m.y - rect.top).toFixed(1)}px,0) translate(-50%,-50%)`;
    }
  });
  return null;
}

/** Reports the first frames, so the loading cover stays until shaders are compiled. */
function Ready() {
  const n = useRef(0);
  useFrame(() => { if (n.current < 4 && ++n.current === 4) useGame.getState().set({ ready: true }); });
  useEffect(() => () => useGame.getState().set({ ready: false }), []);
  return null;
}

/** Development only: exposes the renderer so draw calls and frame cost can be measured. */
function Probe() {
  const { gl, scene, camera } = useThree();
  useEffect(() => { Object.assign(window, { __r3f: { gl, scene, camera } }); }, [gl, scene, camera]);
  return null;
}

export default function Scene() {
  const session = useGame((s) => s.session);
  const powered = useGame((s) => s.powered);
  const quality = useGame((s) => (s.autoLow ? 'low' : s.quality));
  const setDpr = useThreeDpr();
  if (!session) return null;
  return <Canvas shadows={quality === 'high'} dpr={quality === 'high' ? [1, 2] : 1} gl={{ antialias: true, powerPreference: 'high-performance' }} camera={{ fov: 36, near: 0.1, far: 60, position: [-0.6, 5, 9.2] }}
    onPointerMove={(e) => { stage.x = e.clientX; stage.y = e.clientY; stage.active = true; }} style={{ touchAction: 'none' }} aria-hidden>
    <color attach="background" args={['#24272c']} />
    <fog attach="fog" args={['#24272c', 13, 30]} />
    <PerformanceMonitor onDecline={setDpr} flipflops={2} />
    <Lights high={quality === 'high'} />
    <Room />
    <Strap on={session.build.esd} />
    <Assembly key={`${session.kitId}${session.mode}${session.ref}`} build={session.build} powered={powered} />
    <Ghost /><Flash /><Projector /><Rig /><Ready />
    {import.meta.env.DEV && <Probe />}
  </Canvas>;
}
/** When the frame rate drops, switch to the low preset once instead of stuttering. */
function useThreeDpr() {
  return () => { const s = useGame.getState(); if (!document.hidden) s.set({ autoLow: true }); };
}
