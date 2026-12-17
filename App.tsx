// Ledger — the app's entry. On a phone (iOS, Android) it fills the screen under
// the system cutout and gesture bar; on the desktop it fills the window, and the
// reading columns (greeting, chat, composer) are centred with a maximum width
// so nothing runs edge to edge on a wide display.
import { mount, platform, View } from "nsh";
import { BackHandler } from "nsh/mobile";
import { Window } from "nsh/desktop";
import { ChatView } from "./src/screens/ChatView";
import { GoalSheet } from "./src/screens/GoalSheet";
import { HomeView } from "./src/screens/HomeView";
import { createLedger } from "./src/store";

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
  // Every platform fills its surface: the phone the whole screen (keeping the
  // safe-area insets clear), the desktop the whole window. The screens centre
  // their own content columns, so a wide window reads well.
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

mount(() => (
  <Window
    id="main"
    title="Ledger"
    defaultSize={{ width: 1180, height: 860 }}
    defaultPosition="center"
    minSize={{ width: 420, height: 560 }}
  >
    <Ledger />
  </Window>
));
