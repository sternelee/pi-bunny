// The home screen: the mascot in its haze, the greeting, and the composer.
// When the composer takes focus and the keyboard rises, the greeting steps
// aside and the mascot shrinks and lifts so the field stays in reach.
import { createAnimatedValue, createMotion, Easing, effect, keyboardFrame, Text, View } from "nsh";
import { Ambience, topInset } from "../components/Ambience";
import { Composer } from "../components/Composer";
import { Mascot } from "../components/Mascot";
import { DockHandle, PersonaDock } from "../components/PersonaDock";
import type { LedgerStore } from "../store";
import { ink, inkSoft, personaOf } from "../theme";

export function HomeView(props: { store: LedgerStore }) {
  const store = props.store;
  const speaker = () => personaOf(store.persona());
  const compact = () => store.composerFocused();
  let sawSoftKeyboard = false;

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
            <Mascot persona={store.persona} size={188} idle />
          </View>
        </View>

        <View
          testID="greeting"
          onPress={() => store.blurComposer()}
          style={{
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

        <View style={{ height: 18 }} />
        <View style={composer.style} testID="composer">
          <Composer store={store} persona={store.persona} compact={compact()} />
        </View>
      </View>

      <PersonaDock persona={store.persona} open={store.dockOpen} onPick={store.switchPersona} />
      <DockHandle open={store.dockOpen} onPress={store.toggleDock} />
    </View>
  );
}
