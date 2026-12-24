import * as THREE from 'three';
import type { Build } from '../engine/types';
import { buildBoard, buildCase, MAT, pose, type Frame, type V3 } from '../engine/layout';

export const DESK_CASE_X = 1.9;
const E0 = new THREE.Euler(-Math.PI / 2, 0, 0);

export const caseOrigin = (b: Build): V3 => { const C = buildCase(b); return C ? [DESK_CASE_X - C.w / 2, 0.1, -C.d / 2] : [DESK_CASE_X, 0.1, 0]; };
export function boardWorld(b: Build): { p: V3; r: THREE.Euler } {
  const L = buildBoard(b), C = buildCase(b);
  if (b.board?.loc === 'case' && C) { const o = caseOrigin(b); return { p: [o[0] + C.board[0], o[1] + C.board[1], o[2] + C.board[2]], r: new THREE.Euler() }; }
  const w = L?.w ?? 2.44, h = L?.h ?? 3.05;
  return { p: [MAT[0] - w / 2, MAT[1] + 0.05, MAT[2] - h / 2], r: E0 };
}
export function frameMatrix(b: Build, f: Frame): THREE.Matrix4 {
  const m = new THREE.Matrix4();
  if (f === 'case') return m.makeTranslation(...caseOrigin(b));
  if (f === 'board') { const w = boardWorld(b); return m.compose(new THREE.Vector3(...w.p), new THREE.Quaternion().setFromEuler(w.r), new THREE.Vector3(1, 1, 1)); }
  return m;
}
/** World matrix of a slot, as the engine's layout defines it. */
export function worldPose(b: Build, id: string) {
  const q = pose(b, id);
  if (!q) return null;
  const local = new THREE.Matrix4().compose(new THREE.Vector3(...q.p), new THREE.Quaternion().setFromEuler(new THREE.Euler(...q.r)), new THREE.Vector3(1, 1, 1));
  const m = frameMatrix(b, q.frame).multiply(local);
  const pos = new THREE.Vector3(), quat = new THREE.Quaternion(), s = new THREE.Vector3();
  m.decompose(pos, quat, s);
  const from = new THREE.Vector3(...q.from).transformDirection(frameMatrix(b, q.frame));
  return { pos, quat, from, size: q.size, frame: q.frame };
}
/** Visual centre of a target, where its marker is drawn. Slots whose origin is a corner are shifted. */
export function markerPoint(b: Build, id: string): THREE.Vector3 | null {
  const w = worldPose(b, id);
  if (!w) return null;
  const off = new THREE.Vector3();
  if (id === 'bench') off.set(1.22, -1.5, 0.05);
  else if (id === 'tray') off.set(w.size[0] / 2, -w.size[1] / 2, 0.1);
  else if (id === 'psu') off.set(0.8, 0.43, 1.5);
  else if (id === 'desk') off.set(0, 0.2, 0);
  else if (id.startsWith('pcie:')) off.set(1, 0, 0.08);
  else if (id.startsWith('ram:')) off.set(0, { A1: 0.38, A2: 0.13, B1: -0.13, B2: -0.38 }[id.slice(4)] ?? 0, 0.12);
  else if (/^bay\d$/.test(id)) off.set(0, 0.08, 0);
  else if (id === 'cooler' || id === 'cpu' || id === 'paste') off.set(0, 0, 0.05);
  return off.applyQuaternion(w.quat).add(w.pos);
}
