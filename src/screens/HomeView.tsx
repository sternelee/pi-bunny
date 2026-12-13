// The home screen: the mascot in its haze, the greeting, and the composer.
import { createMotion, effect, Text, View } from "nsh";
import { Ambience, topInset } from "../components/Ambience";
import { Composer } from "../components/Composer";
import { Mascot } from "../components/Mascot";
import { DockHandle, PersonaDock } from "../components/PersonaDock";
import type { LedgerStore } from "../store";
import { ink, inkSoft, personaOf } from "../theme";

export function HomeView(props: { store: LedgerStore }) {
  const store = props.store;
  const speaker = () => personaOf(store.persona());

  const mascot = createMotion({ enter: "popIn" });
  const title = createMotion({ enter: "fadeInUp", delay: 80 });
  const subtitle = createMotion({ enter: "fadeInUp", delay: 160 });
  const composer = createMotion({ enter: "fadeInUp", delay: 240 });

  // A new persona drops its line in again.
  effect(() => {
    store.persona();
    void subtitle.play("fadeInUp");
    void mascot.play({ duration: 620, keyframes: { scaleX: [1, 1.06, 0.98, 1], scaleY: [1, 0.94, 1.03, 1] } });
  });

  return (
    <View style={{ flex: 1, position: "relative", backgroundColor: "#FFFFFF" }}>
      <Ambience persona={store.persona} height={540} />

      <View style={{ flex: 1, zIndex: 2 }}>
        <View style={{ height: topInset() }} />

        <View style={{ flex: 1, alignItems: "center", justifyContent: "center", paddingBottom: 8 }} testID="mascot-area">
          <View style={mascot.style} testID="mascot">
            <Mascot persona={store.persona} size={188} idle />
          </View>
        </View>

        <View style={{ paddingHorizontal: 26, paddingTop: 8 }} testID="greeting">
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
          <Composer store={store} persona={store.persona} />
        </View>
      </View>

      <PersonaDock persona={store.persona} open={store.dockOpen} onPick={store.switchPersona} />
      <DockHandle open={store.dockOpen} onPress={store.toggleDock} />
    </View>
  );
}
