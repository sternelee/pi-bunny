// Saver, Coach, Chill and Planner: one soft 3D blob that changes colour and
// expression as the persona changes, drawn from views, gradients and blurs.
import { createMotion, effect, signal, View } from "nsh";
import type { Accessor } from "nsh";
import { personaOf, type PersonaId } from "../theme";

/** `#4BA3FF` at 30%: a tenth of 255 is 0x1a, so `alpha` is 0…1. */
export function alpha(hex: string, a: number): string {
  const n = Math.round(Math.max(0, Math.min(1, a)) * 255)
    .toString(16)
    .padStart(2, "0");
  return `${hex}${n}`;
}

export function Mascot(props: {
  persona: Accessor<PersonaId>;
  size: number;
  /** Changes each time a reply lands: it hops. */
  reaction?: Accessor<number>;
  /** Hovering in place, breathing. */
  idle?: boolean;
  /** Host-shell mood from the state stream: thinking / focused / happy_bounce / idle. */
  mood?: Accessor<string>;
}) {
  const p = () => personaOf(props.persona());
  const S = props.size;
  const blink = signal(false);

  // Every few seconds it blinks: a quick squash of the eyes.
  effect(() => {
    const id = setInterval(() => {
      blink.set(true);
      setTimeout(() => blink.set(false), 110);
    }, 4200);
    return () => clearInterval(id);
  });

  const bounce = createMotion();

  // A reaction to a reply: a hop, twice.
  if (props.reaction) {
    const reaction = props.reaction;
    let first = true;
    effect(() => {
      reaction();
      if (first) {
        first = false;
        return;
      }
      void bounce.play({
        duration: 620,
        keyframes: { translateY: [0, -10, 0, -4, 0], scaleY: [1, 1.06, 0.97, 1.02, 1] },
      });
    });
  }

  // The `mascot_mood` state event narrows the eyes while thinking or focused;
  // a blink still wins for a moment.
  const eyeOpen = () => {
    if (blink()) return 0.12;
    const m = props.mood ? props.mood() : "";
    if (m === "thinking") return 0.52;
    if (m === "focused") return 0.72;
    return 1;
  };

  const eyeStyle = () =>
    ({
      width: S * 0.072,
      height: S * 0.112,
      borderRadius: S,
      backgroundColor: "#16202F",
      scale: [1, eyeOpen()] as [number, number],
      transitionProperty: "transform",
      transitionDuration: 90,
      transitionTimingFunction: "ease-out",
    }) as const;

  return (
    <View style={{ width: S * 1.16, height: S * 1.16, alignItems: "center", justifyContent: "center" }}>
      {/* The haze it sits in. */}
      <View
        style={{
          position: "absolute",
          width: S * 1.16,
          height: S * 1.16,
          borderRadius: S,
          // nsh takes shape/size keywords (no explicit radii): closest-side on
          // this square view is the same 50% × 50% ellipse at its centre.
          backgroundImage: `radial-gradient(ellipse closest-side, ${alpha(p().color, 0.38)} 0%, ${alpha(p().color, 0.14)} 52%, ${alpha(p().color, 0)} 78%)`,
          opacity: 1,
          animationName: "pulse",
          animationDuration: 5600,
          animationIterationCount: "infinite",
        }}
      />

      {/* Its shadow on the ground. */}
      <View
        style={{
          position: "absolute",
          bottom: S * 0.02,
          width: S * 0.6,
          height: S * 0.1,
          borderRadius: S,
          backgroundColor: alpha(p().deep, 0.26),
          filter: "blur(7px)",
          opacity: 0.85,
        }}
      />

      <View style={{ ...bounce.style, alignItems: "center", justifyContent: "center" }}>
        <View
          style={{
            width: S * 0.84,
            height: S * 0.78,
            borderRadius: S * 0.42,
            backgroundColor: p().color,
            overflow: "hidden",
            boxShadow: [
              { x: 0, y: S * 0.14, blur: S * 0.22, color: alpha(p().deep, 0.42) },
              { x: 0, y: -S * 0.03, blur: S * 0.06, color: "#FFFFFF66", inset: true },
            ],
            alignItems: "center",
            justifyContent: "center",
            transitionProperty: "all",
            transitionDuration: 620,
            transitionTimingFunction: "ease-in-out",
          }}
        >
          {/* The blob's shading, as layer boxes: nsh's radial-gradient takes
              shape/size keywords, not explicit radii, so each glow is a box
              of 2× its radii placed at centre − radii, where closest-side is
              exactly the ellipse the original `ellipse rx ry at cx cy` named. */}
          {/* A darker rim, so the blob sits in front of the sky. (100% 100% at 50% 46%) */}
          <View
            style={{
              position: "absolute",
              left: "-50%",
              top: "-54%",
              width: "200%",
              height: "200%",
              pointerEvents: "none",
              backgroundImage: `radial-gradient(closest-side, ${alpha(p().deep, 0)} 50%, ${alpha(p().deep, 0.5)} 100%)`,
            }}
          />
          {/* The ground's shade below. (74% 64% at 66% 102%) */}
          <View
            style={{
              position: "absolute",
              left: "-8%",
              top: "38%",
              width: "148%",
              height: "128%",
              pointerEvents: "none",
              backgroundImage: `radial-gradient(closest-side, ${alpha(p().deep, 0.66)} 0%, ${alpha(p().deep, 0)} 68%)`,
            }}
          />
          {/* The sheen a balloon has on its upper half. (74% 52% at 38% 26%) */}
          <View
            style={{
              position: "absolute",
              left: "-36%",
              top: "-26%",
              width: "148%",
              height: "104%",
              pointerEvents: "none",
              backgroundImage: `radial-gradient(closest-side, rgba(255,255,255,0.3) 0%, rgba(255,255,255,0) 72%)`,
            }}
          />
          {/* A glint, small and hot. (30% 22% at 30% 19%) */}
          <View
            style={{
              position: "absolute",
              left: "0%",
              top: "-3%",
              width: "60%",
              height: "44%",
              pointerEvents: "none",
              backgroundImage: `radial-gradient(closest-side, rgba(255,255,255,0.94) 0%, rgba(255,255,255,0.4) 42%, rgba(255,255,255,0) 76%)`,
            }}
          />

          {/* The glint that makes it look wet. */}
          <View
            style={{
              position: "absolute",
              top: S * 0.1,
              left: S * 0.14,
              width: S * 0.26,
              height: S * 0.16,
              borderRadius: S,
              backgroundImage: "radial-gradient(closest-side, rgba(255,255,255,0.95), rgba(255,255,255,0))",
              rotate: "-24deg",
            }}
          />

          {/* Blush: Chill's. */}
          <View
            style={{
              position: "absolute",
              top: S * 0.3,
              left: S * 0.06,
              width: S * 0.15,
              height: S * 0.09,
              borderRadius: S,
              backgroundColor: "#FF7F8F",
              opacity: p().mood === "calm" ? 0.42 : 0,
              filter: "blur(3px)",
              transitionProperty: "opacity",
              transitionDuration: 400,
            }}
          />
          <View
            style={{
              position: "absolute",
              top: S * 0.3,
              right: S * 0.06,
              width: S * 0.15,
              height: S * 0.09,
              borderRadius: S,
              backgroundColor: "#FF7F8F",
              opacity: p().mood === "calm" ? 0.42 : 0,
              filter: "blur(3px)",
              transitionProperty: "opacity",
              transitionDuration: 400,
            }}
          />

          {/* Brows: Coach's. */}
          <View style={{ position: "absolute", top: S * 0.18, flexDirection: "row", gap: S * 0.1 }}>
            <View
              style={{
                width: S * 0.105,
                height: S * 0.026,
                borderRadius: S,
                backgroundColor: alpha("#3A1B1B", 0.75),
                rotate: "16deg",
                opacity: p().mood === "firm" ? 1 : 0,
                transitionProperty: "opacity",
                transitionDuration: 300,
              }}
            />
            <View
              style={{
                width: S * 0.105,
                height: S * 0.026,
                borderRadius: S,
                backgroundColor: alpha("#3A1B1B", 0.75),
                rotate: "-16deg",
                opacity: p().mood === "firm" ? 1 : 0,
                transitionProperty: "opacity",
                transitionDuration: 300,
              }}
            />
          </View>

          {/* Eyes. */}
          <View style={{ position: "absolute", top: S * 0.27, flexDirection: "row", gap: S * 0.115 }}>
            <View style={eyeStyle()}>
              <View
                style={{
                  position: "absolute",
                  top: S * 0.018,
                  right: S * 0.014,
                  width: S * 0.022,
                  height: S * 0.022,
                  borderRadius: S,
                  backgroundColor: "#FFFFFF",
                  opacity: 0.9,
                }}
              />
            </View>
            <View style={eyeStyle()}>
              <View
                style={{
                  position: "absolute",
                  top: S * 0.018,
                  right: S * 0.014,
                  width: S * 0.022,
                  height: S * 0.022,
                  borderRadius: S,
                  backgroundColor: "#FFFFFF",
                  opacity: 0.9,
                }}
              />
            </View>
          </View>

          {/* Glasses: Planner's. */}
          <View
            style={{
              position: "absolute",
              top: S * 0.245,
              flexDirection: "row",
              alignItems: "center",
              gap: 0,
              opacity: p().mood === "plan" ? 1 : 0,
              transitionProperty: "opacity",
              transitionDuration: 300,
            }}
          >
            <View
              style={{
                width: S * 0.155,
                height: S * 0.155,
                borderRadius: S,
                borderWidth: Math.max(1.6, S * 0.016),
                borderColor: "#131B28",
              }}
            />
            <View style={{ width: S * 0.05, height: Math.max(1.4, S * 0.014), backgroundColor: "#131B28" }} />
            <View
              style={{
                width: S * 0.155,
                height: S * 0.155,
                borderRadius: S,
                borderWidth: Math.max(1.6, S * 0.016),
                borderColor: "#131B28",
              }}
            />
          </View>

          {/* Mouth. */}
          <View style={{ position: "absolute", top: S * 0.45, alignItems: "center" }}>
            <View
              style={{
                width: S * 0.072,
                height: S * 0.04,
                borderRadius: S,
                backgroundColor: alpha("#20293A", 0.8),
                borderBottomLeftRadius: S,
                borderBottomRightRadius: S,
              }}
            />
          </View>
        </View>
      </View>

      {/* Sparkles around the firm one. */}
      <View
        style={{
          position: "absolute",
          top: S * 0.06,
          right: S * 0.08,
          opacity: p().mood === "firm" ? 0.9 : 0,
          transitionProperty: "opacity",
          transitionDuration: 400,
        }}
      >
        <View style={{ width: S * 0.035, height: S * 0.035, borderRadius: S, backgroundColor: "#FFFFFF", rotate: "45deg" }} />
      </View>
      <View
        style={{
          position: "absolute",
          bottom: S * 0.16,
          left: S * 0.04,
          opacity: p().mood === "firm" || p().mood === "plan" ? 0.75 : 0,
          transitionProperty: "opacity",
          transitionDuration: 400,
        }}
      >
        <View style={{ width: S * 0.022, height: S * 0.022, borderRadius: S, backgroundColor: "#FFFFFF", rotate: "45deg" }} />
      </View>
    </View>
  );
}
