// The persona switcher: a dark dock that slides out of the right edge with
// the four assistants' faces.
import { Text, View } from "nsh";
import type { Accessor, Signal } from "nsh";
import { PERSONAS, type PersonaId } from "../theme";
import { alpha } from "./Mascot";

function MiniFace(props: { color: string; deep: string }) {
  return (
    <View style={{ width: 30, height: 27, alignItems: "center", justifyContent: "center" }}>
      <View
        style={{
          width: 30,
          height: 27,
          borderRadius: 15,
          backgroundColor: props.color,
          overflow: "hidden",
          alignItems: "center",
          justifyContent: "center",
          flexDirection: "row",
          gap: 4.6,
          boxShadow: [{ x: 0, y: 4, blur: 8, color: alpha(props.deep, 0.35) }],
        }}
      >
        {/* nsh radial gradients take shape keywords, not explicit radii: each
            glow is a box of 2× its radii at centre − radii, whose closest-side
            ellipse is the original `ellipse rx ry at cx cy`. */}
        {/* The ground's shade. (78% 62% at 70% 100%) */}
        <View
          style={{
            position: "absolute",
            left: "-8%",
            top: "38%",
            width: "156%",
            height: "124%",
            pointerEvents: "none",
            backgroundImage: `radial-gradient(closest-side, ${alpha(props.deep, 0.55)} 0%, ${alpha(props.deep, 0)} 68%)`,
          }}
        />
        {/* The glint. (68% 58% at 32% 22%) */}
        <View
          style={{
            position: "absolute",
            left: "-36%",
            top: "-36%",
            width: "136%",
            height: "116%",
            pointerEvents: "none",
            backgroundImage: `radial-gradient(closest-side, rgba(255,255,255,0.88) 0%, rgba(255,255,255,0.34) 34%, rgba(255,255,255,0) 68%)`,
          }}
        />
        <View style={{ width: 3.4, height: 5, borderRadius: 3, backgroundColor: "#16202F" }} />
        <View style={{ width: 3.4, height: 5, borderRadius: 3, backgroundColor: "#16202F" }} />
      </View>
    </View>
  );
}

export function PersonaDock(props: {
  persona: Signal<PersonaId>;
  open: Accessor<boolean>;
  onPick: (id: PersonaId) => void;
  /** Its distance from the right edge (the desktop keeps it beside the content). */
  edge?: Accessor<number>;
}) {
  return (
    <View
      style={{
        position: "absolute",
        right: props.edge ? props.edge() : 10,
        top: 214,
        width: 68,
        paddingVertical: 8,
        paddingHorizontal: 6,
        borderRadius: 30,
        backgroundColor: "rgba(11,16,24,0.80)",
        backdropFilter: "blur(22px)",
        borderWidth: 1,
        borderColor: "rgba(255,255,255,0.10)",
        gap: 4,
        zIndex: 30,
        translate: props.open() ? [0, 0] : [88, 0],
        opacity: props.open() ? 1 : 0,
        transitionProperty: "all",
        transitionDuration: 460,
        transitionTimingFunction: "spring(420, 34)",
        boxShadow: [{ x: 0, y: 14, blur: 34, color: "#0B122033" }],
      }}
      testID="dock"
    >
      <Each of={PERSONAS} key={(p) => p.id}>
        {(item) => (
          <View
            onPress={() => props.onPick(item().id)}
            role="button"
            accessibilityLabel={item().name}
            accessibilityState={{ selected: item().id === props.persona() }}
            style={{
              height: 66,
              borderRadius: 23,
              alignItems: "center",
              justifyContent: "center",
              gap: 4,
              backgroundColor: item().id === props.persona() ? "rgba(255,255,255,0.14)" : "transparent",
              transitionProperty: "all",
              transitionDuration: 300,
            }}
            activeStyle={{ scale: 0.94, opacity: 0.8 }}
          >
            <MiniFace color={item().color} deep={item().deep} />
            <Text
              style={{
                fontSize: 9.5,
                fontWeight: item().id === props.persona() ? "700" : "500",
                color: item().id === props.persona() ? "#FFFFFF" : "rgba(255,255,255,0.56)",
                letterSpacing: 0.1,
              }}
            >
              {item().name}
            </Text>
          </View>
        )}
      </Each>
    </View>
  );
}

/** The little tab at the edge that brings the dock back. */
export function DockHandle(props: { open: Accessor<boolean>; onPress: () => void; edge?: Accessor<number> }) {
  return (
    <View
      onPress={props.onPress}
      style={{
        position: "absolute",
        right: props.edge ? props.edge() : 0,
        top: 236,
        width: 26,
        height: 52,
        alignItems: "flex-end",
        justifyContent: "center",
        opacity: props.open() ? 0 : 1,
        transitionProperty: "opacity",
        transitionDuration: 320,
        zIndex: 20,
      }}
    >
      <View
        style={{
          width: 5,
          height: 40,
          borderTopLeftRadius: 4,
          borderBottomLeftRadius: 4,
          backgroundColor: "rgba(16,22,32,0.22)",
        }}
      />
    </View>
  );
}
