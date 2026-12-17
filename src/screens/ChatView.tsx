// The conversation: a glass header with the mascot, the message stream, and
// the compact composer.
import { createMotion, effect, Scroll, signal, Text, View, type ScrollRef } from "nsh";
import type { JSX } from "nsh";
import { Ambience, topInset } from "../components/Ambience";
import { Composer } from "../components/Composer";
import { Cursor, Icon, PulseDot } from "../components/icons";
import { Mascot } from "../components/Mascot";
import { MoneyCard } from "../components/MoneyCard";
import { TravelCard } from "../components/TravelCard";
import { A2uiSurface } from "../a2ui";
import { A2UI_SESSION, type LedgerStore, type Msg } from "../store";
import { bubble, ink, inkSoft } from "../theme";

/** The chat's reading column: messages, header controls and composer align to it. */
const CHAT_MAX = 680;

function fadeUp(delay = 0) {
  return createMotion({ enter: "fadeInUp", delay });
}

function UserBubble(props: { text: string; action?: boolean }) {
  const m = fadeUp();
  return (
    <View style={{ ...m.style, alignItems: "flex-end" }}>
      <View
        style={{
          maxWidth: 292,
          paddingHorizontal: 14,
          paddingVertical: 10,
          borderRadius: 20,
          borderBottomRightRadius: 7,
          backgroundColor: props.action ? "#EAF3FF" : bubble,
          flexDirection: "row",
          alignItems: "center",
          gap: 6,
        }}
      >
        <If when={props.action === true}>
          <Icon name="check" size={13} color="#2E7CD6" weight={1.9} />
        </If>
        <Text style={{ fontSize: 15, lineHeight: 21, color: props.action ? "#2E6FB8" : ink, flexShrink: 1 }}>{props.text}</Text>
      </View>
    </View>
  );
}

function AiText(props: { headline: string; body: string }) {
  const shown = signal(0);
  const m = fadeUp(40);
  const total = () => props.headline.length + props.body.length;

  effect(() => {
    const id = setInterval(() => {
      shown.update((n) => {
        if (n >= total()) {
          clearInterval(id);
          return n;
        }
        return n + 2;
      });
    }, 17);
    return () => clearInterval(id);
  });

  const head = () => props.headline.slice(0, Math.min(shown(), props.headline.length));
  const body = () => props.body.slice(0, Math.max(0, shown() - props.headline.length));
  const inHead = () => shown() < props.headline.length;
  const inBody = () => shown() < total();

  return (
    <View style={{ ...m.style, maxWidth: 324, gap: 7 }}>
      <Text style={{ fontSize: 15.5, fontWeight: "700", color: ink, lineHeight: 22, letterSpacing: -0.25 }}>
        {head()}
        <If when={inHead()}>
          <Cursor height={16} color="#4BA3FF" />
        </If>
      </Text>
      <Text style={{ fontSize: 15, color: "#8B93A2", lineHeight: 22, letterSpacing: -0.15 }}>
        {body()}
        <If when={!inHead() && inBody()}>
          <Cursor height={16} color="#4BA3FF" />
        </If>
      </Text>
    </View>
  );
}

function Suggestion(props: { items: string[]; store: LedgerStore }) {
  const m = fadeUp(60);
  return (
    <View style={{ ...m.style, flexDirection: "row", flexWrap: "wrap", gap: 8, maxWidth: 330 }}>
      <Each of={props.items}>
        {(item) => (
          <View
            onPress={() => props.store.send(item())}
            role="button"
            accessibilityLabel={item()}
            style={{
              paddingHorizontal: 13,
              paddingVertical: 9,
              borderRadius: 999,
              backgroundColor: "#F3F5F8",
              borderWidth: 1,
              borderColor: "#EDF0F5",
            }}
            activeStyle={{ scale: 0.96, opacity: 0.8 }}
            hoverStyle={{ backgroundColor: "#EDF1F7" }}
          >
            <Text style={{ fontSize: 13, fontWeight: "600", color: "#4A5261", letterSpacing: -0.1 }}>{item()}</Text>
          </View>
        )}
      </Each>
    </View>
  );
}

function Bubble(props: { msg: Msg; store: LedgerStore }) {
  const msg = props.msg;
  if (msg.role === "user") return <UserBubble text={msg.text} />;
  if (msg.role === "action") return <UserBubble text={msg.text} action />;
  if (msg.kind === "money") return <MoneyCard amount={msg.amount} />;
  if (msg.kind === "text") return <AiText headline={msg.headline} body={msg.body} />;
  if (msg.kind === "suggest") return <Suggestion items={msg.items} store={props.store} />;
  if (msg.kind === "stream") {
    // Only the id is read once: the text is read from the store inside
    // StreamText, so appended deltas reach the screen (a prop read in a
    // component's body is read once and would stay on the first chunk).
    return <StreamText id={msg.id} store={props.store} />;
  }
  if (msg.kind === "a2ui") {
    // An A2UI surface: the agent's declarative UI drawn with the app's own
    // components (no WebView). While a turn is running it is dimmed and inert.
    return (
      <View
        style={{
          width: "100%",
          opacity: props.store.busy() ? 0.6 : 1,
          pointerEvents: props.store.busy() ? "none" : "auto",
        }}
      >
        <A2uiSurface
          sessionId={A2UI_SESSION}
          surfaceId={msg.surfaceId}
          store={props.store}
          onAction={(action) => props.store.a2uiAct(action)}
        />
      </View>
    );
  }
  return <TravelCard store={props.store} />;
}

function StreamText(props: { id: number; store: LedgerStore }) {
  const m = fadeUp(0);
  const text = () => {
    for (const item of props.store.msgs()) {
      if (item.id === props.id && item.role === "ai" && item.kind === "stream") return item.text;
    }
    return "";
  };
  const live = () => {
    const list = props.store.msgs();
    const last = list[list.length - 1];
    return props.store.busy() && last !== undefined && last.id === props.id;
  };
  return (
    <View style={{ ...m.style, maxWidth: 324 }}>
      <Text style={{ fontSize: 15.5, fontWeight: "500", color: ink, lineHeight: 23, letterSpacing: -0.2 }}>
        {text()}
        <If when={live()}>
          <Cursor height={16} color="#4BA3FF" />
        </If>
      </Text>
    </View>
  );
}

function ThinkingRow(props: { text: string }) {
  const m = fadeUp(0);
  return (
    <View style={{ ...m.style, flexDirection: "row", alignItems: "center", paddingLeft: 1 }}>
      <PulseDot size={4.5} color="#4BA3FF" />
      <Text style={{ fontSize: 13.5, color: "#93A0B4", letterSpacing: -0.1 }}>{props.text}</Text>
    </View>
  );
}

function GlassButton(props: { children?: JSX.Element; onPress: () => void; size?: number }) {
  const size = props.size ?? 36;
  return (
    <View
      onPress={props.onPress}
      role="button"
      style={{
        width: size,
        height: size,
        borderRadius: size,
        backgroundColor: "rgba(255,255,255,0.20)",
        backdropFilter: "blur(20px)",
        borderWidth: 1,
        borderColor: "rgba(255,255,255,0.34)",
        alignItems: "center",
        justifyContent: "center",
        boxShadow: [{ x: 0, y: 3, blur: 12, color: "#0B12201F" }],
      }}
      activeStyle={{ scale: 0.92, opacity: 0.75 }}
    >
      {props.children}
    </View>
  );
}

export function ChatView(props: { store: LedgerStore }) {
  const store = props.store;
  let scroller: ScrollRef | undefined;

  // Every new line — and every streamed text chunk or surface update, which
  // replaces the message list without changing its length — brings the stream
  // to its end.
  effect(() => {
    store.msgs();
    store.thinking();
    const id = setTimeout(() => scroller?.scrollToEnd({ animated: true }), 70);
    return () => clearTimeout(id);
  });

  const status = () => store.thinking();

  return (
    <View style={{ flex: 1, position: "relative", backgroundColor: "#FFFFFF" }}>
      <Ambience persona={store.persona} height={360} strength={0.72} />
      <View style={{ height: topInset() }} />

      {/* The header's controls stay within the reading column on a wide window. */}
      <View style={{ alignItems: "center" }}>
        <View
          style={{
            width: "100%",
            maxWidth: CHAT_MAX,
            height: 54,
            flexDirection: "row",
            alignItems: "center",
            paddingHorizontal: 14,
            gap: 8,
            zIndex: 20,
          }}
          onTouchStart={() => store.blurComposer()}
        >
        <GlassButton onPress={store.goHome} size={34}>
          <Icon name="back" size={17} color="#FFFFFF" />
        </GlassButton>
        <View style={{ flex: 1, alignItems: "center", justifyContent: "center" }}>
          <Mascot persona={store.persona} size={44} reaction={store.lastReply} mood={store.mascotMood} />
        </View>
        <GlassButton onPress={store.newChat} size={34}>
          <Icon name="plus" size={16} color="#FFFFFF" />
        </GlassButton>
        <GlassButton onPress={() => store.book()} size={34}>
          <Icon name="more" size={16} color="#FFFFFF" />
        </GlassButton>
        </View>
      </View>

      <View style={{ flex: 1, alignItems: "center" }} testID="chat-body">
        <View style={{ width: "100%", maxWidth: CHAT_MAX, flex: 1 }}>
          <Scroll
            ref={(node) => (scroller = node)}
            style={{ flex: 1 }}
            contentStyle={{ paddingHorizontal: 16, paddingTop: 8, paddingBottom: 18, gap: 14, flexGrow: 1 }}
            keyboardDismissMode="interactive"
            keyboardShouldPersistTaps="handled"
          >
            <Each of={store.msgs()} key={(m) => m.id}>
              {(msg) => <Bubble msg={msg()} store={store} />}
            </Each>
            <Each of={status() === null ? [] : [status() as string]} key={(text) => text}>
              {(text) => <ThinkingRow text={text()} />}
            </Each>
          </Scroll>
        </View>
      </View>

      {/* Unmounted while the goal sheet is up: a native text field sits in
          its own layer and can otherwise draw above the sheet's panel. */}
      <If when={!store.goalOpen()}>
        <View testID="chat-composer" style={{ alignItems: "center" }}>
          <View style={{ width: "100%", maxWidth: CHAT_MAX }}>
            <Composer store={store} persona={store.persona} compact />
          </View>
        </View>
      </If>

      <If when={store.toast()}>
        {(text) => (
          <View
            style={{
              position: "absolute",
              bottom: 96,
              alignSelf: "center",
              paddingHorizontal: 16,
              paddingVertical: 10,
              borderRadius: 999,
              backgroundColor: "rgba(15,21,31,0.92)",
              backdropFilter: "blur(14px)",
              boxShadow: [{ x: 0, y: 10, blur: 24, color: "#0B122033" }],
              zIndex: 40,
            }}
          >
            <Text style={{ fontSize: 12.5, fontWeight: "600", color: "#FFFFFF", letterSpacing: -0.1 }}>{text()}</Text>
          </View>
        )}
      </If>
    </View>
  );
}
