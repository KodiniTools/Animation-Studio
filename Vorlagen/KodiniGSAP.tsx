import { gsap } from "gsap";
import { AbsoluteFill, Img, staticFile, useCurrentFrame, useVideoConfig } from "remotion";

// KodiniGSAP | 1920 × 1080 | 450 Frames bei 30 fps
// GSAP berechnet den Verlauf, Remotion liefert die Zeit für jedes Einzelbild.
const glide = gsap.parseEase("power3.inOut");
const arrive = gsap.parseEase("power3.out");

const cyan = "#68ece6";
const logo = staticFile("kodini-logo.png");
const categories = ["Audio", "Video", "Bilder", "Dokumente"];
const icons = [
  "M3 16v4M9 10v16M15 3v30M21 8v20M27 13v10M33 16v4",
  "M4 6h28v24H4z M15 12l9 6-9 6z",
  "M3 5h30v26H3z M4 26l9-10 7 7 5-5 8 8 M24 11a2 2 0 1 0 0.01 0",
  "M7 2h14l8 8v24H7z M21 2v9h8 M12 18h12 M12 24h9",
];

export const KodiniGSAP = ({title,accent,domain,subtitle,color,speed}:any) => {
  const gold = color; const { fps, width } = useVideoConfig();
  const t = useCurrentFrame() * 15 / (useVideoConfig().durationInFrames - 1);
  const progress = (start: number, duration: number, ease = glide) =>
    ease(Math.min(1, Math.max(0, (t - start) / duration)));
  const open = progress(1.15, 1.65);
  const lift = progress(3.25, 1.6);
  const zoom = 1 + 0.047 * progress(5, 8.6);
  const sweep = progress(4.9, 1.7);
  const finish = progress(10.15, 1.15);
  const size = 650 - 185 * lift;
  const y = 540 - 213 * lift;
  const radius = 287 - 80 * lift;
  const visibility = progress(0, 0.6) * (1 - progress(13.75, 1.2));

  return (
    <AbsoluteFill style={{ backgroundColor: "#020811", overflow: "hidden" }}>
      <div style={{
        position: "absolute", width: 1920, height: 1080, transformOrigin: "top left",
        transform: `scale(${width / 1920})`, opacity: visibility,
        fontFamily: '"Supreme", "Segoe UI", Arial, sans-serif', fontWeight: 400,
        background: "radial-gradient(ellipse at 49% 36%, #114260, #081c34 49%, #020814 96%)",
      }}>
        <AbsoluteFill style={{ transform: `scale(${zoom})` }}>
          <svg width="1920" height="1080" style={{ position: "absolute" }} fill="none">
            <defs>
              {[gold, cyan].map((color, i) => (
                <linearGradient key={color} id={`kodiniTrail${i}`} x1="0%" x2="100%">
                  <stop stopColor={color} stopOpacity="0" />
                  <stop offset="80%" stopColor={color} />
                  <stop offset="100%" stopColor="#fffce8" />
                </linearGradient>
              ))}
            </defs>
            {[0, 1].map((i) => (
              <g key={i} transform={i ? "translate(1920 1080) rotate(180)" : undefined}>
                {Array.from({ length: 9 }, (_, j) => {
                  const p = progress(0.04 * j, 2.6);
                  const dy = 35 * j + 38 * Math.sin(t * 0.72 + j * 0.32);
                  return (
                    <path key={j} d={`M-30 ${260 + dy} C490 ${-80 + dy} 670 540 960 540 S1510 ${1110 - dy} 1980 ${720 - dy}`}
                      pathLength={1} stroke={`url(#kodiniTrail${i})`}
                      strokeDasharray="0.46 1.6" strokeDashoffset={0.46 - 1.46 * p}
                      strokeWidth={j === 0 ? 3 : 1.4} opacity={1 - j * 0.09} />
                  );
                })}
              </g>
            ))}
            {[0, 1].map((i) => (
              <circle key={i} cx="960" cy={y} r={radius + 11 * i}
                stroke={i ? cyan : gold} strokeWidth={i ? 1 : 2} pathLength={1}
                strokeDasharray={`${0.43 * open} 1`}
                opacity={open * (1 - 0.8 * lift)}
                transform={`rotate(${180 * i + 155 * open + t * 12} 960 ${y})`} />
            ))}
          </svg>
          <div style={{
            position: "absolute", width: size, height: size, top: y - size / 2,
            left: 960 - 0.551 * size, transformOrigin: "55.1% 50%",
            transform: `scale(${0.65 + 0.35 * open})`,
            clipPath: `inset(0 ${(1 - open) * 50}% 0 ${(1 - open) * 50}%)`,
            opacity: open,
          }}>
            <Img src={logo} style={{ width: "100%", height: "100%", objectFit: "contain",
              filter: "drop-shadow(0 10px 15px #010c1a)" }} />
            <AbsoluteFill style={{ maskImage: `url("${logo}")`, maskSize: "contain",
              maskPosition: "center", maskRepeat: "no-repeat" }}>
              <AbsoluteFill style={{
                background: "linear-gradient(115deg, transparent 38%, #fffbe9cf 50%, transparent 62%)",
                transform: `translateX(${sweep * 200 - 100}%)`,
              }} />
            </AbsoluteFill>
          </div>
          <div style={{ position: "absolute", top: 548, width: "100%", textAlign: "center",
            fontSize: Math.min(118, 1370/(title+accent).length),whiteSpace:"pre", lineHeight: 1.2, letterSpacing: 1, overflow: "hidden" }}>
            {Array.from(String(title+accent)).map((char, i) => {
              const p = progress(3.85 + 0.105 * i, 1.05, arrive);
              return <span key={i} style={{
                display: "inline-block", color: i < Array.from(title).length ? "#f4fbff" : color, opacity: p,
                transform: `translateY(${135 * (1 - p)}px) rotate(${(1 - p) * 9}deg)`,
              }}>{char}</span>;
            })}
          </div>
          <div style={{ position: "absolute", top: 733, left: 360, width: 1200, height: 2,
            background: "linear-gradient(90deg, transparent, #65e7ed, #ffda8c, transparent)",
            transform: `scaleX(${progress(5.1, 1.5) * (1 - finish * 0.32)})` }} />
          <div style={{ position: "absolute", top: 796, width: "100%", display: "flex",
            justifyContent: "center", gap: 64, fontSize: 39, color: "#e2f5fe" }}>
            {categories.map((label, i) => {
              const p = progress(6.05 + i * 0.38, 0.95, arrive);
              const exit = progress(9.75 + i * 0.12, 0.72);
              return (
                <div key={label} style={{ display: "flex", alignItems: "center", gap: 16,
                  opacity: p * (1 - exit), transform: `translateY(${48 * (1 - p - exit)}px)` }}>
                  <svg width="40" height="40" viewBox="0 0 36 36" fill="none"
                    stroke={i % 2 ? gold : cyan} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round">
                    <path d={icons[i]} />
                  </svg>
                  {label}
                </div>
              );
            })}
          </div>
          <div style={{ position: "absolute", top: 782, width: "100%", textAlign: "center",
            color: cyan, fontSize: 48, letterSpacing: 3, opacity: finish,
            transform: `translateY(${30 * (1 - finish)}px)` }}>
            {domain}
            <div style={{ marginTop: 19, color: "#d9e7f5", fontSize: 30, letterSpacing: 1,
              opacity: progress(11, 0.9) }}>{subtitle}</div>
          </div>
        </AbsoluteFill>
      </div>
    </AbsoluteFill>
  );
};
