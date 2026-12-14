// Ledger — the app's entry: the engine's window on desktop (framed as a
// phone), and the full screen on a mobile device.
import { mount, platform, View, windowSize } from "nsh";
import { BackHandler } from "nsh/mobile";
import { Window } from "nsh/desktop";
import { ChatView } from "./src/screens/ChatView";
import { GoalSheet } from "./src/screens/GoalSheet";
import { HomeView } from "./src/screens/HomeView";
import { createLedger } from "./src/store";
import { PHONE_H, PHONE_W } from "./src/theme";

function LedgerApp() {
  const store = createLedger();

  // On Android, back dismisses the keyboard first, then the goal sheet,
  // then returns home.
  BackHandler.on("press", () => {
    if (store.composerFocused()) {
      store.blurComposer();
      return true;
    }
    if (store.goalOpen()) {
      store.closeGoal();
      return true;
    }
    if (store.screen() === "chat") {
      store.goHome();
      return true;
    }
    return false;
  });

  return (
    <>
      <If when={store.screen() === "home"} else={<ChatView store={store} />}>
        <HomeView store={store} />
      </If>
      <GoalSheet store={store} />
    </>
  );
}

function Ledger() {
  if (!platform.desktop) {
    return (
      <View
        style={{
          flex: 1,
          backgroundColor: "#FFFFFF",
          paddingLeft: "env(safe-area-inset-left)",
          paddingRight: "env(safe-area-inset-right)",
        }}
      >
        <LedgerApp />
      </View>
    );
  }

  // On the desk, the phone keeps its 390 × 844 points and shrinks to fit.
  const scale = () => Math.min(1, (windowSize().width - 80) / 440, (windowSize().height - 64) / 890);
  return (
    <View
      style={{
        flex: 1,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: "#E8ECF3",
        backgroundImage:
          "radial-gradient(ellipse 80% 72% at 50% 0%, #FFFFFF 0%, #EFF2F8 44%, #DFE4EE 76%, #D3D9E5 100%)",
      }}
    >
      <View style={{ width: 440, height: 890, alignItems: "center", justifyContent: "center", scale: scale() }}>
        {/* The device. */}
        <View
          style={{
            width: PHONE_W + 20,
            height: PHONE_H + 20,
            borderRadius: 64,
            backgroundColor: "#080A0E",
            padding: 10,
            boxShadow: [
              { x: 0, y: 2, blur: 4, color: "#10162522" },
              { x: 0, y: 40, blur: 80, color: "#10162533" },
              { x: 0, y: 0, blur: 0, spread: 1, color: "#FFFFFF33", inset: true },
            ],
          }}
        >
          <View
            style={{
              flex: 1,
              borderRadius: 54,
              overflow: "hidden",
              backgroundColor: "#FFFFFF",
              position: "relative",
            }}
          >
            <LedgerApp />
          </View>
        </View>
      </View>
    </View>
  );
}

mount(() => (
  <Window
    id="main"
    title="Ledger"
    defaultSize={{ width: 980, height: 950 }}
    defaultPosition="center"
    minSize={{ width: 560, height: 620 }}
  >
    <Ledger />
  </Window>
));
