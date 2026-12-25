import React, { Suspense, useMemo, useRef } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { ContactShadows, Float, Grid, RoundedBox, Text3D } from '@react-three/drei';
import * as THREE from 'three';

const LILAC = '#C4B2F8';
const BONE = '#F3EEE4';
const INK = '#0E0B16';
const MINT = '#9FE3C9';
const FONT = '/fonts/helvetiker_bold.typeface.json';

const reduced = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

/* Soft clay material: matte with a gentle clear coat, like the Kora mascot. */
function Clay({ color = LILAC, ...rest }) {
  return <meshPhysicalMaterial color={color} roughness={0.42} metalness={0} clearcoat={0.6} clearcoatRoughness={0.35} sheen={0.6} sheenColor="#ffffff" {...rest} />;
}
function Gloss({ color = INK }) {
  return <meshPhysicalMaterial color={color} roughness={0.12} metalness={0.1} clearcoat={1} clearcoatRoughness={0.05} />;
}

/* Bell-shaped body made by spinning a curve (a lathe). */
function useBodyGeometry() {
  return useMemo(() => {
    const pts = [];
    for (let i = 0; i <= 40; i++) {
      const t = i / 40; // 0 = top, 1 = bottom
      const y = 1.15 - t * 2.0;
      const r = Math.sin(Math.min(1, t * 1.25) * Math.PI / 2) ** 0.55 * 1.18 * (t > 0.92 ? 1 - (t - 0.92) * 2.2 : 1);
      pts.push(new THREE.Vector2(Math.max(0.0001, r), y));
    }
    pts.push(new THREE.Vector2(0.0001, -0.86));
    const g = new THREE.LatheGeometry(pts, 96);
    g.computeVertexNormals();
    return g;
  }, []);
}

function Eye({ x, look, blink }) {
  const ref = useRef();
  useFrame(() => {
    if (!ref.current) return;
    ref.current.position.x = x + look.current.x * 0.07;
    ref.current.position.y = 0.28 + look.current.y * 0.05;
    ref.current.scale.y = blink.current;
  });
  return (
    <group ref={ref} position={[x, 0.28, 1.02]}>
      <mesh scale={[0.15, 0.2, 0.08]}>
        <sphereGeometry args={[1, 32, 32]} />
        <Gloss />
      </mesh>
      <mesh position={[0.045, 0.07, 0.07]} scale={0.035}>
        <sphereGeometry args={[1, 16, 16]} />
        <meshBasicMaterial color="#ffffff" />
      </mesh>
    </group>
  );
}

function Mascot({ side }) {
  const group = useRef();
  const look = useRef({ x: 0, y: 0 });
  const blink = useRef(1);
  const body = useBodyGeometry();
  const { pointer } = useThree();
  useFrame((state, dt) => {
    const t = state.clock.elapsedTime;
    look.current.x += (pointer.x * 1.6 - look.current.x) * Math.min(1, dt * 6);
    look.current.y += (pointer.y * 1.2 - look.current.y) * Math.min(1, dt * 6);
    const cycle = t % 4.2;
    blink.current = cycle > 4.05 ? 0.12 : 1;
    if (!group.current) return;
    const targetX = side.current * 1.7;
    group.current.position.x += (targetX - group.current.position.x) * Math.min(1, dt * 2.2);
    group.current.position.y = reduced ? 0 : Math.sin(t * 1.4) * 0.06;
    group.current.rotation.y += ((pointer.x * 0.35 - side.current * 0.25) - group.current.rotation.y) * Math.min(1, dt * 3);
    group.current.rotation.x += ((-pointer.y * 0.12) - group.current.rotation.x) * Math.min(1, dt * 3);
  });
  return (
    <group ref={group}>
      <mesh geometry={body} castShadow>
        <Clay />
      </mesh>
      {/* ears */}
      {[-1, 1].map((s) => (
        <mesh key={s} position={[s * 0.42, 1.28, -0.05]} rotation={[0, 0, s * -0.32]} castShadow>
          <capsuleGeometry args={[0.17, 0.62, 12, 24]} />
          <Clay />
        </mesh>
      ))}
      <Eye x={-0.34} look={look} blink={blink} />
      <Eye x={0.34} look={look} blink={blink} />
      {/* feet */}
      {[-1, 1].map((s) => (
        <mesh key={s} position={[s * 0.42, -0.98, 0.32]} rotation={[Math.PI / 2, 0, 0]} castShadow>
          <capsuleGeometry args={[0.17, 0.26, 10, 20]} />
          <Clay />
        </mesh>
      ))}
      {/* HR badge on a lanyard */}
      <group position={[0, -0.32, 1.12]} rotation={[-0.12, 0, 0]}>
        <RoundedBox args={[0.5, 0.36, 0.04]} radius={0.04} smoothness={4}>
          <meshStandardMaterial color={BONE} roughness={0.6} />
        </RoundedBox>
        <mesh position={[-0.13, 0.02, 0.025]}>
          <boxGeometry args={[0.13, 0.13, 0.01]} />
          <meshStandardMaterial color={MINT} roughness={0.5} />
        </mesh>
        {[0.06, -0.04].map((y, i) => (
          <mesh key={y} position={[0.09, y, 0.025]}>
            <boxGeometry args={[i ? 0.12 : 0.17, 0.025, 0.01]} />
            <meshStandardMaterial color={INK} />
          </mesh>
        ))}
        {[-1, 1].map((s) => (
          <mesh key={s} position={[s * 0.16, 0.36, -0.06]} rotation={[0.15, 0, s * 0.42]}>
            <cylinderGeometry args={[0.012, 0.012, 0.46, 8]} />
            <meshStandardMaterial color={INK} />
          </mesh>
        ))}
      </group>
    </group>
  );
}

function Letter({ char, position, rotation, size = 1, speed = 1 }) {
  return (
    <Float speed={reduced ? 0 : speed} rotationIntensity={reduced ? 0 : 0.35} floatIntensity={reduced ? 0 : 0.6}>
      <Text3D font={FONT} size={size} height={size * 0.32} bevelEnabled bevelSize={size * 0.035} bevelThickness={size * 0.05} bevelSegments={6} curveSegments={10}
        position={position} rotation={rotation} castShadow>
        {char}
        <meshPhysicalMaterial color={BONE} roughness={0.5} clearcoat={0.3} />
      </Text3D>
    </Float>
  );
}

function Props() {
  const chain = useRef();
  useFrame((s) => {
    if (chain.current && !reduced) chain.current.rotation.y = s.clock.elapsedTime * 0.4;
  });
  return (
    <>
      <Float speed={reduced ? 0 : 1.2} floatIntensity={reduced ? 0 : 0.5}>
        <mesh position={[-4.3, -0.9, -0.6]} castShadow>
          <sphereGeometry args={[1.05, 64, 64]} />
          <Clay color={MINT} />
        </mesh>
      </Float>
      <Float speed={reduced ? 0 : 1.6} rotationIntensity={reduced ? 0 : 0.6}>
        <RoundedBox args={[0.9, 0.9, 0.9]} radius={0.12} smoothness={5} position={[4.2, -0.3, -0.4]} rotation={[0.4, 0.6, 0]} castShadow>
          <Gloss />
        </RoundedBox>
      </Float>
      <group ref={chain} position={[3.6, 2.1, -1.2]} rotation={[0.3, 0, 0.6]}>
        <mesh>
          <torusGeometry args={[0.32, 0.09, 20, 48]} />
          <Gloss />
        </mesh>
        <mesh position={[0.36, 0, 0]} rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[0.32, 0.09, 20, 48]} />
          <Gloss />
        </mesh>
      </group>
      <Float speed={reduced ? 0 : 2}>
        <mesh position={[-2.6, 2.4, -2]}>
          <sphereGeometry args={[0.28, 32, 32]} />
          <Clay color="#8F78E6" />
        </mesh>
      </Float>
    </>
  );
}

function Rig({ progress }) {
  const { camera } = useThree();
  useFrame((_, dt) => {
    const p = progress.current;
    const tx = Math.sin(p * Math.PI * 2) * 0.6;
    const ty = 0.9 - p * 0.5;
    const tz = 9.2 - Math.sin(p * Math.PI) * 1.2;
    camera.position.x += (tx - camera.position.x) * Math.min(1, dt * 2);
    camera.position.y += (ty - camera.position.y) * Math.min(1, dt * 2);
    camera.position.z += (tz - camera.position.z) * Math.min(1, dt * 2);
    camera.lookAt(0, 0.1, 0);
  });
  return null;
}

export default function Scene({ progress, side }) {
  return (
    <Canvas shadows dpr={[1, 1.75]} camera={{ position: [0, 0.9, 9.2], fov: 34 }} gl={{ antialias: true, powerPreference: 'high-performance' }}
      aria-hidden="true">
      <color attach="background" args={['#1A1230']} />
      <fog attach="fog" args={['#1A1230', 11, 24]} />
      <hemisphereLight args={['#E7DEFF', '#1A1230', 0.9]} />
      <directionalLight position={[-4, 6, 6]} intensity={2.2} castShadow shadow-mapSize={[1024, 1024]} />
      <directionalLight position={[5, 2, -4]} intensity={1.2} color="#9FE3C9" />
      <pointLight position={[0, 1.5, 4]} intensity={8} distance={10} color="#ffffff" />
      <Suspense fallback={null}>
        <Mascot side={side} />
        <Letter char="N" position={[-4.9, 0.9, -2.6]} rotation={[0.1, 0.5, -0.2]} size={1.7} speed={1.1} />
        <Letter char="I" position={[-3.0, 1.9, -3.4]} rotation={[0, 0.3, 0.25]} size={1.3} speed={1.4} />
        <Letter char="R" position={[-2.3, -1.4, -3.8]} rotation={[0, 0.2, -0.1]} size={1.2} speed={0.9} />
        <Letter char="N" position={[2.0, 1.6, -3.2]} rotation={[0.2, -0.4, 0.15]} size={1.35} speed={1.2} />
        <Letter char="A" position={[3.6, 0.6, -2.2]} rotation={[0, -0.6, 0.35]} size={1.6} speed={1.0} />
        <Letter char="Y" position={[1.6, -1.5, -3.6]} rotation={[0.1, -0.3, -0.2]} size={1.1} speed={1.5} />
        <Letter char="A" position={[5.6, -1.0, -4.0]} rotation={[0, -0.5, -0.2]} size={1.2} speed={1.3} />
        <Props />
      </Suspense>
      <ContactShadows position={[0, -1.12, 0]} opacity={0.55} scale={9} blur={2.6} far={3} color="#0E0B16" />
      <Grid position={[0, -1.13, 0]} args={[40, 40]} infiniteGrid cellSize={0.7} cellThickness={0.7} cellColor="#5B47A6"
        sectionSize={3.5} sectionThickness={1.1} sectionColor="#B9A5F5" fadeDistance={22} fadeStrength={1.6} />
      <Rig progress={progress} />
    </Canvas>
  );
}
