import type React from 'react';
import { Suspense, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { CameraControls, Environment, Lightformer } from '@react-three/drei';
import * as THREE from 'three';
import { PARTS, part } from '../data/parts';
import { PartModel } from './PartModels';
import { useThumbs } from '../ui/common';

const POSES: Record<string, [number, number, number]> = { case: [0.12, -0.5, 0], board: [-0.45, -0.35, 0], cpu: [-0.55, 0, 0.25], ram: [-0.15, 1.15, 1.35], m2: [-0.7, 0, 0.3], sata: [0.75, 0.5, 0], gpu: [-0.75, 0.35, 0.1], psu: [0.35, -0.5, 0], cooler: [-1.05, 0, 0.6], fan: [-0.1, -0.55, 0], fastener: [-0.9, 0, 0], paste: [-0.6, 0, 0], cable: [-0.7, 0.5, 0] };

function Light() {
  return <><hemisphereLight args={['#e8eef7', '#6a625a', 1.7]} /><directionalLight position={[-3, 5, 6]} intensity={3.6} color="#fff4e6" /><directionalLight position={[5, 1, 3]} intensity={1.8} color="#cfe0ff" />
    <Environment resolution={64} frames={1}><color attach="background" args={['#565c64']} /><Lightformer intensity={3} position={[0, 5, 3]} rotation={[Math.PI / 2.4, 0, 0]} scale={[8, 3, 1]} /><Lightformer intensity={2} position={[-6, 1, 3]} rotation={[0, Math.PI / 2, 0]} scale={[4, 3, 1]} /><Lightformer intensity={1.6} position={[4, 0, 7]} rotation={[0, Math.PI, 0]} scale={[5, 2, 1]} /></Environment></>;
}
/** Centres a model and scales it to unit size, whatever its real dimensions are. */
function Fit({ id, spin }: { id: string; spin?: boolean }) {
  const out = useRef<THREE.Group>(null), inner = useRef<THREE.Group>(null);
  useLayoutEffect(() => {
    const g = inner.current!, o = out.current!;
    g.position.set(0, 0, 0); o.scale.setScalar(1); o.updateMatrixWorld(true);
    const inv = o.matrixWorld.clone().invert();
    const box = new THREE.Box3().setFromObject(g, true).applyMatrix4(inv);
    const c = box.getCenter(new THREE.Vector3()), world = new THREE.Box3().setFromObject(g, true).getSize(new THREE.Vector3());
    g.position.copy(c).multiplyScalar(-1);
    o.scale.setScalar(2 / Math.max(world.x, world.y, 0.001));
  }, [id]);
  return <group ref={out} rotation={POSES[part(id).cat]}><group ref={inner}><PartModel id={id} spin={spin} /></group></group>;
}

function Shooter() {
  const [i, setI] = useState(0);
  const n = useRef(0);
  const { gl, scene, camera } = useThree();
  const add = useThumbs((s) => s.add);
  useEffect(() => { n.current = 0; }, [i]);
  useFrame(() => {
    if (i >= PARTS.length) return;
    gl.render(scene, camera);
    if (++n.current < 2) return;
    add(PARTS[i].id, gl.domElement.toDataURL('image/webp', 0.9));
    setI(i + 1);
  }, 1);
  return i < PARTS.length ? <Fit key={PARTS[i].id} id={PARTS[i].id} /> : null;
}
/** Renders every catalogue part once to a small picture, then removes itself and its WebGL context. */
export default function ThumbFactory() {
  const done = useThumbs((s) => Object.keys(s.map).length >= PARTS.length);
  if (done) return null;
  return <div aria-hidden style={{ position: 'fixed', left: -9999, top: 0, width: 256, height: 256 }}><Canvas dpr={1} gl={{ preserveDrawingBuffer: true, alpha: true, antialias: true }} camera={{ fov: 22, position: [0, 0, 6.2] }}><Light /><Suspense fallback={null}><Shooter /></Suspense></Canvas></div>;
}

export function Viewer({ id }: { id: string }) {
  return <Canvas dpr={[1, 2]} gl={{ antialias: true, alpha: true }} camera={{ fov: 24, position: [0, 0, 6.6] }} style={{ touchAction: 'none' }}><Light /><Turntable><Fit key={id} id={id} spin /></Turntable><CameraControls makeDefault minDistance={2.6} maxDistance={9} truckSpeed={0} /></Canvas>;
}
function Turntable({ children }: { children: React.ReactNode }) {
  const ref = useRef<THREE.Group>(null);
  const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  useFrame((s) => { if (ref.current && !still) ref.current.rotation.y = Math.sin(s.clock.elapsedTime * 0.35) * 0.7; });
  return <group ref={ref}>{children}</group>;
}
