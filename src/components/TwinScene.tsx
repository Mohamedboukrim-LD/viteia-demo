import { Canvas, useFrame } from "@react-three/fiber";
import { createContext, useContext, useEffect, useMemo, useRef, type RefObject } from "react";
import * as THREE from "three";
import { INTRUDER, SENSORS, WORKERS } from "../data/site";
import { useDemoStore } from "../store/demoStore";
import "./TwinScene.css";

/* The 3D view of the site, built from primitives and lighting only, so the
   scene runs anywhere and needs no external models. In the project this view
   is rendered by the testbed's virtual world platform and embedded in the
   portal; here it stands in for it (scene 3 labels it "Virtual world"). Each part is a small component, so a GLB
   model can replace it later without touching the rest. Positions are in
   metres; the road runs along x. */

type Props = {
  robotTarget: { x?: number; y?: number; z?: number } | null;
  robotSpeed: number;
  alarm: boolean;
  obstacle: boolean;
  /** Where the injected obstacle lands, in the scenario frame (the API payload). */
  obstacleAt: { x: number; y: number; z: number };
};

/* Two palettes from the Figma, direction C "Open Lab": light and dark are
   the same tokens in two modes, and the view follows the theme chosen in the
   portal (dark by default). The robot is cobalt (the one colour that acts),
   work zones are cobalt outlines that turn warning amber when a person walks
   in, sensors are Forest Ink posts, the ground is warm paper on a fine grid. */
const LIGHT = {
  sky: "#f4f1ea",
  ground: "#ebe6db",
  shoulder: "#e2dccf",
  road: "#d3cbb9",
  lane: "#fbfaf6",
  grid: "#e2dcd0",
  gridMajor: "#d8d1c2",
  rock: "#dcd5c6",
  rockTop: "#b9c6b8",
  concrete: "#e6e0d4",
  archBand: "#d2cab9",
  dark: "#14302a",
  tunnelGlow: 12,
  vest: "#ff8a1f",
  stripe: "#fbfaf6",
  helmet: "#ffd21f",
  skin: "#d9a57a",
  trousers: "#2c3d36",
  boots: "#14302a",
  sensor: "#14302a",
  sensorGlow: 0,
  post: "#14302a",
  pole: "#4e5e57",
  robot: "#2b44ff",
  robotLight: "#2236d6",
  robotAccent: "#fbfaf6",
  zone: "#2b44ff",
  zoneAlert: "#a35a00",
  cone: "#ff6a13",
  coneBase: "#14302a",
  coneStripe: "#fbfaf6",
  barrier: ["#c23b22", "#fbfaf6"],
  barrierLeg: "#6b7871",
  obstacle: "#8f9a91",
  obstacleTop: "#a6b0a7",
  hemi: ["#ffffff", "#d8d0bf", 1.1] as [string, string, number],
  fill: { color: "#ffffff", intensity: 0.45 },
  key: { color: "#fff6e6", intensity: 1.8 },
};

type Palette = typeof LIGHT;

const DARK: Palette = {
  sky: "#101311",
  ground: "#1a1f1b",
  shoulder: "#1e2420",
  road: "#262c27",
  lane: "#5b645d",
  grid: "#222823",
  gridMajor: "#2c332e",
  rock: "#2a312b",
  rockTop: "#33402f",
  concrete: "#3a423c",
  archBand: "#46504a",
  dark: "#0a0c0a",
  tunnelGlow: 30,
  vest: "#ff8a1f",
  stripe: "#edeae2",
  helmet: "#ffd21f",
  skin: "#d9a57a",
  trousers: "#2c332e",
  boots: "#0f1210",
  sensor: "#edeae2",
  sensorGlow: 0.2,
  post: "#46504a",
  pole: "#8a918a",
  robot: "#5b70ff",
  robotLight: "#4457e0",
  robotAccent: "#edeae2",
  zone: "#5b70ff",
  zoneAlert: "#e4a04a",
  cone: "#ff8a1f",
  coneBase: "#222823",
  coneStripe: "#edeae2",
  barrier: ["#ee6b52", "#edeae2"],
  barrierLeg: "#46504a",
  obstacle: "#46504a",
  obstacleTop: "#566058",
  hemi: ["#8090a8", "#1a1f1b", 1.4],
  fill: { color: "#9aa8c0", intensity: 0.7 },
  key: { color: "#e8e4dc", intensity: 1.7 },
};

/* Light or dark, from the system setting; updates live when it changes. */
const PaletteContext = createContext<Palette>(LIGHT);
const usePalette = () => useContext(PaletteContext);

function Ground() {
  const C = usePalette();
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
  const C = usePalette();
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
  const C = usePalette();
  // The hill and the concrete face are built in pieces around a 6.4 m wide,
  // 3.8 m high opening, so the tube and its lights are really visible.
  const R = 3.2; // tube radius; its centre is at y = 0.6, so the crown is at 3.8
  return (
    <group position={[12, 0, 0]}>
      {/* hillside around the opening: left, right and above */}
      {([[9, 2.5, 8.2, 18, 5, 9.6], [9, 2.5, -8.2, 18, 5, 9.6], [9, 4.4, 0, 18, 1.2, 6.8]] as const).map(([x, y, z, w, h, d]) => (
        <mesh key={`${y}${z}`} position={[x, y, z]} castShadow receiveShadow>
          <boxGeometry args={[w, h, d]} />
          <meshStandardMaterial color={C.rock} roughness={1} />
        </mesh>
      ))}
      {([[4, 5.5, -7.5, 5], [11, 6, 2, 6.5], [13, 5.5, 9, 5], [12, 6.5, -8, 5.5], [3, 5, 7, 4.5]] as const).map(([x, y, z, r]) => (
        <mesh key={`${x}${z}`} position={[x, y, z]} castShadow receiveShadow>
          <dodecahedronGeometry args={[r, 1]} />
          <meshStandardMaterial color={C.rockTop} roughness={1} flatShading />
        </mesh>
      ))}
      {/* concrete portal face: two pillars and a lintel around the opening */}
      {([[3.2, 4.35, 6.4, 2.3], [3.2, -4.35, 6.4, 2.3], [5.1, 0, 2.6, 6.4]] as const).map(([y, z, h, d]) => (
        <mesh key={`${y}${z}`} position={[-0.2, y, z]} castShadow receiveShadow>
          <boxGeometry args={[0.6, h, d]} />
          <meshStandardMaterial color={C.concrete} roughness={0.9} />
        </mesh>
      ))}
      {/* arch band: fills the corners between the round opening and the square gap */}
      <mesh position={[-0.52, 0.6, 0]} rotation={[0, -Math.PI / 2, 0]}>
        <ringGeometry args={[R, 4.6, 48, 1, 0, Math.PI]} />
        <meshStandardMaterial color={C.archBand} roughness={0.8} side={THREE.DoubleSide} />
      </mesh>
      {/* tube: the inside of the tunnel, as long as the camera can see, closed
          at the far end; the rock masses above stay clear of it */}
      <mesh position={[2.5, 0.6, 0]} rotation={[0, 0, Math.PI / 2]}>
        <cylinderGeometry args={[R, R, 6, 48, 1, true, 0, Math.PI]} />
        <meshStandardMaterial color={C.dark} side={THREE.BackSide} />
      </mesh>
      <mesh position={[5.4, 0.6, 0]} rotation={[0, -Math.PI / 2, 0]}>
        <circleGeometry args={[R, 48, 0, Math.PI]} />
        <meshBasicMaterial color={C.dark} side={THREE.DoubleSide} />
      </mesh>
      {/* the lights throw a warm pool at the mouth, so the portal reads at night */}
      <pointLight position={[1.5, 3.2, 0]} intensity={C.tunnelGlow} distance={16} decay={2} color="#ffd98a" />
      {/* tunnel lights, under the crown */}
      {[1.2, 2.8, 4.4].map((x) => (
        <mesh key={x} position={[x, 3.5, 0]}>
          <boxGeometry args={[0.6, 0.08, 0.25]} />
          <meshStandardMaterial color="#fff2c4" emissive="#ffe08a" emissiveIntensity={1.5} />
        </mesh>
      ))}
    </group>
  );
}

function Person({ walking, phase = 0 }: { walking: boolean | RefObject<boolean>; phase?: number }) {
  const C = usePalette();
  // Limbs are groups pivoting at the hip or shoulder, with the mesh hanging
  // below the pivot: the swing keeps the feet on the ground and the thighs
  // inside the torso.
  const legL = useRef<THREE.Group>(null);
  const legR = useRef<THREE.Group>(null);
  const armL = useRef<THREE.Group>(null);
  const armR = useRef<THREE.Group>(null);
  const body = useRef<THREE.Group>(null);
  useFrame(({ clock }) => {
    const on = typeof walking === "boolean" ? walking : walking.current;
    const t = on ? clock.elapsedTime * 5 + phase : 0;
    const s = Math.sin(t) * 0.45;
    if (legL.current) legL.current.rotation.x = s;
    if (legR.current) legR.current.rotation.x = -s;
    if (armL.current) armL.current.rotation.x = -s * 0.7;
    if (armR.current) armR.current.rotation.x = s * 0.7;
    if (body.current) body.current.position.y = on ? Math.abs(Math.sin(t)) * 0.03 : 0;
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
            <meshStandardMaterial color={C.boots} />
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

/* Walks into the red zone when the alarm starts and back out when it clears.
   The legs move only while the body moves, and it faces where it goes
   (Person faces +z; rotation.y = +pi/2 turns +z to +x). */
function Intruder({ inside }: { inside: boolean }) {
  const ref = useRef<THREE.Group>(null);
  const moving = useRef(false);
  useFrame((_, delta) => {
    if (!ref.current) return;
    const targetX = inside ? INTRUDER.insideX : INTRUDER.outsideX;
    const dx = targetX - ref.current.position.x;
    moving.current = Math.abs(dx) > 0.05;
    if (!moving.current) return; // keep the last heading while standing
    ref.current.position.x += dx * Math.min(1, delta * 1.2);
    ref.current.rotation.y = dx > 0 ? Math.PI / 2 : -Math.PI / 2;
  });
  return (
    <group ref={ref} position={[INTRUDER.outsideX, 0, INTRUDER.z]} rotation={[0, Math.PI / 2, 0]}>
      <Person walking={moving} phase={1.3} />
    </group>
  );
}

function Obstacle({ visible, at }: { visible: boolean; at: { x: number; y: number; z: number } }) {
  const C = usePalette();
  const ref = useRef<THREE.Group>(null);
  useFrame((_, delta) => {
    if (!ref.current) return;
    const target = visible ? 1 : 0;
    const k = ref.current.scale.x + (target - ref.current.scale.x) * Math.min(1, delta * 4);
    ref.current.scale.setScalar(k);
  });
  return (
    <group ref={ref} position={[at.x, at.y, at.z]} scale={0}>
      <mesh position={[0, 0.7, 0]} rotation={[0.3, 0.6, 0]} castShadow>
        <dodecahedronGeometry args={[0.9, 0]} />
        <meshStandardMaterial color={C.obstacle} flatShading roughness={1} />
      </mesh>
      <mesh position={[0.8, 0.3, 0.6]} rotation={[0.1, 0.2, 0.4]} castShadow>
        <dodecahedronGeometry args={[0.4, 0]} />
        <meshStandardMaterial color={C.obstacleTop} flatShading roughness={1} />
      </mesh>
    </group>
  );
}

function Sensor({ position }: { position: [number, number, number] }) {
  const C = usePalette();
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
        <meshStandardMaterial color={C.post} />
      </mesh>
      <mesh position={[0, 1.1, 0]} castShadow>
        <cylinderGeometry args={[0.04, 0.05, 2.1, 8]} />
        <meshStandardMaterial color={C.pole} metalness={0.4} roughness={0.5} />
      </mesh>
      <mesh position={[0, 2.25, 0]} castShadow>
        <boxGeometry args={[0.3, 0.3, 0.3]} />
        <meshStandardMaterial color={C.sensor} emissive={C.sensor} emissiveIntensity={C.sensorGlow} />
      </mesh>
      <mesh ref={ring} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.02, 0]}>
        <ringGeometry args={[0.9, 1, 32]} />
        <meshBasicMaterial color={C.sensor} transparent opacity={0.4} />
      </mesh>
    </group>
  );
}

function Cone({ position }: { position: [number, number, number] }) {
  const C = usePalette();
  return (
    <group position={position}>
      <mesh position={[0, 0.03, 0]} castShadow>
        <boxGeometry args={[0.5, 0.06, 0.5]} />
        <meshStandardMaterial color={C.coneBase} />
      </mesh>
      <mesh position={[0, 0.4, 0]} castShadow>
        <coneGeometry args={[0.2, 0.75, 16]} />
        <meshStandardMaterial color={C.cone} />
      </mesh>
      <mesh position={[0, 0.42, 0]}>
        <cylinderGeometry args={[0.145, 0.165, 0.1, 16]} />
        <meshStandardMaterial color={C.coneStripe} />
      </mesh>
    </group>
  );
}

function Barrier({ position, rotation = 0 }: { position: [number, number, number]; rotation?: number }) {
  const C = usePalette();
  return (
    <group position={position} rotation={[0, rotation, 0]}>
      {[-0.9, -0.3, 0.3, 0.9].map((x, i) => (
        <mesh key={x} position={[x, 0.55, 0]} castShadow>
          <boxGeometry args={[0.6, 0.3, 0.12]} />
          <meshStandardMaterial color={C.barrier[i % 2]} />
        </mesh>
      ))}
      {[-1.1, 1.1].map((x) => (
        <mesh key={x} position={[x, 0.3, 0]} castShadow>
          <boxGeometry args={[0.08, 0.6, 0.5]} />
          <meshStandardMaterial color={C.barrierLeg} />
        </mesh>
      ))}
    </group>
  );
}

function RedZone({ position, size, active }: { position: [number, number, number]; size: [number, number]; active: boolean }) {
  const C = usePalette();
  const ref = useRef<THREE.MeshStandardMaterial>(null);
  const [w, d] = size;
  // Built once per size: Twin re-renders this view on every replay tick.
  // The edges come from a JSX child, so R3F owns and disposes them.
  const plane = useMemo(() => new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2), [w, d]);
  useEffect(() => () => plane.dispose(), [plane]);
  useFrame(({ clock }) => {
    if (ref.current) ref.current.opacity = active ? 0.4 + Math.sin(clock.elapsedTime * 8) * 0.2 : 0.12;
  });
  return (
    <group position={position}>
      <mesh rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={size} />
        <meshStandardMaterial ref={ref} color={active ? C.zoneAlert : C.zone} transparent opacity={0.12} />
      </mesh>
      <lineSegments position={[0, 0.01, 0]}>
        <edgesGeometry args={[plane]} />
        <lineBasicMaterial color={active ? C.zoneAlert : C.zone} />
      </lineSegments>
    </group>
  );
}

function Leg({ x, z, phase, moving }: { x: number; z: number; phase: number; moving: boolean }) {
  const C = usePalette();
  const hip = useRef<THREE.Group>(null);
  const knee = useRef<THREE.Group>(null);
  useFrame(({ clock }) => {
    const t = moving ? clock.elapsedTime * 7 + phase : 0;
    if (hip.current) hip.current.rotation.z = Math.sin(t) * 0.45;
    // The knee bends further during the swing, so the foot lifts instead of sinking into the ground.
    if (knee.current) knee.current.rotation.z = -0.9 - (moving ? Math.max(0, Math.cos(t)) * 0.6 : 0);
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
  const C = usePalette();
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
        <meshStandardMaterial color={C.robotAccent} emissive={C.robotAccent} emissiveIntensity={0.35} roughness={0.5} />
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

export function TwinScene({ robotTarget, robotSpeed, alarm, obstacle, obstacleAt }: Props) {
  const C = useDemoStore((s) => s.theme) === "light" ? LIGHT : DARK;
  const target = new THREE.Vector3(robotTarget?.x ?? -12, robotTarget?.y ?? 0, robotTarget?.z ?? 0);
  return (
    <div className="scene3d" aria-label="Digital twin of the construction site">
      <Canvas shadows camera={{ position: [-7, 7.5, 15], fov: 42 }} dpr={[1, 1.5]}>
        <color attach="background" args={[C.sky]} />
        <fog attach="fog" args={[C.sky, 28, 70]} />
        <hemisphereLight args={C.hemi} />
        <directionalLight position={[-12, 8, 14]} intensity={C.fill.intensity} color={C.fill.color} />
        <directionalLight
          position={[14, 18, 10]}
          intensity={C.key.intensity}
          color={C.key.color}
          castShadow
          shadow-mapSize={[2048, 2048]}
          shadow-camera-left={-30}
          shadow-camera-right={30}
          shadow-camera-top={30}
          shadow-camera-bottom={-30}
          shadow-bias={-0.0004}
        />
        <PaletteContext.Provider value={C}>
          <Camera />
          <Ground />
          {/* fine grid over the ground, under the road (the grid paper of the Figma) */}
          <gridHelper args={[120, 60, C.gridMajor, C.grid]} position={[0, -0.004, 0]} />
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
          {WORKERS.map((w, i) => (
            <Worker key={`${w.x}${w.z}`} position={[w.x, 0, w.z]} phase={i * 2} />
          ))}
          <Intruder inside={alarm} />
          <Obstacle visible={obstacle} at={obstacleAt} />
          {SENSORS.map((p) => (
            <Sensor key={`${p.x}${p.z}`} position={[p.x, 0, p.z]} />
          ))}
          <Robot target={target} speed={robotSpeed} />
        </PaletteContext.Provider>
      </Canvas>
    </div>
  );
}
