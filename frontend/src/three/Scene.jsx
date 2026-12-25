import React, { Suspense, useRef } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { ContactShadows, Float, RoundedBox, Text3D } from '@react-three/drei';

/* A retro 3D risk meter for the home page: a clay gauge on a plinth whose needle
   sways with the pointer, with the NIRNAYA letters floating behind it.
   Colours follow the site: linen, espresso, terracotta, mustard. */

const ESPRESSO = '#312C29';
const TERRACOTTA = '#D9684C';
const RUST = '#B2553E';
const MUSTARD = '#E0A34A';
const SAGE = '#6E9A5B';
const CREAM = '#F5E9DF';
const FONT = '/fonts/helvetiker_bold.typeface.json';

const reduced = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

function Clay({ color, ...rest }) {
  return <meshPhysicalMaterial color={color} roughness={0.5} metalness={0} clearcoat={0.4} clearcoatRoughness={0.4} {...rest} />;
}
function Gloss({ color = ESPRESSO }) {
  return <meshPhysicalMaterial color={color} roughness={0.15} metalness={0.05} clearcoat={1} clearcoatRoughness={0.06} />;
}

/* One coloured stretch of the dial, from score t0 to t1 (0 = left end, 1 = right end). */
function Arc({ t0, t1, color }) {
  return (
    <mesh rotation={[0, 0, Math.PI * (1 - t1)]} castShadow>
      <torusGeometry args={[1.3, 0.16, 24, 96, Math.PI * (t1 - t0)]} />
      <Clay color={color} />
    </mesh>
  );
}

function Gauge() {
  const needle = useRef();
  const value = useRef(0.55);
  const { pointer } = useThree();
  useFrame((state, dt) => {
    const t = state.clock.elapsedTime;
    const target = Math.min(0.95, Math.max(0.05, 0.5 + (reduced ? 0 : Math.sin(t * 0.55) * 0.22) + pointer.x * 0.2));
    value.current += (target - value.current) * Math.min(1, dt * 2.5);
    if (needle.current) needle.current.rotation.z = Math.PI * (1 - value.current) - Math.PI / 2;
  });
  return (
    <group position={[0, -0.15, 0]}>
      {/* Low, medium and high, the same bands as the app */}
      <Arc t0={0} t1={0.2} color={SAGE} />
      <Arc t0={0.2} t1={0.4} color={MUSTARD} />
      <Arc t0={0.4} t1={1} color={TERRACOTTA} />
      {[0, 0.2, 0.4, 0.6, 0.8, 1].map((k) => {
        const a = Math.PI * (1 - k);
        return (
          <mesh key={k} position={[Math.cos(a) * 0.98, Math.sin(a) * 0.98, 0]} rotation={[0, 0, a]}>
            <boxGeometry args={[0.16, 0.035, 0.04]} />
            <meshStandardMaterial color={ESPRESSO} />
          </mesh>
        );
      })}
      <group ref={needle}>
        <mesh position={[0, 0.55, 0.08]} castShadow>
          <boxGeometry args={[0.07, 1.1, 0.06]} />
          <Gloss />
        </mesh>
      </group>
      <mesh position={[0, 0, 0.08]} castShadow>
        <sphereGeometry args={[0.16, 32, 32]} />
        <Gloss color={RUST} />
      </mesh>
      {/* Plinth */}
      <RoundedBox args={[3.3, 0.9, 1.0]} radius={0.12} smoothness={5} position={[0, -0.6, -0.05]} castShadow receiveShadow>
        <Clay color={CREAM} />
      </RoundedBox>
      <Text3D font={FONT} size={0.2} height={0.04} position={[-0.5, -0.72, 0.46]} curveSegments={6}>
        RISK
        <meshStandardMaterial color={ESPRESSO} />
      </Text3D>
    </group>
  );
}

function Letter({ char, position, rotation, size = 1, speed = 1, color = ESPRESSO }) {
  return (
    <Float speed={reduced ? 0 : speed} rotationIntensity={reduced ? 0 : 0.3} floatIntensity={reduced ? 0 : 0.5}>
      <Text3D font={FONT} size={size} height={size * 0.3} bevelEnabled bevelSize={size * 0.03} bevelThickness={size * 0.04} bevelSegments={5} curveSegments={8}
        position={position} rotation={rotation} castShadow>
        {char}
        <Clay color={color} />
      </Text3D>
    </Float>
  );
}

function Props() {
  const ring = useRef();
  useFrame((s) => { if (ring.current && !reduced) ring.current.rotation.y = s.clock.elapsedTime * 0.5; });
  return (
    <>
      <Float speed={reduced ? 0 : 1.3} floatIntensity={reduced ? 0 : 0.5}>
        <mesh position={[-2.6, -0.55, 0.6]} castShadow>
          <sphereGeometry args={[0.5, 48, 48]} />
          <Clay color={MUSTARD} />
        </mesh>
      </Float>
      <Float speed={reduced ? 0 : 1.6} rotationIntensity={reduced ? 0 : 0.6}>
        <RoundedBox args={[0.55, 0.55, 0.55]} radius={0.08} smoothness={4} position={[2.7, 1.5, -0.4]} rotation={[0.4, 0.6, 0]} castShadow>
          <Gloss />
        </RoundedBox>
      </Float>
      <group ref={ring} position={[-2.4, 1.9, -0.8]} rotation={[0.3, 0, 0.5]}>
        <mesh><torusGeometry args={[0.26, 0.075, 18, 40]} /><Gloss color={RUST} /></mesh>
      </group>
      <Float speed={reduced ? 0 : 2}>
        <mesh position={[2.5, -0.7, 0.8]}>
          <sphereGeometry args={[0.22, 32, 32]} />
          <Clay color={TERRACOTTA} />
        </mesh>
      </Float>
    </>
  );
}

/* A small camera drift with the pointer, for depth. */
function Rig() {
  const { camera, pointer } = useThree();
  useFrame((_, dt) => {
    const k = Math.min(1, dt * 2);
    camera.position.x += (pointer.x * 0.6 - camera.position.x) * k;
    camera.position.y += (1.1 + pointer.y * 0.35 - camera.position.y) * k;
    camera.lookAt(0, 0.3, 0);
  });
  return null;
}

export default function Scene() {
  return (
    <Canvas shadows dpr={[1, 1.75]} camera={{ position: [0, 1.1, 8.4], fov: 36 }} gl={{ antialias: true, powerPreference: 'high-performance' }} aria-hidden="true">
      <color attach="background" args={['#F6EDE5']} />
      <fog attach="fog" args={['#F6EDE5', 10, 20]} />
      <hemisphereLight args={['#FFF6EC', '#E8D9CE', 1.0]} />
      <directionalLight position={[-4, 6, 6]} intensity={2.0} castShadow shadow-mapSize={[1024, 1024]} />
      <directionalLight position={[5, 2, -3]} intensity={0.8} color="#FFD8B0" />
      <Suspense fallback={null}>
        <Gauge />
        <Letter char="N" position={[-3.6, 1.0, -3]} rotation={[0.1, 0.5, -0.2]} size={1.2} speed={1.1} />
        <Letter char="I" position={[-2.3, 2.2, -3.6]} rotation={[0, 0.3, 0.25]} size={0.9} speed={1.4} color={TERRACOTTA} />
        <Letter char="R" position={[-1.4, 2.3, -4.2]} rotation={[0, 0.2, -0.1]} size={0.9} speed={0.9} />
        <Letter char="N" position={[0.4, 2.4, -4.4]} rotation={[0.2, -0.2, 0.1]} size={0.95} speed={1.2} color={RUST} />
        <Letter char="A" position={[1.6, 1.9, -3.6]} rotation={[0, -0.4, 0.2]} size={1.0} speed={1.0} />
        <Letter char="Y" position={[2.7, 0.6, -3.2]} rotation={[0.1, -0.5, -0.2]} size={1.0} speed={1.5} color={TERRACOTTA} />
        <Letter char="A" position={[3.4, -0.6, -3.8]} rotation={[0, -0.5, -0.1]} size={0.9} speed={1.3} />
        <Props />
      </Suspense>
      <ContactShadows position={[0, -1.12, 0]} opacity={0.4} scale={10} blur={2.4} far={3} color={ESPRESSO} />
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -1.13, 0]} receiveShadow>
        <planeGeometry args={[40, 40]} />
        <meshStandardMaterial color="#EFE3D8" />
      </mesh>
      <Rig />
    </Canvas>
  );
}
