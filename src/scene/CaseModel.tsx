import * as THREE from 'three';
import { useMemo } from 'react';
import { boardLayout, caseLayout, type V3 } from '../engine/layout';
import { partAs } from '../data/parts';
import type { FF } from '../engine/types';
import { B, C, G, geo, Label, M, Many, mat, R, row, tex } from './kitlib';

const mesh = () => tex('mesh', 128, 128, (c) => { c.fillStyle = '#26282c'; c.fillRect(0, 0, 128, 128); c.fillStyle = '#060607'; for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) { c.beginPath(); c.arc(x * 16 + (y % 2 ? 8 : 0), y * 16 + 8, 5.4, 0, 7); c.fill(); } }, [10, 18]);

/** Origin: rear-bottom corner of the motherboard tray. The glass side is +Z. */
export function CaseModel({ id, glass = false, covers = [], coverIdx = [], standoffs = null, powered = false }: { id: string; glass?: boolean; covers?: number[]; coverIdx?: number[]; standoffs?: FF | null; powered?: boolean }) {
  const c = partAs('case', id);
  const K = caseLayout(c.ff);
  const { w, h, d } = K;
  const back = 0.24; // cable space behind the tray
  const paint = mat(c.color!, { rough: 0.5, metal: 0.35 });
  const inner = mat(c.id === 'case-matx' ? '#c4c3be' : '#3c4046', { rough: 0.6, metal: 0.4 });
  const [bx, by] = K.board;
  const T = 0.03;
  const zc = (d - back) / 2, dz = d + back;
  const fanCut = K.fans.rear.p;
  // Slot 0 lines up with the first expansion position on every board size.
  const slots = useMemo(() => Array.from({ length: c.slots }, (_, i) => i), [c.slots]);
  const so = standoffs ? boardLayout(standoffs).holes : [];
  const io = { y0: by - 1.52, y1: by - 0.08 };
  const slotBot = by - 1.6 - 0.203 * c.slots + 0.08;
  const grommets: V3[] = [[bx + 0.8, by + 0.2, 0.012], ...(['ATX', 'mATX'].includes(c.ff) ? [[bx + 2.44 + 0.26, by - 0.9, 0.012], [bx + 2.44 + 0.26, by - 2.0, 0.012]] as V3[] : [[bx + 1.7 + 0.26, by - 0.7, 0.012]] as V3[])];
  return <group>
    {/* Tray and shell */}
    <B s={[w, h, T]} p={[w / 2, h / 2, -T / 2]} m={inner} />
    <B s={[w, h, T]} p={[w / 2, h / 2, -back]} m={paint} />
    <B s={[w, T, dz]} p={[w / 2, -T / 2, zc]} m={paint} />
    <G p={[w / 2, h, 0]}>
      <B s={[w, T, 0.35]} p={[0, T / 2, -back + 0.175]} m={paint} /><B s={[w, T, 0.35]} p={[0, T / 2, d - 0.175]} m={paint} />
      <B s={[0.4, T, dz - 0.7]} p={[w / 2 - 0.2, T / 2, zc]} m={paint} /><B s={[0.2, T, dz - 0.7]} p={[-w / 2 + 0.1, T / 2, zc]} m={paint} />
      <mesh position={[-0.1, 0.02, zc]} rotation={[-Math.PI / 2, 0, 0]} material={mat('#ffffff', { map: mesh(), rough: 0.7, metal: 0.4, side: THREE.DoubleSide })} receiveShadow><planeGeometry args={[w - 0.6, dz - 0.7]} /></mesh>
    </G>
    {/* Front: frame, mesh and ports */}
    <B s={[T, h, 0.16]} p={[w, h / 2, -back + 0.08]} m={paint} /><B s={[T, h, 0.16]} p={[w, h / 2, d - 0.08]} m={paint} />
    <B s={[T, 0.2, dz]} p={[w, 0.1, zc]} m={paint} /><B s={[T, 0.2, dz]} p={[w, h - 0.1, zc]} m={paint} />
    <R s={[0.12, h + 0.02, dz]} p={[w + 0.09, h / 2, zc]} m={paint} q={0.04} />
    <mesh position={[w + 0.152, h / 2, zc]} rotation={[0, Math.PI / 2, 0]} material={mat('#ffffff', { map: mesh(), rough: 0.7, metal: 0.4 })}><planeGeometry args={[dz - 0.3, h - 0.4]} /></mesh>
    <Label text="MERIDIAN" s={[0.7, 0.12]} p={[w + 0.156, 0.32, zc]} r={[0, Math.PI / 2, 0]} fg="#d8d6cf" />
    <G p={[w - 0.4, h + T, d - 0.45]}>
      <C a={0.075} h={0.03} p={[0, 0.012, 0]} r={[0, 0, 0]} m={M.alu} />
      <mesh position={[0, 0.029, 0]} rotation={[-Math.PI / 2, 0, 0]} geometry={geo('pwrring', () => new THREE.RingGeometry(0.05, 0.062, 28))} material={powered ? mat('#ffffff', { emissive: '#bcd6ff', glow: 3 }) : M.plasticGrey} />
      <B s={[0.05, 0.012, 0.14]} p={[0, 0.004, -0.3]} m={mat('#2f66b0')} noShadow /><B s={[0.05, 0.012, 0.14]} p={[0, 0.004, -0.52]} m={mat('#2f66b0')} noShadow />
      <C a={0.022} h={0.014} p={[0, 0.004, -0.72]} r={[0, 0, 0]} m={M.rubber} />
    </G>
    {/* Rear: built around the I/O opening, fan opening and expansion slots */}
    <B s={[T, h - io.y1, dz]} p={[0, (h + io.y1) / 2, zc]} m={paint} />
    <B s={[T, h - fanCut[1] - 0.6 > 0 ? io.y1 - io.y0 : 0.01, 0.14]} p={[0, (io.y1 + io.y0) / 2, 0.55]} m={paint} />
    <B s={[T, io.y1 - io.y0, 0.1]} p={[0, (io.y1 + io.y0) / 2, d - 0.05]} m={paint} />
    <B s={[T, io.y1 - io.y0, back]} p={[0, (io.y1 + io.y0) / 2, -back / 2]} m={paint} />
    <B s={[T, io.y0 - slotBot + 0.0, d - 1.25]} p={[0, (io.y0 + slotBot) / 2, 1.25 + (d - 1.25) / 2]} m={paint} />
    <B s={[T, io.y0 - slotBot, back + 0.12]} p={[0, (io.y0 + slotBot) / 2, 0.06 - back / 2]} m={paint} />
    <mesh position={[-0.005, fanCut[1], fanCut[2]]} rotation={[0, -Math.PI / 2, 0]} material={mat('#ffffff', { map: mesh(), rough: 0.7, metal: 0.4, opacity: 0.75, side: THREE.DoubleSide })}><planeGeometry args={[1.15, 1.2]} /></mesh>
    {slots.map((i) => {
      const y = by - 1.6 - 0.203 * i - 0.02;
      const open = covers.some((s, k) => { const first = coverIdx[k] ?? s; return i >= first && i < first + 3; });
      return <group key={i}><B s={[T, 0.02, 1.2]} p={[0, y + 0.1, 0.68]} m={paint} />{!open && <><B s={[0.02, 0.165, 1.16]} p={[-0.005, y, 0.68]} m={M.steel} /><Many at={row(8, [-0.016, y, 0.24], [0, 0, 0.12])} s={[0.004, 0.06, 0.05]} m={M.rubber} /></>}</group>;
    })}
    <B s={[T, Math.max(0.02, slotBot - 0.96), dz]} p={[0, (slotBot + 0.96) / 2, zc]} m={paint} />
    {[[0.96, 0.05], [0.05, 0.05]].map(([y]) => <B key={y} s={[T, 0.09, dz]} p={[0, y, zc]} m={paint} />)}
    <B s={[T, 0.95, K.psu[2] + back]} p={[0, 0.5, (K.psu[2] - back) / 2]} m={paint} />
    <B s={[T, 0.95, Math.max(0.02, d - K.psu[2] - 1.5)]} p={[0, 0.5, (d + K.psu[2] + 1.5) / 2]} m={paint} />

    {/* Shroud above the power supply, open at the side so the work stays visible */}
    <B s={[w - 0.42, 0.025, d - 0.06]} p={[(w - 0.42) / 2, K.shroud - 0.012, d / 2 - 0.02]} m={inner} />
    {Object.values(K.bays).map((b) => <G key={b[0]} p={b}>{[-1, 1].map((k) => <B key={k} s={[0.9, 0.012, 0.03]} p={[0, -0.006, k * 0.3]} m={M.darkSteel} noShadow />)}</G>)}
    {/* Rubber grommets for cables */}
    {grommets.map((g, i) => <R key={i} s={i ? [0.17, 0.6, 0.03] : [0.4, 0.14, 0.03]} p={g} m={M.rubber} q={0.014} />)}
    <R s={[0.7, 0.14, 0.03]} p={[bx + 1.2, Math.max(K.shroud + 0.1, 0), 0.012]} m={M.rubber} q={0.014} />
    {/* Front fan rails */}
    {[-0.62, 0.62].map((z) => <B key={z} s={[0.03, h - K.shroud - 0.2, 0.05]} p={[w - 0.03, (h + K.shroud) / 2, d / 2 + z]} m={inner} />)}
    {so.map(([x, y]) => <G key={`${x}${y}`} p={[bx + x, by + y, 0]}><C a={0.034} h={0.07} p={[0, 0, 0.035]} m={M.brass} seg={6} /></G>)}
    {/* Feet */}
    {[[0.3, 0.15], [w - 0.3, 0.15], [0.3, d - 0.2], [w - 0.3, d - 0.2]].map(([x, z]) => <C key={`${x}${z}`} a={0.12} h={0.08} p={[x, -0.06, z]} r={[0, 0, 0]} m={M.rubber} />)}
    {glass && <group>
      <mesh position={[w / 2, h / 2, d + 0.02]} material={mat('#8f9aa6', { opacity: 0.16, rough: 0.05, metal: 0.1 })}><boxGeometry args={[w - 0.04, h - 0.04, 0.03]} /></mesh>
      {[[0.12, 0.12], [w - 0.12, 0.12], [0.12, h - 0.12], [w - 0.12, h - 0.12]].map(([x, y]) => <C key={`${x}${y}`} a={0.05} h={0.05} p={[x, y, d + 0.05]} m={M.alu} />)}
    </group>}
    {powered && <pointLight position={[w * 0.6, h * 0.8, d * 0.75]} color="#b8d0ff" intensity={5} distance={5} decay={2} />}
  </group>;
}
