// Small geometric icons drawn with views: every stroke is a rounded bar, so
// they stay crisp at any size and take the colour they are given.
import { View } from "nsh";

export type IconName =
  | "plus"
  | "back"
  | "arrowUp"
  | "mic"
  | "more"
  | "check"
  | "close"
  | "plane"
  | "calendar"
  | "pencil"
  | "bubble"
  | "sparkle";

function bar(color: string, thickness: number, rotate: number, w: number, h: number) {
  return {
    width: w,
    height: h,
    borderRadius: thickness,
    backgroundColor: color,
    rotate: `${rotate}deg`,
  };
}

export function Icon(props: { name: IconName; size?: number; color?: string; weight?: number }) {
  const s = props.size ?? 18;
  const c = props.color ?? "#101625";
  const t = props.weight ?? s * 0.11;
  const box = { width: s, height: s, alignItems: "center", justifyContent: "center" } as const;

  const name = props.name;

  if (name === "plus") {
    return (
      <View style={box}>
        <View style={bar(c, t, 0, s * 0.62, t)} />
        <View style={{ ...bar(c, t, 90, s * 0.62, t), position: "absolute" }} />
      </View>
    );
  }
  if (name === "back") {
    return (
      <View style={box}>
        <View style={{ ...bar(c, t, 42, s * 0.5, t), position: "absolute", translate: [-s * 0.08, -s * 0.17] }} />
        <View style={{ ...bar(c, t, -42, s * 0.5, t), position: "absolute", translate: [-s * 0.08, s * 0.17] }} />
      </View>
    );
  }
  if (name === "arrowUp") {
    return (
      <View style={box}>
        <View style={{ ...bar(c, t, 0, t, s * 0.5), position: "absolute" }} />
        <View style={{ ...bar(c, t, 42, s * 0.34, t), position: "absolute", translate: [-s * 0.1, -s * 0.12] }} />
        <View style={{ ...bar(c, t, -42, s * 0.34, t), position: "absolute", translate: [s * 0.1, -s * 0.12] }} />
      </View>
    );
  }
  if (name === "mic") {
    return (
      <View style={box}>
        <View
          style={{
            position: "absolute",
            width: s * 0.3,
            height: s * 0.48,
            borderRadius: s,
            borderWidth: t,
            borderTopWidth: 0,
            borderColor: c,
            translate: [0, -s * 0.04],
          }}
        />
        <View style={{ position: "absolute", top: s * 0.08, width: s * 0.06, height: s * 0.5, borderRadius: t, backgroundColor: c }} />
        <View style={{ position: "absolute", top: s * 0.6, width: t, height: s * 0.16, backgroundColor: c }} />
        <View style={{ position: "absolute", top: s * 0.78, width: s * 0.32, height: t, borderRadius: t, backgroundColor: c }} />
      </View>
    );
  }
  if (name === "more") {
    return (
      <View style={{ ...box, flexDirection: "row", gap: s * 0.13 }}>
        <View style={{ width: t, height: t, borderRadius: t, backgroundColor: c }} />
        <View style={{ width: t, height: t, borderRadius: t, backgroundColor: c }} />
        <View style={{ width: t, height: t, borderRadius: t, backgroundColor: c }} />
      </View>
    );
  }
  if (name === "check") {
    return (
      <View style={box}>
        <View style={{ ...bar(c, t, 45, s * 0.34, t), position: "absolute", translate: [-s * 0.12, s * 0.14] }} />
        <View style={{ ...bar(c, t, -48, s * 0.6, t), position: "absolute", translate: [s * 0.1, -s * 0.04] }} />
      </View>
    );
  }
  if (name === "close") {
    return (
      <View style={box}>
        <View style={{ ...bar(c, t, 45, s * 0.66, t), position: "absolute" }} />
        <View style={{ ...bar(c, t, -45, s * 0.66, t), position: "absolute" }} />
      </View>
    );
  }
  if (name === "plane") {
    return (
      <View style={box}>
        <View style={{ ...bar(c, s * 0.1, 58, s * 0.84, s * 0.15), position: "absolute" }} />
        <View
          style={{
            ...bar(c, s * 0.08, 58, s * 0.4, s * 0.09),
            position: "absolute",
            translate: [-s * 0.16, -s * 0.16],
            borderRadius: s,
          }}
        />
        <View
          style={{
            ...bar(c, s * 0.08, 58, s * 0.3, s * 0.08),
            position: "absolute",
            translate: [s * 0.15, s * 0.16],
          }}
        />
      </View>
    );
  }
  if (name === "calendar") {
    return (
      <View style={{ ...box, justifyContent: "flex-start", paddingTop: s * 0.16 }}>
        <View style={{ width: s * 0.78, height: s * 0.72, borderRadius: s * 0.17, borderWidth: t * 0.85, borderColor: c }}>
          <View style={{ height: t * 0.85, backgroundColor: c }} />
          <View style={{ flexDirection: "row", gap: s * 0.13, paddingTop: s * 0.13, paddingLeft: s * 0.13 }}>
            <View style={{ width: t * 0.75, height: t * 0.75, borderRadius: s, backgroundColor: c }} />
            <View style={{ width: t * 0.75, height: t * 0.75, borderRadius: s, backgroundColor: c }} />
          </View>
        </View>
      </View>
    );
  }
  if (name === "pencil") {
    return (
      <View style={box}>
        <View style={{ ...bar(c, s * 0.13, 45, s * 0.6, s * 0.14), position: "absolute", translate: [s * 0.04, s * 0.04] }} />
        <View
          style={{
            position: "absolute",
            width: s * 0.15,
            height: s * 0.15,
            borderRadius: 2,
            backgroundColor: c,
            translate: [-s * 0.2, s * 0.2],
          }}
        />
      </View>
    );
  }
  if (name === "bubble") {
    return (
      <View style={box}>
        <View style={{ width: s * 0.7, height: s * 0.5, borderRadius: s * 0.25, borderWidth: t * 0.85, borderColor: c }} />
        <View
          style={{
            position: "absolute",
            bottom: s * 0.1,
            left: s * 0.15,
            width: s * 0.11,
            height: s * 0.11,
            backgroundColor: c,
            rotate: "45deg",
          }}
        />
      </View>
    );
  }
  return (
    <View style={box}>
      <View style={{ width: s * 0.28, height: s * 0.28, borderRadius: s, backgroundColor: c, rotate: "45deg" }} />
      <View
        style={{
          width: s * 0.15,
          height: s * 0.15,
          borderRadius: s,
          backgroundColor: c,
          rotate: "45deg",
          position: "absolute",
          translate: [s * 0.26, -s * 0.26],
        }}
      />
    </View>
  );
}

/** A pulsing dot: the AI's "working" light. */
export function PulseDot(props: { size: number; color: string }) {
  return (
    <View style={{ width: props.size * 2.4, height: props.size * 2.4, alignItems: "center", justifyContent: "center" }}>
      <View
        style={{
          position: "absolute",
          width: props.size * 2.4,
          height: props.size * 2.4,
          borderRadius: props.size,
          backgroundColor: props.color,
          opacity: 0.18,
          animationName: "pulse",
          animationDuration: 1400,
          animationIterationCount: "infinite",
        }}
      />
      <View style={{ width: props.size, height: props.size, borderRadius: props.size, backgroundColor: props.color }} />
    </View>
  );
}

/** The glowing caret at the end of a streaming reply. */
export function Cursor(props: { height: number; color: string }) {
  return (
    <View
      style={{
        width: props.height * 0.3,
        height: props.height * 0.82,
        borderRadius: props.height * 0.3,
        backgroundColor: props.color,
        marginLeft: props.height * 0.12,
        verticalAlign: "middle",
        animationName: "pulse",
        animationDuration: 850,
        animationIterationCount: "infinite",
      }}
    />
  );
}
