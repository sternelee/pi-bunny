// The composer: a white card over the ambience with the field, the plus, the
// microphone and the black send button.
import { Text, View } from "nsh";
import type { JSX } from "nsh";
import { Input } from "nsh/base";
import { Icon } from "./icons";
import { ink, inkFaint, inkSoft, surface, type PersonaId } from "../theme";
import type { LedgerStore } from "../store";

function RoundButton(props: {
  children?: JSX.Element;
  size: number;
  background: string;
  onPress: () => void;
  label?: string;
  style?: object;
}) {
  return (
    <View
      onPress={props.onPress}
      role="button"
      accessibilityLabel={props.label}
      style={{
        width: props.size,
        height: props.size,
        borderRadius: props.size,
        backgroundColor: props.background,
        alignItems: "center",
        justifyContent: "center",
        ...props.style,
      }}
      activeStyle={{ scale: 0.9, opacity: 0.75 }}
    >
      {props.children}
    </View>
  );
}

export function Composer(props: { store: LedgerStore; persona: () => PersonaId; compact?: boolean }) {
  const store = props.store;
  const send = () => store.send();
  const field = () => (
    <Input
      placeholder="Ask Ledger anything..."
      value={store.draft()}
      onChange={(e) => store.draft.set(e.value)}
      onSubmit={send}
      returnKeyType="send"
      submitBehavior="submit"
      onFocus={() => store.dockOpen.set(false)}
      style={{
        flex: 1,
        minWidth: 0,
        height: props.compact ? 40 : 26,
        padding: 0,
        backgroundColor: "transparent",
        borderWidth: 0,
        fontSize: props.compact ? 15 : 16,
        lineHeight: props.compact ? 20 : 22,
        color: ink,
        placeholderColor: inkFaint,
        caretColor: "#4BA3FF",
        selectionColor: "rgba(75,163,255,0.28)",
      }}
    />
  );

  if (props.compact) {
    return (
      <View style={{ paddingHorizontal: 14, paddingBottom: "calc(env(safe-area-inset-bottom) + 22px)", paddingTop: 6 }}>
        <View
          style={{
            flexDirection: "row",
            alignItems: "center",
            gap: 8,
            borderRadius: 27,
            backgroundColor: surface,
            paddingLeft: 8,
            paddingRight: 6,
            paddingVertical: 6,
            boxShadow: [
              { x: 0, y: 1, blur: 2, color: "#0B12201A" },
              { x: 0, y: 10, blur: 26, color: "#0B122012" },
            ],
            borderWidth: 1,
            borderColor: "#EDF0F5",
          }}
        >
          <RoundButton size={30} background="#F3F5F9" label="Attach" onPress={() => store.send()}>
            <Icon name="plus" size={15} color={inkSoft} />
          </RoundButton>
          {field()}
          <RoundButton size={30} background="transparent" label="Voice" onPress={() => store.book()}>
            <Icon name="mic" size={17} color={inkSoft} />
          </RoundButton>
          <RoundButton size={34} background={ink} label="Send" onPress={send}>
            <Icon name="arrowUp" size={16} color="#FFFFFF" />
          </RoundButton>
        </View>
      </View>
    );
  }

  return (
    <View style={{ paddingHorizontal: 16, paddingBottom: "calc(env(safe-area-inset-bottom) + 26px)", paddingTop: 10 }}>
      <View
        style={{
          borderRadius: 30,
          backgroundColor: surface,
          paddingHorizontal: 16,
          paddingTop: 14,
          paddingBottom: 12,
          gap: 10,
          boxShadow: [
            { x: 0, y: 2, blur: 4, color: "#0B122014" },
            { x: 0, y: 16, blur: 40, color: "#0B12201F" },
          ],
          borderWidth: 1,
          borderColor: "#F0F2F7",
        }}
      >
        {field()}
        <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
          <RoundButton size={32} background="#F2F4F8" label="Attach" onPress={() => store.send()}>
            <Icon name="plus" size={16} color="#6E7686" />
          </RoundButton>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
            <RoundButton size={34} background="transparent" label="Voice" onPress={() => store.book()}>
              <Icon name="mic" size={18} color="#6E7686" />
            </RoundButton>
            <RoundButton size={38} background={ink} label="Send" onPress={send}>
              <Icon name="arrowUp" size={17} color="#FFFFFF" />
            </RoundButton>
          </View>
        </View>
      </View>
      <Text style={{ textAlign: "center", fontSize: 10.5, color: inkFaint, marginTop: 9, letterSpacing: 0.1 }}>
        Ledger keeps the numbers honest · demo data
      </Text>
    </View>
  );
}
