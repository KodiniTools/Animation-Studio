import { AbsoluteFill, Img, random, staticFile, useCurrentFrame, useVideoConfig } from "remotion";

// 1920 × 1080, 30 fps, 450 Frames
const ease = (t: number, start: number, end: number) => {
  const x = Math.max(0, Math.min(1, (t - start) / (end - start)));
  return x * x * (3 - 2 * x);
};

const sparks = Array.from({ length: 240 }, (_, i) => ({
  angle: random("angle" + i) * Math.PI * 2,
  depth: random("depth" + i),
  phase: random("phase" + i) * 6,
  color: i % 3 ? "#ffdc92" : "#60eee7",
}));

export const KodiniIntro = ({title:brand,accent,domain,subtitle,color,speed}:any) => {
  const gold = color; const { fps, width } = useVideoConfig();
  const t = useCurrentFrame() * 15 / (useVideoConfig().durationInFrames - 1);
  const reveal = ease(t, 2.1, 4.4);
  const settle = ease(t, 4, 6.2);
  const title = ease(t, 5, 6.7);
  const line = ease(t, 6, 7.6);
  const sweep = ease(t, 6.9, 9.3);
  const src = staticFile("kodini-logo.png");
  const size = 670 - 120 * settle + 16 * ease(t, 7, 14);
  return (
    <AbsoluteFill style={{ backgroundColor: "#020712", overflow: "hidden" }}>
      <div style={{
        position: "absolute", width: 1920, height: 1080, transformOrigin: "top left",
        transform: `scale(${width / 1920})`,
        opacity: ease(t, 0, 1.1) * (1 - ease(t, 13.4, 14.96)),
        background: "radial-gradient(ellipse at 50% 39%, #104362 0%, #092039 35%, #030b19 75%)",
      }}>
        <svg width="1920" height="1080" style={{ position: "absolute" }}>
          {sparks.map(({ angle, depth, phase, color }, i) => {
            const gather = ease(t, 0.2 + depth, 3.1 + depth);
            const release = ease(t, 3.2 + depth, 7 + depth);
            const orbit = angle + gather * 1.65 + t * (0.025 + depth * 0.04);
            const r = (1 - gather) * (360 + 600 * depth) + 65 + depth * 180
              + release * (260 + 670 * depth);
            const x = 960 + Math.cos(orbit) * r * (1.65 - gather * 0.65 + release * 0.55);
            const y = 540 - settle * 145 + Math.sin(orbit) * r * (0.68 + 0.28 * gather);
            const radius = 0.8 + 2.2 * depth;
            return (
              <g key={i} opacity={(0.63 + 0.3 * Math.sin(t * 2 + phase)) * (1 - release * 0.45)} fill={color}>
                <circle cx={x} cy={y} r={radius * 3} opacity={0.09} />
                <circle cx={x} cy={y} r={radius} />
              </g>
            );
          })}
        </svg>
        {/* Der sichtbare Mittelpunkt der Vorlage liegt bei 55,1 % der Bildbreite. */}
        <div style={{
          position: "absolute", left: 960 - size * 0.551, top: 540 - 145 * settle - size / 2,
          width: size, height: size, opacity: reveal, transformOrigin: "55.1% 50%",
          transform: `scale(${0.66 + 0.34 * reveal})`,
          filter: "drop-shadow(0 12px 22px #010913) drop-shadow(0 0 30px #f9cb6338)",
        }}>
          <Img src={src} style={{ width: "100%", height: "100%", objectFit: "contain" }} />
          <AbsoluteFill style={{
            maskImage: `url("${src}")`, maskSize: "contain", maskRepeat: "no-repeat",
            maskPosition: "center", overflow: "hidden",
          }}>
            <AbsoluteFill style={{
              background: "linear-gradient(110deg, transparent 38%, #fff9debf 50%, transparent 62%)",
              transform: `translateX(${-100 + 200 * sweep}%)`,
            }} />
          </AbsoluteFill>
        </div>
        <div style={{
          position: "absolute", width: "100%", top: 635 + (1 - title) * 38,
          textAlign: "center", fontFamily: '"Supreme", "Segoe UI", sans-serif',
          fontWeight: 400, color: "#f6f9ff", opacity: title,
        }}>
          <div style={{ fontSize: Math.min(108,1370/(brand+accent).length), lineHeight: 1.2, letterSpacing: 2 }}>
            {brand}<span style={{ color }}>{accent}</span>
          </div>
          <div style={{
            height: 2, width: 730 * line, margin: "28px auto 34px",
            background: "linear-gradient(90deg, transparent, #59ddd8, #ffe0a2, transparent)",
          }} />
          <div style={{ fontSize: 34, letterSpacing: 2, color: "#c2e5ef", opacity: ease(t, 7, 8.4) }}>
            {subtitle}
          </div>
        </div>
      </div>
    </AbsoluteFill>
  );
};
