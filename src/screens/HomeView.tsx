// The home screen: the mascot in its haze, the greeting, and the composer.
// When the composer takes focus and the keyboard rises, the greeting steps
// aside and the mascot shrinks and lifts so the field stays in reach.
import { createAnimatedValue, createMotion, Easing, effect, keyboardFrame, platform, Text, View, windowSize } from "nsh";
import { Ambience, topInset } from "../components/Ambience";
import { Composer } from "../components/Composer";
import { Mascot } from "../components/Mascot";
import { DockHandle, PersonaDock } from "../components/PersonaDock";
import type { LedgerStore } from "../store";
import { ink, inkSoft, personaOf } from "../theme";

/** The home's reading column (greeting, composer) and where the dock sits beside it. */
const HOME_MAX = 640;
const RAIL = 92;

/** The engine switch: on = rpi agent (the configured model), off = demo script. */
function AgentPill(props: { store: LedgerStore }) {
  const store = props.store;
  return (
    <View
      onPress={() => store.toggleAgent()}
      role="button"
      accessibilityLabel="Agent mode"
      testID="agent-mode"
      style={{
        position: "absolute",
        top: topInset() + 12,
        right: platform.desktop ? 24 : 16,
        flexDirection: "row",
        alignItems: "center",
        gap: 6,
        paddingHorizontal: 12,
        paddingVertical: 7,
        borderRadius: 999,
        backgroundColor: "rgba(255,255,255,0.74)",
        borderWidth: 1,
        borderColor: "rgba(255,255,255,0.92)",
        boxShadow: [{ x: 0, y: 6, blur: 16, color: "#0B122018" }],
        zIndex: 15,
      }}
      activeStyle={{ scale: 0.96, opacity: 0.85 }}
    >
      <View
        style={{
          width: 7,
          height: 7,
          borderRadius: 7,
          backgroundColor: store.agentOn() ? "#3BB273" : "#A2AAB8",
        }}
      />
      <Text style={{ fontSize: 11.5, fontWeight: "600", color: ink, letterSpacing: -0.1 }}>
        {store.agentOn() ? store.modelLabel() || "Agent" : "Demo script"}
      </Text>
    </View>
  );
}

export function HomeView(props: { store: LedgerStore }) {
  const store = props.store;
  const speaker = () => personaOf(store.persona());
  const compact = () => store.composerFocused();
  let sawSoftKeyboard = false;

  // On a wide desktop window the persona rail sits just outside the reading
  // column (68pt wide + a 12pt gap); a phone keeps it at the screen edge.
  const railEdge = () =>
    platform.desktop ? Math.max(10, (windowSize().width - HOME_MAX) / 2 - RAIL + 12) : 10;

  const mascot = createMotion({ enter: "popIn" });
  const title = createMotion({ enter: "fadeInUp", delay: 80 });
  const subtitle = createMotion({ enter: "fadeInUp", delay: 160 });
  const composer = createMotion({ enter: "fadeInUp", delay: 240 });
  const lift = createAnimatedValue(0);

  // A new persona drops its line in again.
  effect(() => {
    store.persona();
    void subtitle.play("fadeInUp");
    void mascot.play({ duration: 620, keyframes: { scaleX: [1, 1.06, 0.98, 1], scaleY: [1, 0.94, 1.03, 1] } });
  });

  // When a soft keyboard that was up finishes hiding (back button, swipe),
  // clear the lingering field focus so the full layout returns. A focus
  // with no soft keyboard (hardware keyboard) never sets sawSoftKeyboard.
  effect(() => {
    const height = keyboardFrame().height;
    if (height > 0) {
      sawSoftKeyboard = true;
    } else if (sawSoftKeyboard) {
      sawSoftKeyboard = false;
      store.blurComposer();
    }
  });

  // Timed with the keyboard itself when its height drives the change.
  effect(() => {
    const duration = keyboardFrame().duration || 300;
    void lift.timing(compact() ? 1 : 0, { duration, easing: Easing.inOut(Easing.cubic) });
  });

  return (
    <View style={{ flex: 1, position: "relative", backgroundColor: "#FFFFFF" }}>
      <Ambience persona={store.persona} height={540} />
      {/* Overlays that belong beside the reading column keep to it on a wide
          window instead of drifting to the screen edge. */}
      <View
        style={{
          position: "absolute",
          top: 0,
          left: 0,
          right: 0,
          height: 120,
          alignItems: "center",
          pointerEvents: "box-none",
          zIndex: 20,
        }}
      >
        <View style={{ width: "100%", maxWidth: HOME_MAX, flex: 1, pointerEvents: "box-none" }}>
          <AgentPill store={store} />
        </View>
      </View>

      <View style={{ flex: 1, zIndex: 2 }}>
        <View style={{ height: topInset() }} />

        <View
          style={{ flex: 1, alignItems: "center", justifyContent: "center", paddingBottom: 8 }}
          testID="mascot-area"
          onPress={() => store.blurComposer()}
        >
          <View
            style={{
              ...mascot.style,
              transform: [
                ...mascot.transform,
                { translateY: lift.mul(-36) },
                { scaleX: lift.interpolate({ inputRange: [0, 1], outputRange: [1, 0.56] }) },
                { scaleY: lift.interpolate({ inputRange: [0, 1], outputRange: [1, 0.56] }) },
              ],
            }}
            testID="mascot"
          >
            <Mascot persona={store.persona} size={188} idle mood={store.mascotMood} />
          </View>
        </View>

        <View style={{ alignItems: "center" }}>
        <View
          testID="greeting"
          onPress={() => store.blurComposer()}
          style={{
            width: "100%",
            maxWidth: HOME_MAX,
            paddingHorizontal: 26,
            paddingTop: 8,
            opacity: lift.interpolate({ inputRange: [0, 0.7, 1], outputRange: [1, 0, 0] }),
            translate: [0, lift.mul(-10)],
            visibility: compact() ? "hidden" : "visible",
          }}
        >
          <View style={title.style}>
            <Text style={{ fontSize: 36, fontWeight: "700", color: ink, letterSpacing: -1.3, lineHeight: 42 }}>
              Hi, Elo
            </Text>
          </View>
          <View style={{ ...subtitle.style, marginTop: 10, minHeight: 74 }}>
            <Text style={{ fontSize: 16.5, lineHeight: 24, color: inkSoft, letterSpacing: -0.15, maxWidth: 316 }}>
              {speaker().blurb}
            </Text>
          </View>
        </View>

        </View>

        <View style={{ height: 18 }} />
        <View style={{ alignItems: "center" }}>
          <View style={{ ...composer.style, width: "100%", maxWidth: HOME_MAX }} testID="composer">
            <Composer store={store} persona={store.persona} compact={compact()} />
          </View>
        </View>
      </View>

      <PersonaDock
        persona={store.persona}
        open={store.dockOpen}
        onPick={store.switchPersona}
        edge={railEdge}
      />
      <DockHandle open={store.dockOpen} onPress={store.toggleDock} edge={() => Math.max(0, railEdge() - 10)} />
    </View>
  );
}
