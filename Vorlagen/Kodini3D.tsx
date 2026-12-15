import { useLayoutEffect, useMemo } from "react";
import { AbsoluteFill, random, useCurrentFrame, useVideoConfig } from "remotion";
import { ThreeCanvas } from "@remotion/three";
import { useThree } from "@react-three/fiber";
import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";

// Kodini3D — 1920 × 1080, 30 fps, 450 Frames
const tau = 2 * Math.PI;
const ramp = (t: number, a: number, b: number) => {
  const u = Math.min(1, Math.max(0, (t - a) / (b - a)));
  return u * u * (3 - 2 * u);
};

function profile() {
  const shape = new THREE.Shape();
  const tooth = [
    [-0.5, 1.94], [-0.32, 1.94], [-0.26, 1.98], [-0.16, 2.3],
    [-0.12, 2.33], [0.12, 2.33], [0.16, 2.3], [0.26, 1.98], [0.32, 1.94],
  ];
  for (let k = 0; k < 16; k++) {
    tooth.forEach(([offset, radius], j) => {
      const a = (k + offset) * tau / 16;
      const x = radius * Math.cos(a);
      const y = radius * Math.sin(a);
      if (k === 0 && j === 0) shape.moveTo(x, y);
      else shape.lineTo(x, y);
    });
  }
  shape.closePath();
  const bore = new THREE.Path();
  for (let k = 0; k < 6; k++) {
    const a = -k * tau / 6;
    if (!k) bore.moveTo(0.59, 0);
    else bore.lineTo(0.59 * Math.cos(a), 0.59 * Math.sin(a));
  }
  bore.closePath();
  shape.holes.push(bore);
  for (let k = 0; k < 8; k++) {
    const a = k * tau / 8;
    const hole = new THREE.Path();
    hole.absarc(1.35 * Math.cos(a), 1.35 * Math.sin(a), 0.29, 0, tau, true);
    shape.holes.push(hole);
  }
  return shape;
}

const bevel = { depth: 0.46, bevelThickness: 0.045, bevelSize: 0.035,
  bevelSegments: 3, curveSegments: 24 };
const view = { fov: 36, near: 0.1, far: 70 };

function Studio({ t }: { t: number }) {
  const { gl, scene, camera } = useThree();
  useLayoutEffect(() => {
    const room = new RoomEnvironment();
    const pmrem = new THREE.PMREMGenerator(gl);
    const env = pmrem.fromScene(room, 0.04);
    scene.environment = env.texture;
    room.dispose();
    pmrem.dispose();
    return () => {
      scene.environment = null;
      env.dispose();
    };
  }, [gl, scene]);
  useLayoutEffect(() => {
    const angle = 1.04 - 1.52 * ramp(t, 0, 8) + 0.55 * ramp(t, 8, 14);
    const distance = 5.6 + 4.6 * ramp(t, 0, 5) - 1.35 * ramp(t, 7, 13);
    camera.position.set(distance * Math.sin(angle), 1.65 * Math.cos(t * 0.32),
      distance * Math.cos(angle));
    camera.lookAt(0, 0, 0);
    camera.updateMatrixWorld();
  }, [camera, t]);
  return null;
}

function Dust({ t, layer }: { t: number; layer: number }) {
  const coords = useMemo(() => {
    const positions = new Float32Array(900);
    for (let i = 0; i < 300; i++) {
      const a = tau * random(i + 700 * layer);
      const r = 3 + 10 * random(i + 2000 + 700 * layer);
      positions.set([r * Math.cos(a), r * Math.sin(a),
        12 * random(i + 4000 + 700 * layer) - 9], 3 * i);
    }
    return positions;
  }, [layer]);
  return (
    <points rotation={[0.04 * Math.sin(t), 0.025 * t, t * (layer ? -0.033 : 0.046)]}>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" args={[coords, 3]} />
      </bufferGeometry>
      <pointsMaterial color={layer ? "#6aeaf7" : "#ffce78"} size={layer ? 0.016 : 0.024}
        transparent opacity={0.74} depthWrite={false} blending={THREE.AdditiveBlending} />
    </points>
  );
}

export const Kodini3D = ({title,accent,domain,subtitle,color,speed}:any) => {
  const { fps, width, height } = useVideoConfig();
  const t = useCurrentFrame() * 15 / (useVideoConfig().durationInFrames - 1);
  const shape = useMemo(profile, []);
  return (
    <AbsoluteFill style={{ backgroundColor: "#020712" }}>
      <AbsoluteFill style={{
        background: "radial-gradient(ellipse at 48% 47%, #13516a, #081e38 46%, #020714 95%)",
        opacity: ramp(t, 0, 0.85) * (1 - ramp(t, 13.6, 14.96)),
      }}>
        <ThreeCanvas width={width} height={height} camera={view}
          gl={{ alpha: true, antialias: true }} dpr={1}>
          <Studio t={t} />
          <Dust layer={0} t={t} />
          <Dust layer={1} t={t} />
          <directionalLight position={[-4, 6, 5]} intensity={2} color="#ffedd1" />
          <pointLight position={[4 * Math.sin(0.78 * t), 2, 4]} intensity={38} color="#fff3d3" />
          <pointLight position={[-3, -2, -2]} intensity={65} color="#37eaff" />
          <group rotation={[0.13 * Math.sin(t * 0.66), 0, -t * 0.43 * speed]}>
            <mesh position={[0, 0, -0.23]}>
              <extrudeGeometry args={[shape, bevel]} />
              <meshStandardMaterial color={color} metalness={0.93} roughness={0.26} />
            </mesh>
            {[1.8, 1.74, 0.91, 0.77].map((r) => (
              <mesh key={r} position={[0, 0, 0.275]}>
                <torusGeometry args={[r, r === 0.91 ? 0.037 : 0.012, 10, 144]} />
                <meshStandardMaterial color={r === 1.74 ? "#62391b" : "#ffda8a"}
                  metalness={0.9} roughness={0.19} />
              </mesh>
            ))}
          </group>
        </ThreeCanvas>
      </AbsoluteFill>
    </AbsoluteFill>
  );
};
