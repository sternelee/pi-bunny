// The ambience behind every screen: a persona-coloured gradient that
// cross-fades when the persona changes, and white star dust.
import { platform, safeArea, View } from "nsh";
import type { Accessor } from "nsh";
import { PERSONAS, type PersonaId } from "../theme";
import { alpha } from "./Mascot";

/**
 * How far the content sits below the very top. A phone keeps clear of the
 * system's cutout (Dynamic Island / punch hole); the desktop window's own
 * title bar already holds that space, so the content starts near the top.
 */
export function topInset(): number {
  return platform.desktop ? 8 : Math.max(12, safeArea().top);
}

export function Ambience(props: { persona: Accessor<PersonaId>; height?: number; strength?: number }) {
  const height = props.height ?? 560;
  const strength = props.strength ?? 1;
  return (
    <View style={{ position: "absolute", top: 0, left: 0, right: 0, height, pointerEvents: "none" }}>
      <Each of={PERSONAS} key={(p) => p.id}>
        {(item) => (
          <View
            style={{
              position: "absolute",
              top: 0,
              left: 0,
              right: 0,
              height,
              opacity: item().id === props.persona() ? strength : 0,
              transitionProperty: "opacity",
              transitionDuration: 720,
              transitionTimingFunction: "ease-in-out",
              overflow: "hidden",
              backgroundImage: `linear-gradient(180deg, ${alpha(item().top, 0.95)} 0%, ${alpha(item().top, 0.52)} 20%, ${alpha(item().soft, 0.4)} 54%, ${alpha(item().soft, 0)} 88%)`,
            }}
          >
            {/* nsh's radial gradients take shape keywords, not explicit radii:
                the top glow (ellipse 72% 40% at 50% 0%) is a 144% × 80% box at
                (-22%, -40%) whose closest-side ellipse is the same 72% × 40%. */}
            <View
              style={{
                position: "absolute",
                left: "-22%",
                top: "-40%",
                width: "144%",
                height: "80%",
                pointerEvents: "none",
                backgroundImage: `radial-gradient(closest-side, ${alpha(item().top, 0.34)} 0%, ${alpha(item().top, 0)} 80%)`,
              }}
            />
          </View>
        )}
      </Each>
      <Stars strength={strength} />
    </View>
  );
}

/** A field of white star dust, each mote on its own slow blink. */
function Stars(props: { strength: number }) {
  const motes = [
    { x: 8, y: 12, s: 2.2, d: 0 },
    { x: 21, y: 7, s: 1.6, d: 700 },
    { x: 33, y: 19, s: 2.6, d: 1500 },
    { x: 46, y: 9, s: 1.5, d: 320 },
    { x: 57, y: 15, s: 2.1, d: 2100 },
    { x: 68, y: 6, s: 1.8, d: 1100 },
    { x: 79, y: 17, s: 2.4, d: 480 },
    { x: 91, y: 10, s: 1.5, d: 1800 },
    { x: 14, y: 26, s: 1.7, d: 2600 },
    { x: 27, y: 31, s: 2.3, d: 900 },
    { x: 41, y: 24, s: 1.4, d: 1400 },
    { x: 63, y: 28, s: 1.9, d: 2200 },
    { x: 74, y: 33, s: 1.5, d: 260 },
    { x: 86, y: 25, s: 2.2, d: 1900 },
    { x: 5, y: 38, s: 1.4, d: 640 },
    { x: 94, y: 37, s: 1.6, d: 2400 },
  ];
  return (
    <View style={{ position: "absolute", top: 0, left: 0, right: 0, height: 360, opacity: props.strength }}>
      <Each of={motes} key={(m) => `${m.x}-${m.y}`}>
        {(mote) => (
          <View
            style={{
              position: "absolute",
              left: `${mote().x}%`,
              top: `${mote().y}%`,
              width: mote().s,
              height: mote().s,
              borderRadius: mote().s,
              backgroundColor: "#FFFFFF",
              opacity: 0.7,
              animationName: "pulse",
              animationDuration: 2600,
              animationDelay: mote().d,
              animationIterationCount: "infinite",
            }}
          />
        )}
      </Each>
    </View>
  );
}
