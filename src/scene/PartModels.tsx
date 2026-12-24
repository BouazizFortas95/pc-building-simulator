import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { part, partAs } from '../data/parts';
import type { V3 } from '../engine/layout';
import { B, C, G, geo, Label, M, Many, mat, Phillips, R, row, tex, grid } from './kitlib';
import { BoardModel } from './BoardModel';
import { CaseModel } from './CaseModel';

/* Every model is built in the local frame of its slot (see engine/layout.ts), so a model and a drop target always agree. */

export function CpuModel({ id, paste = false }: { id: string; paste?: boolean }) {
  const c = partAs('cpu', id);
  const intel = c.brand === 'Intel';
  const w = intel ? 0.375 : 0.4, h = intel ? 0.45 : 0.4;
  const iw = intel ? 0.29 : 0.335, ih = intel ? 0.37 : 0.335;
  const tri = useMemo(() => new THREE.Shape([new THREE.Vector2(0, 0), new THREE.Vector2(0.055, 0), new THREE.Vector2(0, 0.055)]), []);
  const smd = useMemo(() => [...row(6, [-w / 2 + 0.05, h / 2 - 0.018, 0.018], [0.055, 0, 0]), ...row(6, [-w / 2 + 0.07, -h / 2 + 0.018, 0.018], [0.05, 0, 0])], [w, h]);
  return <group>
    <B s={[w, h, 0.014]} p={[0, 0, 0.007]} m={mat(intel ? '#2f6b45' : '#2b5d49', { rough: 0.5 })} />
    <Many at={grid(20, 22, [-w / 2 + 0.03, -h / 2 + 0.03, -0.002], (w - 0.06) / 19, (h - 0.06) / 21)} s={[0.009, 0.009, c.socket === 'AM4' ? 0.03 : 0.004]} m={M.gold} />
    <Many at={smd} s={[0.022, 0.012, 0.01]} m={mat('#8d7a58')} />
    <R s={[iw + 0.05, ih - 0.08, 0.018]} p={[0, 0, 0.021]} m={M.alu} q={0.008} />
    <R s={[iw, ih, 0.026]} p={[0, 0, 0.03]} m={mat('#c9ccd0', { metal: 0.92, rough: 0.3 })} q={0.012} />
    <Label text={`${c.brand === 'Intel' ? 'INTEL' : 'AMD RYZEN'}\n${c.name.replace(/^(Intel|AMD Ryzen \d) ?/, '').toUpperCase()}\n${c.socket}`} s={[iw * 0.86, ih * 0.6]} p={[0, 0.01, 0.0435]} fg="#4a4d52" size={0.62} />
    <mesh position={[-w / 2 + 0.006, -h / 2 + 0.006, 0.0148]} material={M.gold}><shapeGeometry args={[tri]} /></mesh>
    {paste && <mesh position={[0, 0, 0.044]} scale={[1, 1, 0.45]} material={M.paste}><sphereGeometry args={[0.042, 20, 14]} /></mesh>}
  </group>;
}

export function RamModel({ id, powered = false }: { id: string; powered?: boolean }) {
  const r = partAs('ram', id);
  const d5 = r.type === 'DDR5';
  const h = d5 ? 0.4 : 0.36;
  const heat = mat(r.color!, { metal: 0.75, rough: 0.35 });
  const key = d5 ? 0.02 : 0.055;
  const upper = (0.665 - key - 0.012), lower = (0.665 + key - 0.012);
  return <group>
    {/* PCB with an off-centre notch */}
    <B s={[0.013, upper, 0.1]} p={[0, key + 0.012 + upper / 2, 0.03]} m={M.pcbGreen} />
    <B s={[0.013, lower, 0.1]} p={[0, key - 0.012 - lower / 2, 0.03]} m={M.pcbGreen} />
    <Many at={row(56, [0, -0.63, 0.0], [0, 0.0226, 0]).filter(([, y]) => Math.abs(y - key) > 0.018)} s={[0.0145, 0.014, 0.04]} m={M.gold} />
    <B s={[0.013, 1.33, h - 0.1]} p={[0, 0, h / 2 + 0.02]} m={M.pcbGreen} />
    {[-1, 1].map((k) => <G key={k} p={[k * 0.018, 0, 0]}>
      <R s={[0.018, 1.31, h - 0.1]} p={[0, 0, h / 2 + 0.05]} m={heat} q={0.008} />
      <B s={[0.006, 0.5, 0.05]} p={[k * 0.01, 0.3, h / 2 + 0.1]} m={M.blackMetal} noShadow />
      <Label text={`${r.type}-${r.speed}\n${r.size} GB`} s={[0.42, 0.15]} p={[k * 0.0135, -0.28, h / 2 + 0.05]} r={k > 0 ? [Math.PI / 2, Math.PI / 2, 0] : [Math.PI / 2, -Math.PI / 2, 0]} fg={d5 && r.size === 16 ? '#22252a' : '#f0eee8'} />
    </G>)}
    <R s={[0.05, 1.31, 0.03]} p={[0, 0, h + 0.012]} m={powered ? mat('#ffffff', { emissive: '#9ec7ff', glow: 1.6 }) : mat('#dfe2e6', { rough: 0.3 })} q={0.01} />
  </group>;
}

export function M2Model({ id }: { id: string }) {
  const s = partAs('m2', id);
  return <group>
    <B s={[0.8, 0.22, 0.01]} m={mat(s.color!, { rough: 0.5 })} />
    <B s={[0.03, 0.2, 0.012]} p={[-0.392, 0, 0]} m={M.gold} noShadow />
    <B s={[0.034, 0.018, 0.014]} p={[-0.392, 0.055, 0]} m={M.rubber} noShadow />
    <B s={[0.13, 0.13, 0.016]} p={[-0.25, 0, 0.012]} m={M.chip} /><B s={[0.16, 0.14, 0.016]} p={[-0.06, 0, 0.012]} m={M.chip} /><B s={[0.16, 0.14, 0.016]} p={[0.16, 0, 0.012]} m={M.chip} />
    <Label text={`${s.iface === 'NVMe' ? 'NVMe SSD' : 'SATA SSD'}  ${s.size >= 1000 ? '1 TB' : '500 GB'}\n${s.iface === 'NVMe' ? `PCIe ${s.gen}.0 x4` : 'SATA 6 Gb/s'}`} s={[0.56, 0.17]} p={[0, 0, 0.0215]} bg={s.gen === 4 ? '#e9e6dd' : s.gen === 3 ? '#cfdbe6' : '#cfe0d2'} fg="#1b1c1f" />
    <C a={0.03} h={0.012} p={[0.4, 0, 0]} m={M.gold} seg={18} noShadow />
  </group>;
}

export function SataModel({ id }: { id: string }) {
  const s = partAs('sata', id);
  const hdd = s.kind === 'HDD';
  const m = mat(s.color!, { metal: hdd ? 0.85 : 0.4, rough: 0.4 });
  // Origin: centre of the bottom face, lying flat, connectors toward -x.
  return <group>
    <R s={[1, hdd ? 0.095 : 0.07, 0.7]} p={[0, hdd ? 0.048 : 0.035, 0]} m={m} q={0.012} />
    {hdd && <C a={0.27} h={0.01} p={[0.12, 0.1, 0]} r={[0, 0, 0]} m={M.steel} />}
    <Label text={`${hdd ? '2.5" HARD DISK' : 'SATA SSD'}\n${s.size / 1000} TB`} s={[0.62, 0.34]} p={[hdd ? -0.1 : 0, hdd ? 0.107 : 0.0715, 0]} r={[-Math.PI / 2, 0, 0]} bg={hdd ? '#ece9e0' : undefined} fg={hdd ? '#1b1c1f' : '#dfe2e6'} />
    <B s={[0.03, 0.03, 0.2]} p={[-0.5, 0.03, 0.2]} m={M.plastic} /><B s={[0.03, 0.03, 0.3]} p={[-0.5, 0.03, -0.1]} m={M.plastic} />
    <B s={[0.034, 0.008, 0.17]} p={[-0.503, 0.032, 0.2]} m={M.gold} noShadow /><B s={[0.034, 0.008, 0.27]} p={[-0.503, 0.032, -0.1]} m={M.gold} noShadow />
  </group>;
}

/* ---------- fans ---------- */
const frameGeo = (s: number, t: number) => geo(`frame${s}${t}`, () => {
  const h = s / 2, q = s * 0.08, sh = new THREE.Shape();
  sh.moveTo(-h + q, -h); sh.lineTo(h - q, -h); sh.quadraticCurveTo(h, -h, h, -h + q); sh.lineTo(h, h - q); sh.quadraticCurveTo(h, h, h - q, h); sh.lineTo(-h + q, h); sh.quadraticCurveTo(-h, h, -h, h - q); sh.lineTo(-h, -h + q); sh.quadraticCurveTo(-h, -h, -h + q, -h);
  const hole = new THREE.Path(); hole.absarc(0, 0, s * 0.465, 0, Math.PI * 2, true); sh.holes.push(hole);
  return new THREE.ExtrudeGeometry(sh, { depth: t, bevelEnabled: false, curveSegments: 40 }).translate(0, 0, -t / 2);
});
const bladeGeo = (s: number, t: number, n: number) => geo(`blade${s}${t}${n}`, () => {
  const r0 = s * 0.15, r1 = s * 0.445, seg = 8, arc = (Math.PI * 2) / n * 0.86;
  const v: number[] = [], ix: number[] = [];
  for (let i = 0; i <= seg; i++) for (let j = 0; j <= seg; j++) {
    const r = r0 + ((r1 - r0) * i) / seg, a = arc * (j / seg) + (i / seg) * 0.55;
    v.push(Math.cos(a) * r, Math.sin(a) * r, (0.5 - j / seg) * t * (0.9 - 0.25 * (i / seg)));
  }
  for (let i = 0; i < seg; i++) for (let j = 0; j < seg; j++) { const a = i * (seg + 1) + j, b = a + seg + 1; ix.push(a, b, a + 1, b, b + 1, a + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.setIndex(ix); g.computeVertexNormals(); return g;
});
/** Fan in the XY plane, blowing along -Z. */
export function FanModel({ s = 1.2, t = 0.25, spin = false, ring = false, frame = '#17181b', blade = '#2c2f34', n = 9 }: { s?: number; t?: number; spin?: boolean; ring?: boolean; frame?: string | null; blade?: string; n?: number }) {
  const rotor = useRef<THREE.Group>(null), v = useRef(0);
  useFrame((_, dt) => { v.current = THREE.MathUtils.damp(v.current, spin ? 22 : 0, 1.6, dt); if (rotor.current && v.current > 0.01) rotor.current.rotation.z += v.current * Math.min(dt, 0.05); });
  const bm = mat(blade, { rough: 0.45, side: THREE.DoubleSide });
  return <group>
    {frame && <mesh geometry={frameGeo(s, t)} material={mat(frame, { rough: 0.55 })} castShadow receiveShadow />}
    {frame && [[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([x, y]) => <C key={`${x}${y}`} a={0.03} h={t + 0.006} p={[x * s * 0.4375, y * s * 0.4375, 0]} m={M.rubber} seg={12} noShadow />)}
    {ring && <mesh material={spin ? mat('#ffffff', { emissive: '#8fb9ff', glow: 1.8 }) : mat('#cfd4da', { rough: 0.3 })} geometry={geo(`ring${s}`, () => new THREE.TorusGeometry(s * 0.455, 0.012, 8, 60))} position={[0, 0, t / 2]} />}
    <group ref={rotor}>
      <C a={s * 0.17} h={t * 0.8} m={bm} />
      <Label text="PWM" s={[s * 0.2, s * 0.1]} p={[0, 0, t * 0.41]} fg="#8b8f96" />
      {Array.from({ length: n }, (_, i) => <mesh key={i} geometry={bladeGeo(s, t * 0.85, n)} material={bm} rotation={[0, 0, (i / n) * Math.PI * 2]} castShadow />)}
    </group>
    {frame && <G p={[0, 0, -t / 2 + 0.01]}>{[0, 1, 2, 3].map((i) => <G key={i} r={[0, 0, (i * Math.PI) / 2 + 0.4]}><B s={[s * 0.3, 0.025, 0.015]} p={[s * 0.32, 0, 0]} m={mat(frame, { rough: 0.55 })} noShadow /></G>)}<C a={s * 0.17} h={0.02} m={mat(frame, { rough: 0.55 })} noShadow /></G>}
  </group>;
}

/* ---------- coolers ---------- */
export function CoolerModel({ id, spin = false, tight = true }: { id: string; spin?: boolean; tight?: boolean }) {
  const c = partAs('cooler', id);
  if (c.kind === 'aio') return <PumpBlock spin={spin} tight={tight} />;
  return c.height < 80 ? <StockCooler id={id} spin={spin} tight={tight} /> : <TowerCooler dual={!!c.dual} h={c.height / 100} spin={spin} tight={tight} />;
}
const Bracket = ({ tight }: { tight: boolean }) => <group>
  {[-1, 1].map((k) => <B key={k} s={[0.8, 0.09, 0.02]} p={[0, k * 0.36, 0.05]} m={M.darkSteel} />)}
  {[[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([x, y]) => <G key={`${x}${y}`} p={[x * 0.36, y * 0.36, tight ? 0.075 : 0.12]}><C a={0.03} h={0.07} m={M.steel} seg={16} /><Phillips a={0.034} p={[0, 0, 0.04]} /></G>)}
</group>;
function TowerCooler({ dual, h, spin, tight }: { dual: boolean; h: number; spin: boolean; tight: boolean }) {
  const n = Math.floor((h - 0.42) / 0.034);
  const stacks = dual ? [-0.36, 0.36] : [-0.08];
  const depth = dual ? 0.44 : 0.46;
  const pipes = [-0.42, -0.25, 0.25, 0.42];
  return <group>
    <Bracket tight={tight} />
    <R s={[0.42, 0.42, 0.1]} p={[0, 0, 0.05]} m={mat('#c7a489', { metal: 0.95, rough: 0.25 })} q={0.015} />
    <R s={[0.44, 0.4, 0.08]} p={[0, 0, 0.13]} m={M.alu} q={0.015} />
    {stacks.map((x) => <G key={x} p={[x, 0, 0]}>
      <Many at={row(n, [0, 0, 0.36], [0, 0, 0.034])} s={[depth, 1.18, 0.007]} m={M.alu} shadow />
      {[-1, 1].map((k) => <B key={k} s={[depth, 0.006, n * 0.034]} p={[0, k * 0.592, 0.36 + (n * 0.034) / 2 - 0.017]} m={M.alu} />)}
      <R s={[depth + 0.01, 1.2, 0.035]} p={[0, 0, h - 0.015]} m={M.blackMetal} q={0.015} />
      {pipes.map((y) => <C key={y} a={0.034} h={0.02} p={[0, y, h + 0.012]} m={M.copper} seg={16} />)}
    </G>)}
    {pipes.flatMap((y) => stacks.map((x) => {
      const g = geo(`pipe${x}${y}${h}`, () => new THREE.TubeGeometry(new THREE.CatmullRomCurve3([new THREE.Vector3(0, y * 0.45, 0.1), new THREE.Vector3(x * 0.7, y * 0.6, 0.17), new THREE.Vector3(x, y, 0.32), new THREE.Vector3(x, y, h - 0.03)]), 24, 0.032, 10));
      return <mesh key={`${x}${y}`} geometry={g} material={M.copper} castShadow />;
    }))}
    <G p={[dual ? 0 : 0.29, 0, h / 2 + 0.12]} r={[0, Math.PI / 2, 0]}><FanModel s={1.2} t={dual ? 0.24 : 0.25} spin={spin} blade="#5a5f67" frame="#25272b" /></G>
    <Label text={dual ? 'TWIN 168' : 'TOWER 155'} s={[0.9, 0.18]} p={[stacks[0], 0, h + 0.004]} r={[0, 0, Math.PI / 2]} fg="#8b8f96" />
  </group>;
}
function StockCooler({ id, spin, tight }: { id: string; spin: boolean; tight: boolean }) {
  const amd = id.endsWith('amd');
  const fins = useMemo(() => Array.from({ length: 44 }, (_, i) => (i / 44) * Math.PI * 2), []);
  const h = amd ? 0.54 : 0.47;
  return <group>
    <C a={0.17} h={h - 0.22} p={[0, 0, (h - 0.22) / 2]} m={amd ? M.alu : M.copper} />
    {fins.map((a) => <G key={a} r={[0, 0, a]}><B s={[0.28, 0.008, h - 0.26]} p={[0.3, 0, (h - 0.22) / 2 + 0.03]} m={M.alu} noShadow /></G>)}
    {[[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([x, y]) => <G key={`${x}${y}`} p={[x * 0.36, y * 0.36, 0]}><C a={0.035} h={tight ? 0.2 : 0.27} p={[0, 0, tight ? 0.1 : 0.135]} m={M.plastic} /><B s={[0.05, 0.012, 0.01]} p={[0, 0, tight ? 0.206 : 0.276]} m={M.white} noShadow /></G>)}
    <G p={[0, 0, h - 0.11]}><C a={0.47} h={0.03} p={[0, 0, -0.11]} m={M.plastic} /><FanModel s={0.96} t={0.2} spin={spin} frame={null} blade="#25272b" n={7} />
      <mesh geometry={geo('stockring', () => new THREE.TorusGeometry(0.46, 0.022, 10, 48))} material={M.plastic} castShadow /></G>
  </group>;
}
function PumpBlock({ spin, tight }: { spin: boolean; tight: boolean }) {
  return <group>
    <Bracket tight={tight} />
    <C a={0.27} h={0.06} p={[0, 0, 0.03]} m={M.copper} />
    <C a={0.33} h={0.36} p={[0, 0, 0.25]} m={M.blackMetal} seg={40} />
    <C a={0.29} h={0.01} p={[0, 0, 0.434]} m={mat('#0b0c0e', { rough: 0.12, metal: 0.2 })} seg={40} />
    <mesh position={[0, 0, 0.436]} geometry={geo('pumpring', () => new THREE.TorusGeometry(0.3, 0.012, 8, 60))} material={spin ? mat('#ffffff', { emissive: '#8fb9ff', glow: 2 }) : mat('#cfd4da')} />
    <Label text="LIQUID" s={[0.34, 0.12]} p={[0, 0, 0.441]} fg={spin ? '#dfe9ff' : '#80858c'} />
    {[-0.09, 0.09].map((y) => <C key={y} a={0.05} h={0.12} p={[0.36, y, 0.26]} r={[0, 0, Math.PI / 2]} m={M.plasticGrey} />)}
  </group>;
}
/** Horizontal radiator with its fans underneath. Origin: centre of the top face. Length along X. */
export function Radiator({ mm, spin }: { mm: number; spin: boolean }) {
  const n = mm / 120, len = n * 1.2;
  return <group>
    <B s={[len, 0.24, 1.14]} p={[0, -0.13, 0]} m={mat('#101113', { rough: 0.8, metal: 0.4 })} />
    <Many at={row(Math.floor(len / 0.045), [-len / 2 + 0.02, -0.13, 0], [0.045, 0, 0])} s={[0.008, 0.25, 1.1]} m={M.darkSteel} />
    {[-1, 1].map((k) => <R key={k} s={[len + 0.36, 0.27, 0.06]} p={[0, -0.135, k * 0.58]} m={M.blackMetal} q={0.015} />)}
    {[-1, 1].map((k) => <R key={k} s={[0.18, 0.27, 1.2]} p={[k * (len / 2 + 0.09), -0.135, 0]} m={M.blackMetal} q={0.03} />)}
    {Array.from({ length: n }, (_, i) => <G key={i} p={[-len / 2 + 0.6 + i * 1.2, -0.39, 0]} r={[Math.PI / 2, 0, 0]}><FanModel s={1.19} t={0.24} spin={spin} ring /></G>)}
  </group>;
}

/* ---------- graphics card ---------- */
export function GpuModel({ id, spin = false }: { id: string; spin?: boolean }) {
  const g = partAs('gpu', id);
  const L = g.len / 100, t = g.slots * 0.203 - 0.04, fans = g.len > 270 ? 3 : 2;
  const body = mat(g.color!, { rough: 0.42, metal: 0.35 });
  const fd = Math.min(1.02, (L - 0.2) / fans - 0.04);
  const z0 = 0.12, zh = 1.2, zc = z0 + zh / 2;
  return <group>
    {/* PCB and gold contacts */}
    <B s={[L - 0.1, 0.016, 1.1]} p={[L / 2 + 0.02, 0, zc - 0.03]} m={M.pcbGreen} />
    <B s={[0.86, 0.014, 0.16]} p={[0.965, 0, 0.0]} m={M.pcbGreen} />
    <Many at={row(40, [0.56, 0, -0.035], [0.021, 0, 0]).filter((_, i) => i !== 5)} s={[0.013, 0.016, 0.07]} m={M.gold} />
    {/* Backplate */}
    <R s={[L, 0.02, zh]} p={[L / 2 + 0.01, 0.028, zc]} m={M.blackMetal} q={0.008} />
    <Label text={g.name.replace('GeForce ', '').replace('Radeon ', '').toUpperCase()} s={[1.3, 0.24]} p={[L * 0.5, 0.0395, zc]} r={[-Math.PI / 2, 0, 0]} fg="#a9adb3" />
    <Many at={row(7, [L - 0.5, 0.039, 0.4], [0.05, 0, 0])} s={[0.02, 0.003, 0.5]} m={M.rubber} />
    {/* Heatsink fins, visible from the sides */}
    <Many at={row(Math.floor((L - 0.16) / 0.05), [0.1, -t / 2 - 0.0, zc], [0.05, 0, 0])} s={[0.012, t - 0.1, zh - 0.08]} m={M.alu} />
    {/* Shroud: rails at the edges, dark fan deck underneath */}
    <R s={[L, t * 0.62, 0.07]} p={[L / 2 + 0.01, -t * 0.62, z0 + zh - 0.03]} m={body} q={0.025} />
    <R s={[L, t * 0.62, 0.07]} p={[L / 2 + 0.01, -t * 0.62, z0 + 0.04]} m={body} q={0.025} />
    <R s={[0.09, t * 0.8, zh]} p={[L - 0.03, -t * 0.5, zc]} m={body} q={0.03} />
    <R s={[0.09, t * 0.8, zh]} p={[0.05, -t * 0.5, zc]} m={body} q={0.03} />
    <B s={[L - 0.1, 0.03, zh - 0.06]} p={[L / 2, -t + 0.12, zc]} m={M.plastic} />
    {Array.from({ length: fans }, (_, i) => <G key={i} p={[0.12 + (L - 0.2) * ((i + 0.5) / fans), -t + 0.06, zc]} r={[Math.PI / 2, 0, 0]}>
      <FanModel s={fd} t={0.11} spin={spin} frame={null} blade="#1e2023" n={11} />
      <mesh geometry={geo(`gring${fd}`, () => new THREE.TorusGeometry(fd * 0.475, 0.022, 8, 48))} material={body} castShadow />
    </G>)}
    <Label text={g.name} s={[1.5, 0.13]} p={[L * 0.36, -t * 0.62, z0 + zh + 0.0065]} fg={g.color === '#d5d5d1' ? '#3a3d42' : spin ? '#ffffff' : '#c9ccd1'} />
    {/* Bracket with video outputs, facing the rear */}
    <B s={[0.018, g.slots * 0.203 - 0.01, 1.22]} p={[-0.075, -(g.slots * 0.203) / 2 + 0.09, 0.66]} m={M.steel} />
    <B s={[0.1, 0.12, 0.018]} p={[-0.05, -0.03, 1.27]} m={M.steel} />
    {[0.3, 0.55, 0.8, 1.05].map((z) => <B key={z} s={[0.03, 0.055, 0.17]} p={[-0.08, -0.05, z]} m={M.rubber} noShadow />)}
    {/* Power sockets on the edge that faces the glass */}
    {Array.from({ length: g.pcie8 + g.pcie16 }, (_, i) => {
      const w = g.pcie16 ? 0.21 : 0.2;
      return <G key={i} p={[L - 0.5 - i * 0.26, -0.03, z0 + zh - 0.02]}><R s={[w, 0.1, 0.09]} m={M.plastic} q={0.01} /><Many at={grid(g.pcie16 ? 6 : 4, 2, [g.pcie16 ? -0.075 : -0.063, -0.021, 0.046], g.pcie16 ? 0.03 : 0.042, 0.042)} s={[0.022, 0.026, 0.003]} m={mat('#050506')} /></G>;
    })}
  </group>;
}

/* ---------- power supply: a sealed box ---------- */
const honey = () => tex('honey', 256, 256, (c) => {
  c.fillStyle = '#1d1f22'; c.fillRect(0, 0, 256, 256); c.fillStyle = '#050506';
  for (let y = 0; y < 9; y++) for (let x = 0; x < 9; x++) { c.beginPath(); const px = x * 32 + (y % 2 ? 16 : 0), py = y * 28.4; for (let k = 0; k < 6; k++) { const a = (k * Math.PI) / 3 + Math.PI / 6; c.lineTo(px + Math.cos(a) * 14, py + Math.sin(a) * 14); } c.fill(); }
}, [4, 2]);
export function PsuModel({ id, screwed = false }: { id: string; screwed?: boolean }) {
  const p = partAs('psu', id);
  return <group>
    <R s={[1.6, 0.86, 1.5]} p={[0.8, 0.43, 0.75]} m={mat(p.color!, { rough: 0.55, metal: 0.5 })} q={0.025} />
    <Label text={`${p.watts} W\n${p.rating}`} s={[1.2, 0.5]} p={[0.8, 0.45, 1.5025]} fg="#e8e6e0" size={0.62} />
    <Label text={'SEALED UNIT. DO NOT OPEN'} s={[1.1, 0.09]} p={[0.8, 0.12, 1.5025]} fg="#e0b040" />
    <G p={[-0.003, 0.43, 0.75]} r={[0, -Math.PI / 2, 0]}>
      <mesh material={mat('#ffffff', { map: honey(), rough: 0.7, metal: 0.4 })}><planeGeometry args={[1.38, 0.74]} /></mesh>
      <R s={[0.32, 0.26, 0.04]} p={[0.42, -0.14, 0.01]} m={M.plastic} q={0.02} /><B s={[0.2, 0.13, 0.05]} p={[0.42, -0.14, 0.015]} m={M.rubber} />
      <B s={[0.12, 0.2, 0.05]} p={[0.12, -0.14, 0.01]} m={M.plastic} /><Label text={'I\nO'} s={[0.06, 0.15]} p={[0.12, -0.14, 0.0365]} />
      {screwed && [[-0.68, 0.36], [0.68, 0.36], [-0.68, -0.36], [0.68, -0.36]].map(([x, y]) => <Phillips key={`${x}${y}`} p={[x, y, 0.045]} a={0.04} />)}
    </G>
    {/* Cable exit and one modular socket */}
    <R s={[0.05, 0.3, 0.42]} p={[1.6, 0.42, 0.5]} m={M.rubber} q={0.02} />
    <R s={[0.05, 0.12, 0.3]} p={[1.6, 0.3, 1.2]} m={M.plastic} q={0.01} />
    <Label text="SATA" s={[0.22, 0.08]} p={[1.603, 0.43, 1.2]} r={[0, Math.PI / 2, 0]} />
    <G p={[0.8, -0.005, 0.75]} r={[Math.PI / 2, 0, 0]}><FanModel s={1.36} t={0.03} frame={null} /></G>
  </group>;
}

/* ---------- fasteners, paste, connectors ---------- */
export const Standoff = ({ p }: { p?: V3 }) => <G p={p}><C a={0.034} h={0.065} p={[0, 0, 0.033]} m={M.brass} seg={6} /><C a={0.016} h={0.004} p={[0, 0, 0.067]} m={M.rubber} seg={12} noShadow /></G>;
function Fastener({ id }: { id: string }) {
  if (id === 'standoffs') return <group scale={2.4}>{([[0, 0, 0], [0.09, 0.03, 0], [0.03, 0.1, 0], [-0.07, 0.05, 0]] as V3[]).map((p) => <Standoff key={p.join()} p={p} />)}</group>;
  const k = id === 'screw-632' ? 1 : id === 'screw-m3' ? 0.75 : 0.5;
  const S = ({ p }: { p: V3 }) => <G p={p}><Phillips a={0.05 * k + 0.012} p={[0, 0, 0.13 * k]} m={id === 'screw-m3' ? M.blackMetal : M.steel} /><C a={0.024 * k + 0.004} h={0.15 * k} p={[0, 0, 0.05 * k]} m={M.darkSteel} seg={12} /><Many at={row(6, [0, 0, 0.005], [0, 0, 0.02 * k])} s={[0.058 * k, 0.058 * k, 0.008 * k]} m={M.steel} shape="cyl" /></G>;
  return <group scale={1.7}>{(id === 'screw-m2' ? [[0, 0, 0]] : [[0, 0, 0], [0.13, 0.04, 0], [0.04, 0.14, 0]] as V3[]).map((p) => <S key={p.join()} p={p as V3} />)}</group>;
}
const PasteModel = () => <group rotation={[0.5, 0, 0.5]}>
  <C a={0.1} h={0.75} p={[0, 0, 0.75]} m={mat('#e9e7e1', { rough: 0.3 })} /><C a={0.03} b={0.055} h={0.24} p={[0, 0, 0.26]} r={[-Math.PI / 2, 0, 0]} m={M.plastic} /><C a={0.13} h={0.03} p={[0, 0, 1.12]} m={M.plastic} /><C a={0.05} h={0.3} p={[0, 0, 1.26]} m={M.plastic} /><C a={0.1} h={0.03} p={[0, 0, 1.42]} m={M.plastic} />
  <Label text={'THERMAL PASTE'} s={[0.62, 0.12]} p={[0.0, 0.102, 0.75]} r={[-Math.PI / 2, 0, Math.PI / 2]} fg="#1b1c1f" />
</group>;

/** Plug sitting on its connector. Origin at the socket mouth, cable leaving along +Z. */
export function Plug({ id, tail = false }: { id: string; tail?: boolean }) {
  const c = partAs('cable', id);
  const dims: Record<string, V3> = { 'cb-atx24': [0.1, 0.52, 0.17], 'cb-eps': [0.18, 0.1, 0.17], 'cb-pcie8': [0.18, 0.1, 0.17], 'cb-pcie16': [0.2, 0.09, 0.16], 'cb-satapwr': [0.1, 0.05, 0.28], 'cb-satadata': [0.12, 0.05, 0.16], 'cb-usb3': [0.09, 0.27, 0.15], 'cb-usb2': [0.15, 0.07, 0.13], 'cb-audio': [0.15, 0.07, 0.13], 'cb-cpufan': [0.12, 0.05, 0.1], 'cb-pump': [0.12, 0.05, 0.1], 'cb-sysfan': [0.12, 0.05, 0.1], 'cb-pwrsw': [0.08, 0.04, 0.13], 'cb-led': [0.08, 0.04, 0.13] };
  const d = dims[id];
  const m = id === 'cb-satadata' || id === 'cb-usb3' || id === 'cb-pwrsw' || id === 'cb-led' ? mat(c.color!, { rough: 0.5 }) : M.plastic;
  const text = { 'cb-eps': 'CPU', 'cb-pcie8': 'PCIe', 'cb-pcie16': '12V-2x6', 'cb-atx24': '24-PIN', 'cb-usb3': 'USB 3', 'cb-usb2': 'USB', 'cb-audio': 'AUDIO', 'cb-pwrsw': 'PWR SW', 'cb-led': 'LED', 'cb-cpufan': 'CPU', 'cb-pump': 'PUMP', 'cb-sysfan': 'FAN', 'cb-satadata': 'SATA', 'cb-satapwr': 'PWR' }[id]!;
  const sata = id.startsWith('cb-sata');
  const r: V3 = sata ? [0, -Math.PI / 2, 0] : [0, 0, 0];
  return <group rotation={tail ? undefined : r}>
    <R s={sata ? [d[2], d[1], 0.12] : d} p={[0, 0, (sata ? 0.12 : d[2]) / 2]} m={m} q={0.012} />
    <Label text={text} s={id === 'cb-atx24' || id === 'cb-usb3' ? [0.26, 0.07] : [Math.max(0.08, (sata ? d[2] : d[0]) * 0.9), 0.045]} r={id === 'cb-atx24' || id === 'cb-usb3' ? [0, 0, Math.PI / 2] : undefined} p={[0, 0, (sata ? 0.12 : d[2]) + 0.0015]} fg={id === 'cb-led' ? '#22252a' : '#e8e6e0'} />
    {tail && <mesh material={mat(id === 'cb-satadata' ? '#b3362b' : '#2a2c30', { rough: 0.7 })} castShadow geometry={geo(`tail${id === 'cb-atx24'}`, () => {
      const k = id === 'cb-atx24' ? 0.08 : 0.036;
      return new THREE.TubeGeometry(new THREE.CatmullRomCurve3([[0, 0, 0.1], [0, 0.03, 0.4], [0.25, 0.1, 0.72], [0.62, 0, 0.7], [0.72, -0.3, 0.4], [0.42, -0.42, 0.2], [0.3, -0.2, 0.36]].map((q) => new THREE.Vector3(...(q as V3)))), 48, k, 10);
    })} />}
  </group>;
}

/** Any catalogue item, used by the ghost, the thumbnails and the academy. */
export function PartModel({ id, spin = false }: { id: string; spin?: boolean }) {
  const p = part(id);
  switch (p.cat) {
    case 'case': return <CaseModel id={id} glass />;
    case 'board': return <BoardModel id={id} />;
    case 'cpu': return <CpuModel id={id} />;
    case 'ram': return <RamModel id={id} />;
    case 'm2': return <M2Model id={id} />;
    case 'sata': return <SataModel id={id} />;
    case 'gpu': return <GpuModel id={id} spin={spin} />;
    case 'psu': return <PsuModel id={id} />;
    case 'cooler': return p.kind === 'aio' ? <group><PumpBlock spin={spin} tight /><G p={[0, 1.7, 0.4]} r={[Math.PI / 2, 0, 0]}><Radiator mm={p.rad} spin={spin} /></G></group> : <CoolerModel id={id} spin={spin} />;
    case 'fan': return <FanModel s={p.size / 100} spin={spin} ring />;
    case 'fastener': return <Fastener id={id} />;
    case 'paste': return <PasteModel />;
    case 'cable': return <Plug id={id} tail />;
  }
}
