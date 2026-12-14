import { ContactShadows, Environment, Grid, Html, Lightformer, Line, OrbitControls, RoundedBox } from "@react-three/drei";
import { Canvas, useFrame } from "@react-three/fiber";
import { createContext, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode, type RefObject } from "react";
import * as THREE from "three";
import { INTRUDER, SENSORS, WORKERS } from "../data/site";
import { useDemoStore } from "../store/demoStore";
import "./TwinScene.css";

/* The 3D view of the site, built from primitives and lighting only, so the
   scene runs anywhere and needs no external models. In the project this view
   is rendered by the testbed's virtual world platform and embedded in the
   portal; here it stands in for it (scene 3 labels it "Virtual world"). Each
   part is a small component, so a GLB model can replace it later without
   touching the rest. Positions are in metres; the road runs along x.

   Look: a studio "clay" render. The world is matte and neutral, lit by a
   soft studio environment (light panels, made here, no image to load) and
   one key light with soft contact shadows; colour is kept for what matters:
   the robot (the accent blue), the people (high-visibility orange), the work
   zones and the sensors' status lights. Edges are bevelled, as on a model
   built in a 3D studio, so the light catches them. */

type Point = { x: number; y: number; z: number };

type Props = {
  robotTarget: { x?: number; y?: number; z?: number } | null;
  robotSpeed: number;
  alarm: boolean;
  /** The obstacles added during the run, where each landed, in the scenario
      frame (the API payload): on the route, ahead of the robot. */
  obstacles: Point[];
  /** Pixels of the view covered on the right (the open side panels): the
      picture's centre moves left by half, so the site stays in sight. */
  coveredRight?: number;
  /** The simulation stands still: every motion in the scene stops (the test
      is paused, stopped or finished). The camera can still be moved. */
  frozen?: boolean;
};

/* The scene's own clock. Every motion reads it instead of the browser's, so
   freezing it stops the whole simulation at once and it resumes from the
   same pose (no jump). `dt` is 0 while frozen. */
type Sim = { t: number; dt: number };
const SimContext = createContext<RefObject<Sim>>({ current: { t: 0, dt: 0 } });
const useSim = () => useContext(SimContext);

function SimClock({ frozen, children }: { frozen: boolean; children: ReactNode }) {
  const sim = useRef<Sim>({ t: 0, dt: 0 });
  // Runs before everything else in each frame
  useFrame((_, delta) => {
    sim.current.dt = frozen ? 0 : Math.min(delta, 0.1);
    sim.current.t += sim.current.dt;
  }, -1);
  return <SimContext.Provider value={sim}>{children}</SimContext.Provider>;
}

/* Two palettes, light and dark, following the portal's theme. */
const LIGHT = {
  sky: "#eef1f6",
  ground: "#bfd1a3",
  shoulder: "#d6dbe3",
  road: "#a9b2bf",
  kerb: "#d3d9e1",
  lane: "#ffffff",
  grid: "#b2c597",
  gridMajor: "#a5b98a",
  hillLow: "#aac18c",
  hillTop: "#d2d7de",
  tree: ["#8fae78", "#7c9f68", "#a3bd8b"],
  trunk: "#8a7663",
  distant: "#d5dfcb",
  boulder: "#b8c0cc",
  concrete: "#dde1e7",
  concreteDark: "#c2c9d3",
  tunnel: "#141a26",
  tunnelGlow: 10,
  vest: "#ff7a1a",
  reflective: "#e9edf2",
  shirt: "#2b3a57",
  helmet: "#ffc629",
  skin: "#c99572",
  trousers: "#33405c",
  boots: "#1b2232",
  graphite: "#1f2633",
  metal: "#aab3c0",
  sensorLight: "#3d7bff",
  robot: "#2c5fd6",
  robotJoint: "#1b2232",
  robotGlass: "#0b1220",
  robotEye: "#bfe0ff",
  zone: "#2c5fd6",
  zoneAlert: "#d97706",
  cone: "#ff6a13",
  coneBase: "#1b2232",
  barrier: ["#d6402a", "#f4f6f9"],
  rubble: ["#9aa4b2", "#b3bcc8", "#8792a2"],
  hemi: ["#ffffff", "#c9d1de", 0.3] as [string, string, number],
  env: 0.55,
  key: { color: "#fff4e6", intensity: 2.7 },
  rim: { color: "#dbe6ff", intensity: 0.6 },
};

type Palette = typeof LIGHT;

const DARK: Palette = {
  sky: "#0e0f11",
  ground: "#161c18",
  shoulder: "#1a1c20",
  road: "#24272c",
  kerb: "#2c3036",
  lane: "#6b717a",
  grid: "#1b231d",
  gridMajor: "#222c24",
  hillLow: "#1c261f",
  hillTop: "#30343b",
  tree: ["#26382b", "#203126", "#2d4232"],
  trunk: "#2b2622",
  distant: "#141a16",
  boulder: "#2a2e34",
  concrete: "#3b3f46",
  concreteDark: "#2c3036",
  tunnel: "#050608",
  tunnelGlow: 26,
  vest: "#ff7a1a",
  reflective: "#d8dde4",
  shirt: "#2a3244",
  helmet: "#ffc629",
  skin: "#c99572",
  trousers: "#2a2f3a",
  boots: "#0f1114",
  graphite: "#15181d",
  metal: "#7d8590",
  sensorLight: "#7cc0ff",
  robot: "#8fc2ec",
  robotJoint: "#14171c",
  robotGlass: "#06080b",
  robotEye: "#d6eeff",
  zone: "#a9d4f5",
  zoneAlert: "#f0a64a",
  cone: "#ff7a1a",
  coneBase: "#15181d",
  barrier: ["#e2563f", "#d9dde3"],
  rubble: ["#3c4149", "#4a5058", "#33373e"],
  hemi: ["#8a9aac", "#16181b", 0.6],
  env: 0.45,
  key: { color: "#ece6dc", intensity: 1.9 },
  rim: { color: "#7fa6d9", intensity: 0.9 },
};

/* The theme's palette, for every part of the scene */
const PaletteContext = createContext<Palette>(LIGHT);
const usePalette = () => useContext(PaletteContext);

/* Where the robot is this frame, for the parts of the simulation that react
   to it (the trail, the workers' safety rings) */
const RobotPosContext = createContext<RefObject<THREE.Vector3> | null>(null);
const useRobotPos = () => useContext(RobotPosContext);

/* The robot's route in the scenario (telemetry): along the road, from the
   start line to the tunnel mouth */
const ROUTE_START = -12;
const ROUTE_END = 11;
/* A worker closer than this to the robot is "near": the ring turns amber */
const NEAR_M = 3;

const smooth = (a: number, b: number, t: number) => {
  const k = Math.min(1, Math.max(0, (t - a) / (b - a)));
  return k * k * (3 - 2 * k);
};

/* A floating label over an object in the simulation */
function Tag({ position, children, tone }: { position: [number, number, number]; children: ReactNode; tone?: "alert" | "warn" }) {
  return (
    <Html position={position} center zIndexRange={[5, 0]} style={{ pointerEvents: "none" }}>
      <span className={`sim-tag${tone ? ` sim-tag--${tone}` : ""}`}>
        <span className="sim-tag__dot" aria-hidden="true" />
        {children}
      </span>
    </Html>
  );
}

/* ---------------------------------------------------------------------------
   Ground, road, route */

function Ground() {
  const C = usePalette();
  return (
    <group>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.02, 0]} receiveShadow>
        <planeGeometry args={[260, 260]} />
        <meshStandardMaterial color={C.ground} roughness={1} />
      </mesh>
      {/* gravel shoulders beside the road */}
      {[-4.4, 4.4].map((z) => (
        <mesh key={z} rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.012, z]} receiveShadow>
          <planeGeometry args={[60, 2.6]} />
          <meshStandardMaterial color={C.shoulder} roughness={1} />
        </mesh>
      ))}
    </group>
  );
}

function Road() {
  const C = usePalette();
  const dashes = useMemo(() => Array.from({ length: 10 }, (_, i) => -26 + i * 4), []);
  return (
    <group>
      <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[60, 6]} />
        <meshStandardMaterial color={C.road} roughness={0.92} />
      </mesh>
      {/* centre dashes and edge lines */}
      {dashes.map((x) => (
        <mesh key={x} rotation={[-Math.PI / 2, 0, 0]} position={[x, 0.004, 0]} receiveShadow>
          <planeGeometry args={[2, 0.12]} />
          <meshStandardMaterial color={C.lane} roughness={0.6} />
        </mesh>
      ))}
      {[-2.7, 2.7].map((z) => (
        <mesh key={z} rotation={[-Math.PI / 2, 0, 0]} position={[-9, 0.004, z]} receiveShadow>
          <planeGeometry args={[42, 0.1]} />
          <meshStandardMaterial color={C.lane} roughness={0.6} />
        </mesh>
      ))}
      {/* kerbs: a low bevelled edge along both sides, up to the portal */}
      {[-3.08, 3.08].map((z) => (
        <RoundedBox key={z} args={[42, 0.08, 0.18]} radius={0.03} smoothness={3} position={[-9, 0.03, z]} receiveShadow>
          <meshStandardMaterial color={C.kerb} roughness={0.85} />
        </RoundedBox>
      ))}
    </group>
  );
}

/* The planned route (dashed) and what the robot has already covered (solid) */
function Route() {
  const C = usePalette();
  const pos = useRobotPos();
  const trail = useRef<THREE.Mesh>(null);
  useFrame(() => {
    if (!trail.current || !pos?.current) return;
    const covered = Math.max(0.001, pos.current.x - ROUTE_START);
    trail.current.scale.x = covered;
    trail.current.position.x = ROUTE_START + covered / 2;
  });
  return (
    <group>
      <Line
        points={[[ROUTE_START, 0.03, 0], [ROUTE_END, 0.03, 0]]}
        color={C.zone}
        lineWidth={1.25}
        dashed
        dashSize={0.32}
        gapSize={0.28}
        transparent
        opacity={0.6}
      />
      <mesh ref={trail} rotation={[-Math.PI / 2, 0, 0]} position={[ROUTE_START, 0.02, 0]}>
        <planeGeometry args={[1, 0.22]} />
        <meshBasicMaterial color={C.robot} transparent opacity={0.55} depthWrite={false} />
      </mesh>
      {/* start and goal: a ring with a dot */}
      {[ROUTE_START, ROUTE_END].map((x) => (
        <group key={x} position={[x, 0.025, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <mesh>
            <ringGeometry args={[0.3, 0.36, 48]} />
            <meshBasicMaterial color={C.zone} transparent opacity={0.85} depthWrite={false} />
          </mesh>
          <mesh>
            <circleGeometry args={[0.1, 24]} />
            <meshBasicMaterial color={C.zone} depthWrite={false} />
          </mesh>
        </group>
      ))}
    </group>
  );
}

/* ---------------------------------------------------------------------------
   Tunnel: a concrete headwall with an arched opening and two wing walls,
   set into a sculpted hill; inside, the lit tube runs into the dark. */

const PORTAL_X = 12;
const ARCH_R = 3.2; // tube radius; its centre is at y = 0.6, so the crown is at 3.8
const ARCH_Y = 0.6;
const FACE_HALF = 5.4; // half the width of the headwall
const FACE_H = 6.3;
const WING_LEN = 7; // wing walls run this far out from the face
const TUBE_LEN = 16;

/* Height of a wing wall's top, along its length (0 at the face, -WING_LEN
   at its far end): a straight slope, as cast in concrete */
const wingTop = (x: number) => 0.5 + (FACE_H - 0.7) * Math.min(1, Math.max(0, (x + WING_LEN) / WING_LEN));

/* Height of the hill at (x, z), in the portal's frame (x = 0 at the face).
   Behind the face it stays above the tube; in front it slopes down behind
   the wing walls only, so the road and the opening stay clear. */
function hillHeight(x: number, z: number) {
  const az = Math.abs(z);
  const noise =
    Math.sin(x * 0.42 + z * 0.31) * 0.8 + Math.sin(x * 0.93 - z * 0.71) * 0.45 + Math.sin(z * 1.37 + x * 0.21) * 0.3 + Math.sin(x * 2.1 + z * 1.7) * 0.12;
  const fall = (1 - smooth(11, 21, az)) * (1 - smooth(17, 29.5, x));
  let h: number;
  if (x >= 0) {
    // behind the face: from the top of the headwall up to the crest
    h = (FACE_H - 0.4 + 2.4 * smooth(0, 7, x) + noise * smooth(0, 4, x)) * fall;
  } else {
    // in front: only beside the wing walls, meeting their tops
    h = (wingTop(x) - 0.25 + noise * 0.35 * smooth(FACE_HALF + 1, FACE_HALF + 4, az)) * (1 - smooth(FACE_HALF + 2, 16, az) * 0.65) * fall;
    h *= smooth(-7.5, -WING_LEN + 1, x);
  }
  return Math.max(0, h);
}

/* The hill: a height field around the portal, with the road and the opening cut out. */
function useHillGeometry(C: Palette) {
  return useMemo(() => {
    const X0 = -8;
    const X1 = 30;
    const Z = 22;
    const g = new THREE.PlaneGeometry(X1 - X0, Z * 2, 58, 66).rotateX(-Math.PI / 2).translate((X0 + X1) / 2, 0, 0);
    const p = g.attributes.position;
    const low = new THREE.Color(C.hillLow);
    const top = new THREE.Color(C.hillTop);
    const colours: number[] = [];
    const c = new THREE.Color();
    const keep: boolean[] = [];
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i);
      const z = p.getZ(i);
      const az = Math.abs(z);
      const h = hillHeight(x, z);
      p.setY(i, h);
      keep.push(!(x < 0.05 && az < FACE_HALF + 0.35));
      // grass on the lower slopes, rock towards the crest
      c.copy(low).lerp(top, smooth(3.5, 8.5, h));
      colours.push(c.r, c.g, c.b);
    }
    // no ground over the road and the opening: drop those triangles
    const index = g.index!;
    const kept: number[] = [];
    for (let i = 0; i < index.count; i += 3) {
      const a = index.getX(i);
      const b = index.getX(i + 1);
      const d = index.getX(i + 2);
      if (keep[a] && keep[b] && keep[d]) kept.push(a, b, d);
    }
    g.setIndex(kept);
    g.setAttribute("color", new THREE.Float32BufferAttribute(colours, 3));
    g.computeVertexNormals();
    return g;
  }, [C.hillLow, C.hillTop]);
}

/* The headwall: a slab with the arched opening cut out, bevelled */
function useHeadwallGeometry() {
  return useMemo(() => {
    const s = new THREE.Shape();
    s.moveTo(-FACE_HALF, 0);
    s.lineTo(-ARCH_R, 0);
    s.lineTo(-ARCH_R, ARCH_Y);
    s.absarc(0, ARCH_Y, ARCH_R, Math.PI, 0, true);
    s.lineTo(ARCH_R, 0);
    s.lineTo(FACE_HALF, 0);
    s.lineTo(FACE_HALF, FACE_H);
    s.lineTo(-FACE_HALF, FACE_H);
    s.closePath();
    return new THREE.ExtrudeGeometry(s, { depth: 0.9, bevelEnabled: true, bevelThickness: 0.06, bevelSize: 0.06, bevelSegments: 3, curveSegments: 64 });
  }, []);
}

/* A wing wall: its top steps down from the face to the road side */
function useWingGeometry() {
  return useMemo(() => {
    const s = new THREE.Shape();
    s.moveTo(-WING_LEN, 0);
    s.lineTo(0, 0);
    for (let x = 0; x >= -WING_LEN; x -= 0.25) s.lineTo(x, wingTop(x));
    s.closePath();
    return new THREE.ExtrudeGeometry(s, { depth: 0.5, bevelEnabled: true, bevelThickness: 0.04, bevelSize: 0.04, bevelSegments: 2 });
  }, []);
}

function TunnelEntrance() {
  const C = usePalette();
  const hill = useHillGeometry(C);
  const headwall = useHeadwallGeometry();
  const wing = useWingGeometry();
  useEffect(() => () => hill.dispose(), [hill]);
  useEffect(() => () => headwall.dispose(), [headwall]);
  useEffect(() => () => wing.dispose(), [wing]);
  const lamps = useMemo(() => Array.from({ length: 7 }, (_, i) => 1.2 + i * 2), []);
  return (
    <group position={[PORTAL_X, 0, 0]}>
      {/* faceted, like a sculpted terrain model */}
      <mesh geometry={hill} castShadow receiveShadow>
        <meshStandardMaterial vertexColors roughness={1} flatShading />
      </mesh>
      {/* rock outcrops on the slopes */}
      {([[4, 7.4, -6, 1.6], [9, 8.2, 3, 1.9], [6, 7, 8.5, 1.4], [14, 7.6, -2, 1.7], [-3.5, 2.4, -8.6, 1.1], [-2.5, 3, 8.3, 1.2]] as const).map(([x, y, z, r]) => (
        <mesh key={`o${x}${z}`} position={[x, y, z]} rotation={[z, x, 0.5]} castShadow receiveShadow>
          <dodecahedronGeometry args={[r, 0]} />
          <meshStandardMaterial color={C.boulder} roughness={1} flatShading />
        </mesh>
      ))}
      {/* a few boulders at the foot of the slopes */}
      {([[-5.5, 0.35, 8.6, 0.8], [-3.2, 0.3, -9.4, 0.7], [-6.4, 0.2, -7.6, 0.45], [-2.4, 0.25, 10.4, 0.55]] as const).map(([x, y, z, r]) => (
        <mesh key={`${x}${z}`} position={[x, y, z]} rotation={[x, z, 0.3]} castShadow receiveShadow>
          <icosahedronGeometry args={[r, 1]} />
          <meshStandardMaterial color={C.boulder} roughness={1} flatShading />
        </mesh>
      ))}
      {/* headwall, its front face at x = -0.45 */}
      <mesh geometry={headwall} position={[-0.45, 0, 0]} rotation={[0, Math.PI / 2, 0]} castShadow receiveShadow>
        <meshStandardMaterial color={C.concrete} roughness={0.82} />
      </mesh>
      {/* coping along the top of the headwall */}
      <RoundedBox args={[1.3, 0.28, FACE_HALF * 2 + 0.5]} radius={0.06} smoothness={3} position={[0, FACE_H + 0.14, 0]} castShadow receiveShadow>
        <meshStandardMaterial color={C.concreteDark} roughness={0.8} />
      </RoundedBox>
      {/* arch ring: a slightly proud band around the opening */}
      <mesh position={[-0.52, ARCH_Y, 0]} rotation={[0, -Math.PI / 2, 0]}>
        <ringGeometry args={[ARCH_R, ARCH_R + 0.4, 64, 1, 0, Math.PI]} />
        <meshStandardMaterial color={C.concreteDark} roughness={0.8} side={THREE.DoubleSide} />
      </mesh>
      {/* wing walls */}
      {[1, -1].map((side) => (
        <mesh
          key={side}
          geometry={wing}
          position={[0, 0, side > 0 ? FACE_HALF - 0.1 : -FACE_HALF - 0.4]}
          castShadow
          receiveShadow
        >
          <meshStandardMaterial color={C.concrete} roughness={0.82} />
        </mesh>
      ))}
      {/* tube: the vault and its two low side walls, closed far in */}
      <mesh position={[TUBE_LEN / 2, ARCH_Y, 0]} rotation={[0, 0, Math.PI / 2]} receiveShadow>
        <cylinderGeometry args={[ARCH_R, ARCH_R, TUBE_LEN, 64, 1, true, 0, Math.PI]} />
        <meshStandardMaterial color={C.tunnel} roughness={0.9} side={THREE.BackSide} />
      </mesh>
      {[ARCH_R, -ARCH_R].map((z) => (
        <mesh key={z} position={[TUBE_LEN / 2, ARCH_Y / 2, z]} rotation={[0, z > 0 ? Math.PI : 0, 0]}>
          <planeGeometry args={[TUBE_LEN, ARCH_Y]} />
          <meshStandardMaterial color={C.tunnel} roughness={0.9} />
        </mesh>
      ))}
      <mesh position={[TUBE_LEN, ARCH_Y, 0]} rotation={[0, -Math.PI / 2, 0]}>
        <circleGeometry args={[ARCH_R, 48, 0, Math.PI]} />
        <meshBasicMaterial color={C.tunnel} side={THREE.DoubleSide} />
      </mesh>
      <mesh position={[TUBE_LEN, ARCH_Y / 2, 0]} rotation={[0, -Math.PI / 2, 0]}>
        <planeGeometry args={[ARCH_R * 2, ARCH_Y]} />
        <meshBasicMaterial color={C.tunnel} side={THREE.DoubleSide} />
      </mesh>
      {/* the lights throw a warm pool at the mouth */}
      <pointLight position={[1.8, 3, 0]} intensity={C.tunnelGlow} distance={14} decay={2} color="#ffd59a" />
      {/* light strips under the crown, receding into the dark */}
      {lamps.map((x) => (
        <mesh key={x} position={[x, ARCH_Y + ARCH_R - 0.12, 0]}>
          <boxGeometry args={[1.1, 0.05, 0.16]} />
          <meshStandardMaterial color="#fff3d6" emissive="#ffd88f" emissiveIntensity={2.2} toneMapped={false} />
        </mesh>
      ))}
    </group>
  );
}

/* ---------------------------------------------------------------------------
   Landscape: trees on the slopes and around the site, bushes along the
   verges, low hills in the haze. Trees are instanced: one draw call per part. */

/* A seeded random, so the landscape is the same on every visit */
function seeded(seed: number) {
  let t = seed;
  return () => {
    t = (t * 1664525 + 1013904223) % 4294967296;
    return t / 4294967296;
  };
}

type TreeSpot = { x: number; y: number; z: number; s: number; kind: number; tone: number; turn: number };

function useTreeSpots() {
  return useMemo(() => {
    const rnd = seeded(7);
    const spots: TreeSpot[] = [];
    const add = (x: number, y: number, z: number) =>
      spots.push({ x, y, z, s: 0.75 + rnd() * 0.6, kind: rnd() < 0.62 ? 0 : 1, tone: Math.floor(rnd() * 3), turn: rnd() * Math.PI * 2 });
    // around the site, beyond the camera's widest orbit (36 m), so a tree
    // is never between the camera and the site: background only
    for (let n = 0; spots.length < 90 && n < 3000; n++) {
      const a = rnd() * Math.PI * 2;
      const r = 38 + rnd() * 22;
      const x = 1.5 + Math.cos(a) * r;
      const z = Math.sin(a) * r;
      if (Math.abs(z) < 8) continue;
      add(x, 0, z);
    }
    // on the hill's slopes, clear of the portal
    for (let n = 0; spots.length < 135 && n < 4000; n++) {
      const x = -6 + rnd() * 32;
      const z = (rnd() * 2 - 1) * 21;
      if (x < 3 && Math.abs(z) < 8.5) continue;
      const h = hillHeight(x, z);
      if (h < 0.4 || h > 7.6) continue;
      add(PORTAL_X + x, h - 0.1, z);
    }
    return { all: spots, firs: spots.filter((t) => t.kind === 0), broad: spots.filter((t) => t.kind === 1) };
  }, []);
}

/* Puts one instanced part of the trees in place: height y and scale (sx,
   sy) for a tree of size 1, tinted with the tree's tone or not */
function placeTrees(mesh: THREE.InstancedMesh | null, list: TreeSpot[], y: number, sx: number, sy: number, tones: THREE.Color[] | null) {
  if (!mesh) return;
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const up = new THREE.Vector3(0, 1, 0);
  list.forEach((t, i) => {
    q.setFromAxisAngle(up, t.turn);
    m.compose(new THREE.Vector3(t.x, t.y + y * t.s, t.z), q, new THREE.Vector3(sx * t.s, sy * t.s, sx * t.s));
    mesh.setMatrixAt(i, m);
    if (tones) mesh.setColorAt(i, tones[t.tone]);
  });
  mesh.instanceMatrix.needsUpdate = true;
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
}

function Trees() {
  const C = usePalette();
  const { all: spots, firs, broad } = useTreeSpots();
  const trunk = useRef<THREE.InstancedMesh>(null);
  const crown = useRef<THREE.InstancedMesh>(null);
  const top = useRef<THREE.InstancedMesh>(null);
  const round = useRef<THREE.InstancedMesh>(null);
  useLayoutEffect(() => {
    const tones = C.tree.map((t) => new THREE.Color(t));
    placeTrees(trunk.current, spots, 0.45, 1, 1, null);
    placeTrees(crown.current, firs, 1.75, 1, 1, tones);
    placeTrees(top.current, firs, 2.85, 0.72, 0.8, tones);
    placeTrees(round.current, broad, 1.95, 1, 0.92, tones);
  }, [spots, firs, broad, C.tree]);
  return (
    <group>
      <instancedMesh ref={trunk} args={[undefined, undefined, spots.length]} castShadow>
        <cylinderGeometry args={[0.09, 0.13, 0.9, 7]} />
        <meshStandardMaterial color={C.trunk} roughness={1} />
      </instancedMesh>
      {/* firs: two stacked cones */}
      <instancedMesh ref={crown} args={[undefined, undefined, firs.length]} castShadow receiveShadow>
        <coneGeometry args={[0.95, 2.1, 7]} />
        <meshStandardMaterial roughness={1} flatShading />
      </instancedMesh>
      <instancedMesh ref={top} args={[undefined, undefined, firs.length]} castShadow receiveShadow>
        <coneGeometry args={[0.95, 2.1, 7]} />
        <meshStandardMaterial roughness={1} flatShading />
      </instancedMesh>
      {/* broadleaves: a faceted crown */}
      <instancedMesh ref={round} args={[undefined, undefined, broad.length]} castShadow receiveShadow>
        <icosahedronGeometry args={[1.05, 1]} />
        <meshStandardMaterial roughness={1} flatShading />
      </instancedMesh>
    </group>
  );
}

/* Low bushes along the verges, beside the shoulders */
const BUSHES = [
  [-22, 7.4, 0.55], [-17.5, -7.6, 0.45], [-13, 7.8, 0.5], [-9.5, -8.2, 0.6], [-6.5, 8.6, 0.4], [-24, -7.2, 0.5],
  [-15.5, 8.9, 0.35], [-20, -8.8, 0.4], [-27, 8.2, 0.5], [-26, -9, 0.45],
] as const;

function Bushes() {
  const C = usePalette();
  return (
    <group>
      {BUSHES.map(([x, z, r], i) => (
        <mesh key={i} position={[x, r * 0.55, z]} scale={[1.3, 0.8, 1]} rotation={[0, i, 0]} castShadow receiveShadow>
          <icosahedronGeometry args={[r, 1]} />
          <meshStandardMaterial color={C.tree[i % 3]} roughness={1} flatShading />
        </mesh>
      ))}
    </group>
  );
}

/* Rolling hills far away, softened by the haze: depth behind the site */
const DISTANT = [
  [-52, -60, 26, 8], [-8, -72, 30, 10], [38, -62, 24, 9], [72, -10, 26, 11], [60, 50, 28, 9], [-4, 72, 32, 8], [-62, 42, 24, 7], [-76, -8, 26, 8],
] as const;

function DistantHills() {
  const C = usePalette();
  return (
    <group>
      {DISTANT.map(([x, z, r, h], i) => (
        <mesh key={i} position={[x, -0.5, z]} scale={[1, h / r, 1]}>
          <sphereGeometry args={[r, 18, 10, 0, Math.PI * 2, 0, Math.PI / 2]} />
          <meshStandardMaterial color={C.distant} roughness={1} flatShading />
        </mesh>
      ))}
    </group>
  );
}

/* ---------------------------------------------------------------------------
   People: stylised figures in high-visibility workwear */

function Person({ walking, phase = 0 }: { walking: boolean | RefObject<boolean>; phase?: number }) {
  const C = usePalette();
  // Limbs are groups pivoting at the hip or shoulder, with the mesh hanging
  // below the pivot: the swing keeps the feet on the ground.
  const legL = useRef<THREE.Group>(null);
  const legR = useRef<THREE.Group>(null);
  const armL = useRef<THREE.Group>(null);
  const armR = useRef<THREE.Group>(null);
  const body = useRef<THREE.Group>(null);
  const sim = useSim();
  useFrame(() => {
    const on = typeof walking === "boolean" ? walking : walking.current;
    const t = on ? sim.current.t * 5 + phase : 0;
    const s = Math.sin(t) * 0.42;
    if (legL.current) legL.current.rotation.x = s;
    if (legR.current) legR.current.rotation.x = -s;
    if (armL.current) armL.current.rotation.x = -s * 0.75;
    if (armR.current) armR.current.rotation.x = s * 0.75;
    if (body.current) body.current.position.y = on ? Math.abs(Math.sin(t)) * 0.025 : 0;
  });
  const LEG = 0.8;
  const ARM = 0.56;
  return (
    <group ref={body}>
      {/* legs: pivot at the hip, the boot on the ground */}
      {[[-0.1, legL], [0.1, legR]].map(([x, ref]) => (
        <group key={String(x)} ref={ref as RefObject<THREE.Group>} position={[x as number, LEG, 0]}>
          <mesh position={[0, -LEG / 2 + 0.04, 0]} castShadow>
            <capsuleGeometry args={[0.075, LEG - 0.22, 6, 12]} />
            <meshStandardMaterial color={C.trousers} roughness={0.8} />
          </mesh>
          {/* reflective band below the knee */}
          <mesh position={[0, -LEG * 0.62, 0]}>
            <cylinderGeometry args={[0.079, 0.079, 0.045, 14]} />
            <meshStandardMaterial color={C.reflective} roughness={0.3} metalness={0.4} />
          </mesh>
          <RoundedBox args={[0.15, 0.1, 0.27]} radius={0.04} smoothness={3} position={[0, -LEG + 0.05, 0.04]} castShadow>
            <meshStandardMaterial color={C.boots} roughness={0.7} />
          </RoundedBox>
        </group>
      ))}
      {/* hips */}
      <RoundedBox args={[0.36, 0.16, 0.22]} radius={0.06} smoothness={3} position={[0, LEG + 0.02, 0]} castShadow>
        <meshStandardMaterial color={C.trousers} roughness={0.8} />
      </RoundedBox>
      {/* torso: shirt under a hi-vis vest with two reflective bands */}
      <RoundedBox args={[0.42, 0.58, 0.25]} radius={0.1} smoothness={4} position={[0, LEG + 0.36, 0]} castShadow>
        <meshStandardMaterial color={C.shirt} roughness={0.8} />
      </RoundedBox>
      <RoundedBox args={[0.45, 0.46, 0.27]} radius={0.09} smoothness={4} position={[0, LEG + 0.32, 0]} castShadow>
        <meshStandardMaterial color={C.vest} roughness={0.55} />
      </RoundedBox>
      {[0.22, 0.38].map((y) => (
        <mesh key={y} position={[0, LEG + y, 0]}>
          <boxGeometry args={[0.455, 0.04, 0.275]} />
          <meshStandardMaterial color={C.reflective} roughness={0.25} metalness={0.5} />
        </mesh>
      ))}
      {/* arms: pivot at the shoulder; sleeve and hand */}
      {[[-0.27, armL], [0.27, armR]].map(([x, ref]) => (
        <group key={String(x)} ref={ref as RefObject<THREE.Group>} position={[x as number, LEG + 0.58, 0]}>
          <mesh position={[0, -ARM / 2 + 0.02, 0]} castShadow>
            <capsuleGeometry args={[0.055, ARM - 0.16, 6, 10]} />
            <meshStandardMaterial color={C.shirt} roughness={0.8} />
          </mesh>
          <mesh position={[0, -ARM + 0.02, 0]} castShadow>
            <sphereGeometry args={[0.055, 12, 10]} />
            <meshStandardMaterial color={C.skin} roughness={0.7} />
          </mesh>
        </group>
      ))}
      {/* neck, head, helmet with its brim */}
      <mesh position={[0, LEG + 0.69, 0]}>
        <cylinderGeometry args={[0.055, 0.06, 0.08, 12]} />
        <meshStandardMaterial color={C.skin} roughness={0.7} />
      </mesh>
      <mesh position={[0, LEG + 0.83, 0]} scale={[1, 1.1, 1]} castShadow>
        <sphereGeometry args={[0.13, 20, 16]} />
        <meshStandardMaterial color={C.skin} roughness={0.7} />
      </mesh>
      <mesh position={[0, LEG + 0.88, 0]} castShadow>
        <sphereGeometry args={[0.155, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2]} />
        <meshStandardMaterial color={C.helmet} roughness={0.35} />
      </mesh>
      <mesh position={[0, LEG + 0.88, 0.03]}>
        <cylinderGeometry args={[0.19, 0.19, 0.02, 28]} />
        <meshStandardMaterial color={C.helmet} roughness={0.35} />
      </mesh>
    </group>
  );
}

function Worker({ position, phase }: { position: [number, number, number]; phase: number }) {
  const C = usePalette();
  const pos = useRobotPos();
  const ref = useRef<THREE.Group>(null);
  const ring = useRef<THREE.MeshBasicMaterial>(null);
  const disc = useRef<THREE.MeshBasicMaterial>(null);
  const near = useMemo(() => new THREE.Color(C.zoneAlert), [C.zoneAlert]);
  const calm = useMemo(() => new THREE.Color(C.zone), [C.zone]);
  const sim = useSim();
  useFrame(() => {
    if (!ref.current) return;
    const z = position[2] + Math.sin(sim.current.t * 0.5 + phase) * 1.5;
    const dir = Math.cos(sim.current.t * 0.5 + phase) > 0 ? 0 : Math.PI;
    ref.current.position.z = z;
    ref.current.rotation.y = dir;
    // Safety ring: amber while the robot is near this person
    if (ring.current && disc.current && pos?.current) {
      const d = Math.hypot(pos.current.x - position[0], pos.current.z - z);
      const isNear = d < NEAR_M;
      ring.current.color.copy(isNear ? near : calm);
      disc.current.color.copy(isNear ? near : calm);
      ring.current.opacity = isNear ? 0.7 + Math.sin(sim.current.t * 8) * 0.25 : 0.55;
      disc.current.opacity = isNear ? 0.16 : 0.07;
    }
  });
  return (
    <group ref={ref} position={position}>
      <group position={[0, 0.03, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <mesh>
          <circleGeometry args={[1.1, 48]} />
          <meshBasicMaterial ref={disc} color={C.zone} transparent opacity={0.07} depthWrite={false} />
        </mesh>
        <mesh>
          <ringGeometry args={[1.06, 1.1, 64]} />
          <meshBasicMaterial ref={ring} color={C.zone} transparent opacity={0.55} depthWrite={false} />
        </mesh>
      </group>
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
  const sim = useSim();
  useFrame(() => {
    if (!ref.current) return;
    const delta = sim.current.dt;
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

/* ---------------------------------------------------------------------------
   Site furniture */

/* The injected obstacle: a pile of fallen rock and debris, dropped onto
   the route. It lands with a small overshoot, so it reads as an event. */
function Obstacle({ at }: { at: Point }) {
  const C = usePalette();
  const ref = useRef<THREE.Group>(null);
  const age = useRef(0);
  useFrame((_, delta) => {
    if (!ref.current || age.current > 1) return;
    // real time, not the sim clock: the drop shows even while paused
    age.current = Math.min(1.01, age.current + delta * 1.8);
    const k = age.current;
    const s = 1 + 2.7 * (k - 1) ** 3 + 1.7 * (k - 1) ** 2;
    ref.current.scale.setScalar(Math.max(0, s));
    ref.current.position.y = at.y + (1 - Math.min(1, k * 1.4)) * 2.5;
  });
  const rocks = [
    [0, 0.55, 0, 0.7, 0],
    [0.75, 0.3, 0.45, 0.38, 1],
    [-0.65, 0.28, -0.35, 0.34, 2],
    [0.35, 0.18, -0.7, 0.24, 1],
    [-0.4, 0.14, 0.65, 0.2, 0],
  ] as const;
  return (
    <group ref={ref} position={[at.x, at.y + 2.5, at.z]} scale={0}>
      {rocks.map(([x, y, z, r, tone], i) => (
        <mesh key={i} position={[x, y, z]} rotation={[i * 0.7, i * 1.3, i * 0.4]} castShadow receiveShadow>
          <dodecahedronGeometry args={[r, 0]} />
          <meshStandardMaterial color={C.rubble[tone]} flatShading roughness={1} />
        </mesh>
      ))}
    </group>
  );
}

/* A site sensor: a slim post with a camera head and a status light, and the
   area it covers pulsing on the ground */
function Sensor({ position }: { position: [number, number, number] }) {
  const C = usePalette();
  const ring = useRef<THREE.Mesh>(null);
  const sim = useSim();
  useFrame(() => {
    if (!ring.current) return;
    const k = (sim.current.t % 2.4) / 2.4;
    ring.current.scale.setScalar(0.3 + k * 1.5);
    (ring.current.material as THREE.MeshBasicMaterial).opacity = 0.45 * (1 - k) * (1 - k);
  });
  return (
    <group position={position}>
      <RoundedBox args={[0.42, 0.12, 0.42]} radius={0.04} smoothness={3} position={[0, 0.06, 0]} castShadow receiveShadow>
        <meshStandardMaterial color={C.graphite} roughness={0.6} />
      </RoundedBox>
      <mesh position={[0, 1.12, 0]} castShadow>
        <cylinderGeometry args={[0.035, 0.045, 2.0, 16]} />
        <meshStandardMaterial color={C.metal} metalness={0.8} roughness={0.32} />
      </mesh>
      <mesh position={[0, 2.25, 0]} castShadow>
        <cylinderGeometry args={[0.12, 0.12, 0.3, 24]} />
        <meshStandardMaterial color={C.graphite} roughness={0.45} metalness={0.2} />
      </mesh>
      {/* status band */}
      <mesh position={[0, 2.22, 0]}>
        <cylinderGeometry args={[0.123, 0.123, 0.035, 24]} />
        <meshStandardMaterial color={C.sensorLight} emissive={C.sensorLight} emissiveIntensity={1.4} toneMapped={false} />
      </mesh>
      <mesh position={[0, 2.41, 0]} castShadow>
        <sphereGeometry args={[0.12, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2]} />
        <meshStandardMaterial color={C.graphite} roughness={0.45} metalness={0.2} />
      </mesh>
      <mesh ref={ring} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.02, 0]}>
        <ringGeometry args={[0.94, 1, 48]} />
        <meshBasicMaterial color={C.zone} transparent opacity={0.4} depthWrite={false} />
      </mesh>
    </group>
  );
}

/* A traffic cone: square base, tapered body, two reflective collars */
const CONE_H = 0.7;
const CONE_R0 = 0.17;
const CONE_R1 = 0.03;
const coneRadius = (y: number) => CONE_R0 - (CONE_R0 - CONE_R1) * (y / CONE_H);

function Cone({ position }: { position: [number, number, number] }) {
  const C = usePalette();
  return (
    <group position={position}>
      <RoundedBox args={[0.46, 0.05, 0.46]} radius={0.02} smoothness={2} position={[0, 0.025, 0]} castShadow receiveShadow>
        <meshStandardMaterial color={C.coneBase} roughness={0.7} />
      </RoundedBox>
      <mesh position={[0, 0.05 + CONE_H / 2, 0]} castShadow>
        <cylinderGeometry args={[CONE_R1, CONE_R0, CONE_H, 32]} />
        <meshStandardMaterial color={C.cone} roughness={0.45} />
      </mesh>
      {[[0.3, 0.38], [0.46, 0.52]].map(([a, b]) => (
        <mesh key={a} position={[0, 0.05 + (a + b) / 2, 0]}>
          <cylinderGeometry args={[coneRadius(b) + 0.003, coneRadius(a) + 0.003, b - a, 32]} />
          <meshStandardMaterial color={C.reflective} roughness={0.25} metalness={0.5} />
        </mesh>
      ))}
    </group>
  );
}

/* A line of plastic road barriers, Jersey profile, red and white */
function useBarrierGeometry() {
  return useMemo(() => {
    const s = new THREE.Shape();
    s.moveTo(-0.24, 0);
    s.lineTo(0.24, 0);
    s.lineTo(0.24, 0.08);
    s.lineTo(0.11, 0.3);
    s.lineTo(0.08, 0.78);
    s.lineTo(-0.08, 0.78);
    s.lineTo(-0.11, 0.3);
    s.lineTo(-0.24, 0.08);
    s.closePath();
    return new THREE.ExtrudeGeometry(s, { depth: 0.74, bevelEnabled: true, bevelThickness: 0.03, bevelSize: 0.025, bevelSegments: 3 });
  }, []);
}

function Barrier({ position, rotation = 0 }: { position: [number, number, number]; rotation?: number }) {
  const C = usePalette();
  const geometry = useBarrierGeometry();
  useEffect(() => () => geometry.dispose(), [geometry]);
  return (
    <group position={position} rotation={[0, rotation, 0]}>
      {[0, 1, 2].map((i) => (
        <mesh key={i} geometry={geometry} position={[-1.2 + i * 0.82, 0, 0]} rotation={[0, Math.PI / 2, 0]} castShadow receiveShadow>
          <meshStandardMaterial color={C.barrier[i % 2]} roughness={0.5} />
        </mesh>
      ))}
    </group>
  );
}

const ZONE_Y = 0.025;
const ZONE_CORNER = 0.7;

/* A work zone: a tinted area with a crisp outline and corner marks; it turns
   amber and pulses when a person walks in */
function RedZone({ position, size, active }: { position: [number, number, number]; size: [number, number]; active: boolean }) {
  const C = usePalette();
  const fill = useRef<THREE.MeshBasicMaterial>(null);
  const [w, d] = size;
  const colour = active ? C.zoneAlert : C.zone;
  const sim = useSim();
  useFrame(() => {
    if (fill.current) fill.current.opacity = active ? 0.22 + Math.sin(sim.current.t * 8) * 0.1 : 0.08;
  });
  const hw = w / 2;
  const hd = d / 2;
  const y = ZONE_Y;
  const corners = useMemo(
    () =>
      [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([sx, sz]) => [
        [sx * hw, ZONE_Y, sz * (hd - ZONE_CORNER)],
        [sx * hw, ZONE_Y, sz * hd],
        [sx * (hw - ZONE_CORNER), ZONE_Y, sz * hd],
      ] as [number, number, number][]),
    [hw, hd],
  );
  return (
    <group position={position}>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.01, 0]}>
        <planeGeometry args={size} />
        <meshBasicMaterial ref={fill} color={colour} transparent opacity={0.08} depthWrite={false} />
      </mesh>
      <Line
        points={[[-hw, y, -hd], [hw, y, -hd], [hw, y, hd], [-hw, y, hd], [-hw, y, -hd]]}
        color={colour}
        lineWidth={1}
        transparent
        opacity={0.7}
      />
      {corners.map((pts, i) => (
        <Line key={i} points={pts} color={colour} lineWidth={3} />
      ))}
    </group>
  );
}

/* ---------------------------------------------------------------------------
   The robot: a quadruped in the accent blue, with a dark sensor head, a
   lidar on its back, graphite joints and rubber feet */

function Leg({ x, z, phase, moving }: { x: number; z: number; phase: number; moving: boolean }) {
  const C = usePalette();
  const hip = useRef<THREE.Group>(null);
  const knee = useRef<THREE.Group>(null);
  const sim = useSim();
  useFrame(() => {
    const t = moving ? sim.current.t * 7 + phase : 0;
    if (hip.current) hip.current.rotation.z = Math.sin(t) * 0.45;
    // The knee bends further during the swing, so the foot lifts instead of sinking into the ground.
    if (knee.current) knee.current.rotation.z = -0.9 - (moving ? Math.max(0, Math.cos(t)) * 0.6 : 0);
  });
  return (
    <group ref={hip} position={[x, 0.62, z]}>
      {/* hip actuator */}
      <mesh rotation={[Math.PI / 2, 0, 0]} castShadow>
        <cylinderGeometry args={[0.085, 0.085, 0.12, 20]} />
        <meshStandardMaterial color={C.robotJoint} roughness={0.45} metalness={0.4} />
      </mesh>
      {/* thigh: from the hip down to the knee */}
      <RoundedBox args={[0.12, 0.42, 0.1]} radius={0.04} smoothness={3} position={[0.06, -0.18, 0]} rotation={[0, 0, 0.32]} castShadow>
        <meshPhysicalMaterial color={C.robot} roughness={0.35} metalness={0.1} clearcoat={1} clearcoatRoughness={0.25} />
      </RoundedBox>
      <group ref={knee} position={[0.12, -0.36, 0]}>
        <mesh rotation={[Math.PI / 2, 0, 0]} castShadow>
          <cylinderGeometry args={[0.055, 0.055, 0.11, 16]} />
          <meshStandardMaterial color={C.robotJoint} roughness={0.45} metalness={0.4} />
        </mesh>
        {/* shin, tapering to the foot */}
        <mesh position={[0, -0.18, 0]} castShadow>
          <cylinderGeometry args={[0.028, 0.042, 0.36, 14]} />
          <meshStandardMaterial color={C.robotJoint} roughness={0.5} metalness={0.3} />
        </mesh>
        <mesh position={[0, -0.37, 0]} castShadow>
          <sphereGeometry args={[0.05, 16, 12]} />
          <meshStandardMaterial color="#0b0d10" roughness={0.9} />
        </mesh>
      </group>
    </group>
  );
}

/* The robot's lidar: a sweep turning around it and a pulse on the ground */
function Scanner({ active }: { active: boolean }) {
  const C = usePalette();
  const sweep = useRef<THREE.Mesh>(null);
  const pulse = useRef<THREE.Mesh>(null);
  const sim = useSim();
  useFrame(() => {
    if (sweep.current) sweep.current.rotation.z += sim.current.dt * (active ? 2.4 : 0.6);
    if (pulse.current) {
      const k = (sim.current.t % 1.8) / 1.8;
      pulse.current.scale.setScalar(0.3 + k * 2.6);
      (pulse.current.material as THREE.MeshBasicMaterial).opacity = (active ? 0.5 : 0.25) * (1 - k) * (1 - k);
    }
  });
  return (
    <group position={[0, 0.03, 0]} rotation={[-Math.PI / 2, 0, 0]}>
      <mesh ref={sweep}>
        <circleGeometry args={[3, 48, 0, 0.6]} />
        <meshBasicMaterial color={C.zone} transparent opacity={0.13} depthWrite={false} side={THREE.DoubleSide} />
      </mesh>
      <mesh ref={pulse}>
        <ringGeometry args={[0.96, 1, 64]} />
        <meshBasicMaterial color={C.zone} transparent opacity={0.4} depthWrite={false} />
      </mesh>
    </group>
  );
}

/* How the robot meets an obstacle on its route: it stops short of it for a
   moment (it has seen it), then steers round it on one side and back onto
   the route. In metres along the route; the hold is in seconds. */
const AVOID = { stopAt: 2.6, hold: 1.4, reach: 2.7, side: 2.0 };

/* The sideways offset that takes the robot round the obstacles: a smooth
   bump, widest beside each one. */
function detour(x: number, obstacles: Point[]) {
  let z = 0;
  for (const o of obstacles) {
    const d = (x - o.x) / AVOID.reach;
    if (Math.abs(d) < 1) z = Math.max(z, AVOID.side * 0.5 * (1 + Math.cos(Math.PI * d)));
  }
  return z;
}

function Robot({ target, speed, obstacles }: { target: THREE.Vector3; speed: number; obstacles: Point[] }) {
  const C = usePalette();
  const pos = useRobotPos();
  const ref = useRef<THREE.Group>(null);
  const lidar = useRef<THREE.Group>(null);
  const moving = speed > 0;
  const sim = useSim();
  // Per obstacle (by its x): the sim time the robot may go on after stopping
  const held = useRef(new Map<number, number>());
  const goal = useRef(new THREE.Vector3());
  useFrame(() => {
    if (!ref.current) return;
    const delta = sim.current.dt;
    const here = ref.current.position;
    // Stop short of an obstacle ahead, once, for a moment
    let hold = false;
    for (const o of obstacles) {
      const gap = o.x - here.x;
      if (gap > AVOID.stopAt + 1) held.current.delete(o.x); // behind again (a rerun): stop again
      else if (gap > 0 && gap <= AVOID.stopAt) {
        if (!held.current.has(o.x)) held.current.set(o.x, sim.current.t + AVOID.hold);
        if (sim.current.t < held.current.get(o.x)!) hold = true;
      }
    }
    if (!hold) {
      const prevX = here.x;
      const prevZ = here.z;
      goal.current.copy(target);
      here.lerp(goal.current, Math.min(1, delta * 2));
      here.z = target.z + detour(here.x, obstacles);
      // turn the body the way it goes, so the swerve reads
      const dx = here.x - prevX;
      const dz = here.z - prevZ;
      if (Math.abs(dx) + Math.abs(dz) > 1e-4) {
        const yaw = Math.atan2(-dz, Math.max(dx, 1e-4));
        ref.current.rotation.y += (yaw - ref.current.rotation.y) * Math.min(1, delta * 6);
      }
    }
    pos?.current.copy(here);
    if (lidar.current) lidar.current.rotation.y += delta * (moving ? 6 : 1.5);
    // a slight bob of the body while it walks
    const body = ref.current.children.find((c) => c.name === "body");
    if (body) body.position.y = moving ? Math.sin(sim.current.t * 14) * 0.012 : 0;
  });
  return (
    <group ref={ref} position={[-12, 0, 0]}>
      <Scanner active={moving} />
      {/* headlight: a cool pool on the road ahead */}
      <pointLight position={[1.4, 0.8, 0]} intensity={C.tunnelGlow / 6} distance={6} decay={2} color={C.zone} />
      <group name="body">
        {/* shell */}
        <RoundedBox args={[1.12, 0.26, 0.44]} radius={0.09} smoothness={4} position={[0, 0.74, 0]} castShadow>
          <meshPhysicalMaterial color={C.robot} roughness={0.32} metalness={0.1} clearcoat={1} clearcoatRoughness={0.2} />
        </RoundedBox>
        {/* graphite saddle along the back, with a thin accent line */}
        <RoundedBox args={[0.74, 0.05, 0.3]} radius={0.02} smoothness={2} position={[-0.04, 0.875, 0]} castShadow>
          <meshStandardMaterial color={C.robotJoint} roughness={0.5} metalness={0.3} />
        </RoundedBox>
        {/* side belly panels */}
        <RoundedBox args={[0.9, 0.12, 0.46]} radius={0.05} smoothness={3} position={[0, 0.64, 0]}>
          <meshStandardMaterial color={C.robotJoint} roughness={0.55} metalness={0.3} />
        </RoundedBox>
        {/* sensor head: dark glass with a light strip and two lenses */}
        <RoundedBox args={[0.22, 0.22, 0.38]} radius={0.07} smoothness={4} position={[0.62, 0.75, 0]} castShadow>
          <meshPhysicalMaterial color={C.robotGlass} roughness={0.12} metalness={0.2} clearcoat={1} clearcoatRoughness={0.05} />
        </RoundedBox>
        <mesh position={[0.735, 0.79, 0]}>
          <boxGeometry args={[0.005, 0.025, 0.26]} />
          <meshStandardMaterial color={C.robotEye} emissive={C.robotEye} emissiveIntensity={2} toneMapped={false} />
        </mesh>
        {[-0.08, 0.08].map((z) => (
          <mesh key={z} position={[0.735, 0.72, z]} rotation={[0, 0, Math.PI / 2]}>
            <cylinderGeometry args={[0.03, 0.03, 0.01, 20]} />
            <meshStandardMaterial color="#000000" roughness={0.05} metalness={0.9} />
          </mesh>
        ))}
        {/* lidar puck on the back, turning */}
        <group ref={lidar} position={[0.18, 0.95, 0]}>
          <mesh castShadow>
            <cylinderGeometry args={[0.085, 0.095, 0.1, 28]} />
            <meshStandardMaterial color={C.robotJoint} roughness={0.35} metalness={0.5} />
          </mesh>
          <mesh position={[0, 0.005, 0]}>
            <cylinderGeometry args={[0.087, 0.087, 0.025, 28]} />
            <meshStandardMaterial color={C.robotEye} emissive={C.robotEye} emissiveIntensity={1.2} toneMapped={false} />
          </mesh>
          <mesh position={[0.07, 0.005, 0]}>
            <boxGeometry args={[0.03, 0.03, 0.03]} />
            <meshStandardMaterial color="#000000" roughness={0.1} />
          </mesh>
        </group>
        {/* status light at the back */}
        <mesh position={[-0.565, 0.79, 0]} rotation={[0, 0, Math.PI / 2]}>
          <cylinderGeometry args={[0.025, 0.025, 0.01, 16]} />
          <meshStandardMaterial color="#4ade80" emissive="#4ade80" emissiveIntensity={moving ? 2 : 0.6} toneMapped={false} />
        </mesh>
      </group>
      <Leg x={-0.42} z={-0.27} phase={0} moving={moving} />
      <Leg x={0.42} z={0.27} phase={0} moving={moving} />
      <Leg x={-0.42} z={0.27} phase={Math.PI} moving={moving} />
      <Leg x={0.42} z={-0.27} phase={Math.PI} moving={moving} />
    </group>
  );
}

/* ---------------------------------------------------------------------------
   Camera, framing, light */

/* Drag to orbit, scroll to zoom. The view turns slowly on its own until
   the user takes the camera. */
function Camera({ frozen }: { frozen: boolean }) {
  const [auto, setAuto] = useState(true);
  return (
    <OrbitControls
      makeDefault
      target={[1.5, 0.6, 0]}
      enableDamping
      dampingFactor={0.08}
      minDistance={7}
      maxDistance={36}
      maxPolarAngle={1.36}
      enablePan={false}
      autoRotate={auto && !frozen}
      autoRotateSpeed={0.35}
      onStart={() => setAuto(false)}
    />
  );
}

/* Moves the picture's centre left by half the covered width, gliding when
   the panels open or close (a view offset, so the orbit is unchanged). */
function Framing({ coveredRight }: { coveredRight: number }) {
  const shift = useRef(coveredRight / 2);
  useFrame(({ camera, size }) => {
    const goal = coveredRight / 2;
    shift.current += (goal - shift.current) * 0.12;
    if (Math.abs(goal - shift.current) < 0.5) shift.current = goal;
    const cam = camera as THREE.PerspectiveCamera;
    const x = Math.round(shift.current * 10) / 10;
    if (cam.view?.offsetX === x && cam.view.fullWidth === size.width && cam.view.fullHeight === size.height) return;
    cam.setViewOffset(size.width, size.height, x, 0, size.width, size.height);
  });
  return null;
}

/* A photo studio around the site, for reflections and soft fill: a large
   softbox above, two strip lights on the sides, a warm bounce from the
   ground. Rendered once into the environment map; nothing is loaded. */
function Studio({ intensity }: { intensity: number }) {
  return (
    <Environment resolution={256} frames={1} environmentIntensity={intensity}>
      <Lightformer form="rect" intensity={2.2} color="#ffffff" position={[0, 14, 0]} rotation={[Math.PI / 2, 0, 0]} scale={[26, 26, 1]} />
      <Lightformer form="rect" intensity={1.4} color="#eef3ff" position={[-14, 5, 8]} rotation={[0, Math.PI / 3, 0]} scale={[14, 4, 1]} />
      <Lightformer form="rect" intensity={1.1} color="#ffffff" position={[14, 5, -8]} rotation={[0, -Math.PI / 1.5, 0]} scale={[14, 4, 1]} />
      <Lightformer form="rect" intensity={0.5} color="#fff1df" position={[0, -6, 0]} rotation={[-Math.PI / 2, 0, 0]} scale={[30, 30, 1]} />
    </Environment>
  );
}

export function TwinScene({ robotTarget, robotSpeed, alarm, obstacles, coveredRight = 0, frozen = false }: Props) {
  const C = useDemoStore((s) => s.theme) === "dark" ? DARK : LIGHT;
  const target = new THREE.Vector3(robotTarget?.x ?? -12, robotTarget?.y ?? 0, robotTarget?.z ?? 0);
  const robotPos = useRef(new THREE.Vector3(ROUTE_START, 0, 0));
  return (
    <div className="scene3d" aria-label="Digital twin of the construction site">
      <Canvas shadows="percentage" camera={{ position: [-7, 7.5, 15], fov: 40 }} dpr={[1, 1.75]} gl={{ antialias: true }}>
        <color attach="background" args={[C.sky]} />
        <fog attach="fog" args={[C.sky, 36, 105]} />
        <Studio intensity={C.env} />
        <hemisphereLight args={C.hemi} />
        <directionalLight
          position={[14, 20, 10]}
          intensity={C.key.intensity}
          color={C.key.color}
          castShadow
          shadow-mapSize={[2048, 2048]}
          shadow-camera-left={-26}
          shadow-camera-right={26}
          shadow-camera-top={26}
          shadow-camera-bottom={-26}
          shadow-camera-near={1}
          shadow-camera-far={70}
          shadow-radius={4}
          shadow-bias={-0.0003}
          shadow-normalBias={0.02}
        />
        {/* rim light from behind, to separate the figures from the ground */}
        <directionalLight position={[-16, 9, -14]} intensity={C.rim.intensity} color={C.rim.color} />
        <PaletteContext.Provider value={C}>
          <RobotPosContext.Provider value={robotPos}>
            <SimClock frozen={frozen}>
              <Camera frozen={frozen} />
              <Framing coveredRight={coveredRight} />
              <Ground />
              {/* simulation grid: 1 m cells, 5 m sections, fading into the distance */}
              <Grid
                position={[0, -0.006, 0]}
                infiniteGrid
                cellSize={1}
                sectionSize={5}
                cellThickness={0.5}
                sectionThickness={0.9}
                cellColor={C.grid}
                sectionColor={C.gridMajor}
                fadeDistance={50}
                fadeStrength={1.6}
              />
              <Road />
              {/* soft contact shadows: grounds every object, like ambient
                  occlusion in a studio render */}
              <ContactShadows
                position={[0, 0.012, 0]}
                scale={44}
                resolution={1024}
                far={2.2}
                blur={2.4}
                opacity={C === LIGHT ? 0.45 : 0.7}
                color={C === LIGHT ? "#1d2a44" : "#000000"}
                frames={Infinity}
              />
              <Route />
              <TunnelEntrance />
              <Trees />
              <Bushes />
              <DistantHills />
              <Tag position={[11, 7.4, -2.2]}>Tunnel portal</Tag>
              <RedZone position={[9, 0.01, 0]} size={[5, 7]} active={alarm} />
              <Tag position={[6.9, 0.5, 3.3]} tone={alarm ? "alert" : undefined}>
                {alarm ? "Person in work zone" : "Work zone 1"}
              </Tag>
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
              {obstacles.map((o, i) => (
                // obstacles are only ever added (or cut back on a rerun), so the index is stable
                <group key={i}>
                  <Obstacle at={o} />
                  <Tag position={[o.x, 1.6, o.z]} tone="warn">Obstacle</Tag>
                </group>
              ))}
              {SENSORS.map((p) => (
                <Sensor key={`${p.x}${p.z}`} position={[p.x, 0, p.z]} />
              ))}
              <Robot target={target} speed={robotSpeed} obstacles={obstacles} />
            </SimClock>
          </RobotPosContext.Provider>
        </PaletteContext.Provider>
      </Canvas>
    </div>
  );
}
