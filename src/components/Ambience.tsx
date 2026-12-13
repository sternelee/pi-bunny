// The ambience behind every screen: a persona-coloured gradient that
// cross-fades when the persona changes, white star dust, and the status bar
// the phone frame wears.
import { Text, View } from "nsh";
import type { Accessor } from "nsh";
import { PERSONAS, type PersonaId } from "../theme";
import { alpha } from "./Mascot";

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
              backgroundImage: [
                `radial-gradient(ellipse 72% 40% at 50% 0%, ${alpha(item().top, 0.34)} 0%, ${alpha(item().top, 0)} 80%)`,
                `linear-gradient(180deg, ${alpha(item().top, 0.95)} 0%, ${alpha(item().top, 0.52)} 20%, ${alpha(item().soft, 0.4)} 54%, ${alpha(item().soft, 0)} 88%)`,
              ].join(", "),
            }}
          />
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

function SignalBars(props: { color: string }) {
  const heights = [4, 6.5, 9, 11.5];
  return (
    <View style={{ flexDirection: "row", alignItems: "flex-end", gap: 1.6 }}>
      <Each of={heights}>
        {(h) => <View style={{ width: 2.6, height: h(), borderRadius: 1, backgroundColor: props.color }} />}
      </Each>
    </View>
  );
}

function Wifi(props: { color: string }) {
  return (
    <View style={{ width: 15, height: 11, alignItems: "center", justifyContent: "flex-end" }}>
      <View
        style={{
          position: "absolute",
          top: 0,
          width: 15,
          height: 15,
          borderRadius: 15,
          borderTopWidth: 2,
          borderLeftWidth: 2,
          borderRightWidth: 2,
          borderColor: props.color,
          rotate: "45deg",
          opacity: 0.95,
        }}
      />
      <View style={{ width: 3.4, height: 3.4, borderRadius: 3.4, backgroundColor: props.color }} />
    </View>
  );
}

function Battery(props: { color: string }) {
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 1.5 }}>
      <View
        style={{
          width: 22,
          height: 11,
          borderRadius: 3.4,
          borderWidth: 1.2,
          borderColor: `${props.color}99`,
          padding: 1.4,
        }}
      >
        <View style={{ flex: 1, borderRadius: 2, backgroundColor: props.color, width: "78%" }} />
      </View>
      <View style={{ width: 1.6, height: 4, borderRadius: 1, backgroundColor: `${props.color}77` }} />
    </View>
  );
}

export function StatusBar() {
  const color = "#101625";
  return (
    <View
      style={{
        height: 54,
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
        paddingLeft: 30,
        paddingRight: 26,
        paddingTop: 6,
      }}
    >
      <Text style={{ fontSize: 15, fontWeight: "700", color, letterSpacing: -0.2, fontVariant: ["tabular-nums"] }}>
        9:41
      </Text>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
        <SignalBars color={color} />
        <Wifi color={color} />
        <Battery color={color} />
      </View>
    </View>
  );
}

/** The pill of the Dynamic Island, above the chat header. */
export function Island() {
  return (
    <View
      style={{
        position: "absolute",
        top: 11,
        alignSelf: "center",
        width: 112,
        height: 32,
        borderRadius: 20,
        backgroundColor: "#080A0E",
        zIndex: 40,
        boxShadow: [{ x: 0, y: 2, blur: 10, color: "#00000055" }],
      }}
    />
  );
}
