import { Canvas, useFrame } from "@react-three/fiber";
import { useMemo, useRef, type RefObject } from "react";
import * as THREE from "three";
import "./TwinScene.css";

/* The 3D view of the site, built from primitives and lighting only, so the
   scene runs anywhere and needs no external models. In the project this view
   is rendered by the testbed's virtual world platform and embedded in the
   portal; here it stands in for it. Each part is a small component, so a GLB
   model can replace it later without touching the rest. Positions are in
   metres; the road runs along x. */

type Props = {
  robotTarget: { x?: number; y?: number; z?: number } | null;
  robotSpeed: number;
  alarm: boolean;
  obstacle: boolean;
};

const C = {
  sky: "#dfe7ee",
  ground: "#b9b1a2",
  shoulder: "#a8a090",
  road: "#4e5861",
  lane: "#e9e4d3",
  rock: "#7c8574",
  rockTop: "#8e9a7c",
  concrete: "#9aa3a8",
  dark: "#1a2026",
  vest: "#ff8a1f",
  stripe: "#e8f3f7",
  helmet: "#ffd21f",
  skin: "#d9a57a",
  trousers: "#2d3f55",
  sensor: "#0f6a7a",
  robot: "#2b3440",
  robotLight: "#8aa0b4",
  zone: "#c8323e",
  cone: "#ff6a13",
};

function Ground() {
  return (
    <group>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.02, 0]} receiveShadow>
        <planeGeometry args={[120, 80]} />
        <meshStandardMaterial color={C.ground} roughness={1} />
      </mesh>
      {[-4.2, 4.2].map((z) => (
        <mesh key={z} rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.01, z]} receiveShadow>
          <planeGeometry args={[60, 2.4]} />
          <meshStandardMaterial color={C.shoulder} roughness={1} />
        </mesh>
      ))}
    </group>
  );
}

function Road() {
  const dashes = useMemo(() => Array.from({ length: 14 }, (_, i) => -26 + i * 4), []);
  return (
    <group>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, 0]} receiveShadow>
        <planeGeometry args={[60, 6]} />
        <meshStandardMaterial color={C.road} roughness={0.95} />
      </mesh>
      {dashes.map((x) => (
        <mesh key={x} rotation={[-Math.PI / 2, 0, 0]} position={[x, 0.005, 0]}>
          <planeGeometry args={[2, 0.14]} />
          <meshStandardMaterial color={C.lane} />
        </mesh>
      ))}
      {[-2.85, 2.85].map((z) => (
        <mesh key={z} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.005, z]}>
          <planeGeometry args={[60, 0.12]} />
          <meshStandardMaterial color={C.lane} />
        </mesh>
      ))}
    </group>
  );
}

function TunnelEntrance() {
  return (
    <group position={[12, 0, 0]}>
      {/* hillside: a low block with rounded rock masses on top, so the face
          above the portal reads as ground, not as a wall */}
      <mesh position={[9, 2.5, 0]} castShadow receiveShadow>
        <boxGeometry args={[18, 5, 26]} />
        <meshStandardMaterial color={C.rock} roughness={1} />
      </mesh>
      {([[4, 5.5, -6, 5.5], [8, 6, 2, 6.5], [13, 5.5, 9, 5], [12, 6.5, -8, 5.5], [3, 5, 7, 4.5]] as const).map(([x, y, z, r]) => (
        <mesh key={`${x}${z}`} position={[x, y, z]} castShadow receiveShadow>
          <dodecahedronGeometry args={[r, 1]} />
          <meshStandardMaterial color={C.rockTop} roughness={1} flatShading />
        </mesh>
      ))}
      {/* concrete portal face */}
      <mesh position={[-0.2, 3.2, 0]} castShadow receiveShadow>
        <boxGeometry args={[0.6, 6.4, 11]} />
        <meshStandardMaterial color={C.concrete} roughness={0.9} />
      </mesh>
      {/* arch ring */}
      <mesh position={[-0.55, 0.6, 0]} rotation={[0, 0, Math.PI / 2]} castShadow>
        <cylinderGeometry args={[3.8, 3.8, 0.5, 48, 1, false, 0, Math.PI]} />
        <meshStandardMaterial color="#b8c0c4" roughness={0.8} />
      </mesh>
      {/* opening: dark tube going in */}
      <mesh position={[4, 0.6, 0]} rotation={[0, 0, Math.PI / 2]}>
        <cylinderGeometry args={[3.2, 3.2, 10, 48, 1, true, 0, Math.PI]} />
        <meshStandardMaterial color={C.dark} side={THREE.BackSide} />
      </mesh>
      <mesh position={[-0.8, 2.1, 0]}>
        <boxGeometry args={[0.1, 3.2, 6.4]} />
        <meshBasicMaterial color="#0d1116" />
      </mesh>
      {/* tunnel lights */}
      {[1.5, 4, 6.5].map((x) => (
        <mesh key={x} position={[x, 3.6, 0]}>
          <boxGeometry args={[0.6, 0.08, 0.25]} />
          <meshStandardMaterial color="#fff2c4" emissive="#ffe08a" emissiveIntensity={1.5} />
        </mesh>
      ))}
    </group>
  );
}

function Person({ walking, phase = 0 }: { walking: boolean; phase?: number }) {
  // Limbs are groups pivoting at the hip or shoulder, with the mesh hanging
  // below the pivot: the swing keeps the feet on the ground and the thighs
  // inside the torso.
  const legL = useRef<THREE.Group>(null);
  const legR = useRef<THREE.Group>(null);
  const armL = useRef<THREE.Group>(null);
  const armR = useRef<THREE.Group>(null);
  const body = useRef<THREE.Group>(null);
  useFrame(({ clock }) => {
    const t = walking ? clock.elapsedTime * 5 + phase : 0;
    const s = Math.sin(t) * 0.45;
    if (legL.current) legL.current.rotation.x = s;
    if (legR.current) legR.current.rotation.x = -s;
    if (armL.current) armL.current.rotation.x = -s * 0.7;
    if (armR.current) armR.current.rotation.x = s * 0.7;
    if (body.current) body.current.position.y = walking ? Math.abs(Math.sin(t)) * 0.03 : 0;
  });
  const LEG = 0.76;
  const ARM = 0.5;
  return (
    <group ref={body}>
      {/* legs: pivot at the hip (y = LEG), foot at y = 0 */}
      {[[-0.11, legL], [0.11, legR]].map(([x, ref]) => (
        <group key={String(x)} ref={ref as RefObject<THREE.Group>} position={[x as number, LEG, 0]}>
          <mesh position={[0, -LEG / 2, 0]} castShadow>
            <cylinderGeometry args={[0.085, 0.075, LEG, 10]} />
            <meshStandardMaterial color={C.trousers} />
          </mesh>
          <mesh position={[0, -LEG + 0.04, 0.03]} castShadow>
            <boxGeometry args={[0.14, 0.08, 0.24]} />
            <meshStandardMaterial color="#1c1f22" />
          </mesh>
        </group>
      ))}
      {/* torso + vest, from the hip up */}
      <mesh position={[0, LEG + 0.28, 0]} castShadow>
        <boxGeometry args={[0.46, 0.56, 0.28]} />
        <meshStandardMaterial color={C.vest} />
      </mesh>
      <mesh position={[0, LEG + 0.31, 0]}>
        <boxGeometry args={[0.47, 0.07, 0.29]} />
        <meshStandardMaterial color={C.stripe} emissive={C.stripe} emissiveIntensity={0.25} />
      </mesh>
      {/* arms: pivot at the shoulder (top of the torso) */}
      {[[-0.3, armL], [0.3, armR]].map(([x, ref]) => (
        <group key={String(x)} ref={ref as RefObject<THREE.Group>} position={[x as number, LEG + 0.52, 0]}>
          <mesh position={[0, -ARM / 2, 0]} castShadow>
            <cylinderGeometry args={[0.06, 0.055, ARM, 8]} />
            <meshStandardMaterial color={C.vest} />
          </mesh>
        </group>
      ))}
      {/* head + helmet */}
      <mesh position={[0, LEG + 0.72, 0]} castShadow>
        <sphereGeometry args={[0.15, 14, 14]} />
        <meshStandardMaterial color={C.skin} />
      </mesh>
      <mesh position={[0, LEG + 0.77, 0]} castShadow>
        <sphereGeometry args={[0.18, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2]} />
        <meshStandardMaterial color={C.helmet} roughness={0.4} />
      </mesh>
      <mesh position={[0, LEG + 0.77, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[0.18, 0.24, 24]} />
        <meshStandardMaterial color={C.helmet} side={THREE.DoubleSide} roughness={0.4} />
      </mesh>
    </group>
  );
}

function Worker({ position, phase }: { position: [number, number, number]; phase: number }) {
  const ref = useRef<THREE.Group>(null);
  useFrame(({ clock }) => {
    if (!ref.current) return;
    const z = position[2] + Math.sin(clock.elapsedTime * 0.5 + phase) * 1.5;
    const dir = Math.cos(clock.elapsedTime * 0.5 + phase) > 0 ? 0 : Math.PI;
    ref.current.position.z = z;
    ref.current.rotation.y = dir;
  });
  return (
    <group ref={ref} position={position}>
      <Person walking phase={phase} />
    </group>
  );
}

function Intruder({ inside }: { inside: boolean }) {
  const ref = useRef<THREE.Group>(null);
  const movingRef = useRef(false);
  useFrame((_, delta) => {
    if (!ref.current) return;
    const targetX = inside ? 8.5 : 4.5;
    const dx = targetX - ref.current.position.x;
    movingRef.current = Math.abs(dx) > 0.05;
    ref.current.position.x += dx * Math.min(1, delta * 1.2);
    ref.current.rotation.y = dx >= 0 ? -Math.PI / 2 : Math.PI / 2;
  });
  return (
    <group ref={ref} position={[4.5, 0, 2]}>
      <Person walking={inside} phase={1.3} />
    </group>
  );
}

function Obstacle({ visible }: { visible: boolean }) {
  const ref = useRef<THREE.Group>(null);
  useFrame((_, delta) => {
    if (!ref.current) return;
    const target = visible ? 1 : 0;
    const k = ref.current.scale.x + (target - ref.current.scale.x) * Math.min(1, delta * 4);
    ref.current.scale.setScalar(k);
  });
  return (
    <group ref={ref} position={[10.5, 0, -1]} scale={0}>
      <mesh position={[0, 0.7, 0]} rotation={[0.3, 0.6, 0]} castShadow>
        <dodecahedronGeometry args={[0.9, 0]} />
        <meshStandardMaterial color="#555b60" flatShading roughness={1} />
      </mesh>
      <mesh position={[0.8, 0.3, 0.6]} rotation={[0.1, 0.2, 0.4]} castShadow>
        <dodecahedronGeometry args={[0.4, 0]} />
        <meshStandardMaterial color="#60666b" flatShading roughness={1} />
      </mesh>
    </group>
  );
}

function Sensor({ position }: { position: [number, number, number] }) {
  const ring = useRef<THREE.Mesh>(null);
  useFrame(({ clock }) => {
    if (!ring.current) return;
    const k = (clock.elapsedTime % 2) / 2;
    ring.current.scale.setScalar(0.4 + k * 1.6);
    (ring.current.material as THREE.MeshBasicMaterial).opacity = 0.5 * (1 - k);
  });
  return (
    <group position={position}>
      <mesh position={[0, 0.08, 0]} castShadow>
        <cylinderGeometry args={[0.22, 0.26, 0.16, 12]} />
        <meshStandardMaterial color="#6b7680" />
      </mesh>
      <mesh position={[0, 1.1, 0]} castShadow>
        <cylinderGeometry args={[0.04, 0.05, 2.1, 8]} />
        <meshStandardMaterial color="#9aa5ad" metalness={0.4} roughness={0.5} />
      </mesh>
      <mesh position={[0, 2.25, 0]} castShadow>
        <boxGeometry args={[0.3, 0.3, 0.3]} />
        <meshStandardMaterial color={C.sensor} emissive={C.sensor} emissiveIntensity={0.6} />
      </mesh>
      <mesh ref={ring} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.02, 0]}>
        <ringGeometry args={[0.9, 1, 32]} />
        <meshBasicMaterial color={C.sensor} transparent opacity={0.4} />
      </mesh>
    </group>
  );
}

function Cone({ position }: { position: [number, number, number] }) {
  return (
    <group position={position}>
      <mesh position={[0, 0.03, 0]} castShadow>
        <boxGeometry args={[0.5, 0.06, 0.5]} />
        <meshStandardMaterial color="#1c1f22" />
      </mesh>
      <mesh position={[0, 0.4, 0]} castShadow>
        <coneGeometry args={[0.2, 0.75, 16]} />
        <meshStandardMaterial color={C.cone} />
      </mesh>
      <mesh position={[0, 0.42, 0]}>
        <cylinderGeometry args={[0.145, 0.165, 0.1, 16]} />
        <meshStandardMaterial color="#f5f5f0" />
      </mesh>
    </group>
  );
}

function Barrier({ position, rotation = 0 }: { position: [number, number, number]; rotation?: number }) {
  return (
    <group position={position} rotation={[0, rotation, 0]}>
      {[-0.9, -0.3, 0.3, 0.9].map((x, i) => (
        <mesh key={x} position={[x, 0.55, 0]} castShadow>
          <boxGeometry args={[0.6, 0.3, 0.12]} />
          <meshStandardMaterial color={i % 2 ? "#f1f1ec" : "#d92b2b"} />
        </mesh>
      ))}
      {[-1.1, 1.1].map((x) => (
        <mesh key={x} position={[x, 0.3, 0]} castShadow>
          <boxGeometry args={[0.08, 0.6, 0.5]} />
          <meshStandardMaterial color="#8b9298" />
        </mesh>
      ))}
    </group>
  );
}

function RedZone({ position, size, active }: { position: [number, number, number]; size: [number, number]; active: boolean }) {
  const ref = useRef<THREE.MeshStandardMaterial>(null);
  useFrame(({ clock }) => {
    if (ref.current) ref.current.opacity = active ? 0.55 + Math.sin(clock.elapsedTime * 8) * 0.25 : 0.22;
  });
  return (
    <group position={position}>
      <mesh rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={size} />
        <meshStandardMaterial ref={ref} color={C.zone} transparent opacity={0.22} />
      </mesh>
      <lineSegments position={[0, 0.01, 0]}>
        <edgesGeometry args={[new THREE.PlaneGeometry(size[0], size[1]).rotateX(-Math.PI / 2)]} />
        <lineBasicMaterial color={C.zone} />
      </lineSegments>
    </group>
  );
}

function Leg({ x, z, phase, moving }: { x: number; z: number; phase: number; moving: boolean }) {
  const hip = useRef<THREE.Group>(null);
  const knee = useRef<THREE.Group>(null);
  useFrame(({ clock }) => {
    const t = moving ? clock.elapsedTime * 7 + phase : 0;
    if (hip.current) hip.current.rotation.z = Math.sin(t) * 0.45;
    if (knee.current) knee.current.rotation.z = -0.9 + (moving ? Math.max(0, Math.cos(t)) * 0.6 : 0);
  });
  return (
    <group ref={hip} position={[x, 0.62, z]}>
      <mesh position={[0, -0.18, 0]} rotation={[0, 0, 0.35]} castShadow>
        <boxGeometry args={[0.1, 0.4, 0.09]} />
        <meshStandardMaterial color={C.robot} metalness={0.3} roughness={0.6} />
      </mesh>
      <group ref={knee} position={[0.12, -0.36, 0]}>
        <mesh position={[0, -0.17, 0]} castShadow>
          <boxGeometry args={[0.07, 0.38, 0.07]} />
          <meshStandardMaterial color={C.robotLight} metalness={0.3} roughness={0.6} />
        </mesh>
        <mesh position={[0, -0.37, 0]}>
          <sphereGeometry args={[0.05, 8, 8]} />
          <meshStandardMaterial color="#111" />
        </mesh>
      </group>
    </group>
  );
}

function Robot({ target, speed }: { target: THREE.Vector3; speed: number }) {
  const ref = useRef<THREE.Group>(null);
  const moving = speed > 0;
  useFrame((_, delta) => {
    if (!ref.current) return;
    ref.current.position.lerp(target, Math.min(1, delta * 2));
  });
  return (
    <group ref={ref} position={[-12, 0, 0]}>
      <mesh position={[0, 0.72, 0]} castShadow>
        <boxGeometry args={[1.25, 0.28, 0.5]} />
        <meshStandardMaterial color={C.robot} metalness={0.4} roughness={0.5} />
      </mesh>
      <mesh position={[0, 0.72, 0]}>
        <boxGeometry args={[1.0, 0.3, 0.36]} />
        <meshStandardMaterial color={C.helmet} roughness={0.5} />
      </mesh>
      {/* front sensor head */}
      <mesh position={[0.72, 0.74, 0]} castShadow>
        <boxGeometry args={[0.22, 0.2, 0.3]} />
        <meshStandardMaterial color={C.robot} />
      </mesh>
      <mesh position={[0.84, 0.74, 0]}>
        <boxGeometry args={[0.03, 0.1, 0.2]} />
        <meshStandardMaterial color={C.sensor} emissive={C.sensor} emissiveIntensity={1.2} />
      </mesh>
      {/* lidar */}
      <mesh position={[0, 0.94, 0]} castShadow>
        <cylinderGeometry args={[0.1, 0.1, 0.14, 16]} />
        <meshStandardMaterial color="#111" />
      </mesh>
      <Leg x={-0.45} z={-0.22} phase={0} moving={moving} />
      <Leg x={0.45} z={0.22} phase={0} moving={moving} />
      <Leg x={-0.45} z={0.22} phase={Math.PI} moving={moving} />
      <Leg x={0.45} z={-0.22} phase={Math.PI} moving={moving} />
    </group>
  );
}

function Camera() {
  useFrame(({ camera, clock }) => {
    const k = Math.min(1, clock.elapsedTime / 40);
    camera.position.set(-7 + k * 5, 7.5 - k * 1.5, 15 - k * 3);
    camera.lookAt(3, 0.6, 0);
  });
  return null;
}

export function TwinScene({ robotTarget, robotSpeed, alarm, obstacle }: Props) {
  const target = new THREE.Vector3(robotTarget?.x ?? -12, robotTarget?.y ?? 0, robotTarget?.z ?? 0);
  return (
    <div className="scene3d" aria-label="Digital twin of the construction site">
      <div className="scene3d__badge">
        <span className="scene3d__live" /> Virtual world · Sofia Robotics Lab
      </div>
      <Canvas shadows camera={{ position: [-7, 7.5, 15], fov: 42 }} dpr={[1, 1.5]}>
        <color attach="background" args={[C.sky]} />
        <fog attach="fog" args={[C.sky, 28, 70]} />
        <hemisphereLight args={["#eaf2ff", "#8c8470", 0.7]} />
        <directionalLight position={[-12, 8, 14]} intensity={0.35} color="#dfe9f3" />
        <directionalLight
          position={[14, 18, 10]}
          intensity={1.6}
          color="#fff3df"
          castShadow
          shadow-mapSize={[2048, 2048]}
          shadow-camera-left={-30}
          shadow-camera-right={30}
          shadow-camera-top={30}
          shadow-camera-bottom={-30}
          shadow-bias={-0.0004}
        />
        <Camera />
        <Ground />
        <Road />
        <TunnelEntrance />
        <RedZone position={[9, 0.01, 0]} size={[5, 7]} active={alarm} />
        <RedZone position={[-2, 0.01, -5]} size={[6, 3]} active={false} />
        <Cone position={[6.4, 0, 3.6]} />
        <Cone position={[6.4, 0, -3.6]} />
        <Cone position={[-5.1, 0, -3.6]} />
        <Cone position={[1.1, 0, -3.6]} />
        <Barrier position={[-2, 0, -6.7]} />
        <Barrier position={[-2, 0, -3.4]} />
        <Worker position={[-4, 0, 4.5]} phase={0} />
        <Worker position={[2, 0, -4.5]} phase={2} />
        <Intruder inside={alarm} />
        <Obstacle visible={obstacle} />
        <Sensor position={[-8, 0, 3.8]} />
        <Sensor position={[0, 0, 3.8]} />
        <Sensor position={[8, 0, 3.8]} />
        <Sensor position={[0, 0, -3.8]} />
        <Robot target={target} speed={robotSpeed} />
      </Canvas>
    </div>
  );
}
